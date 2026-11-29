import { NextResponse } from "next/server";
import {
  proofTopics,
  type ProofResult,
  type ProofTopic,
} from "@/lib/agent/proofs";

const PROOF_CACHE_MS = 15 * 60 * 1000;
const RATE_WINDOW_MS = 60 * 1000;
const MAX_LIVE_SCRAPES_PER_WINDOW = 12;
const proofCache = new Map<ProofTopic, { result: ProofResult; expiresAt: number }>();
let rateWindowStartedAt = Date.now();
let liveScrapeCount = 0;

function cacheProof(result: ProofResult, lifetime = PROOF_CACHE_MS) {
  proofCache.set(result.topic, {
    result,
    expiresAt: Date.now() + lifetime,
  });
}

export async function POST(request: Request) {
  let topic: ProofTopic;
  try {
    const body = (await request.json()) as { topic?: string };
    if (body.topic !== "market" && body.topic !== "costs") {
      return NextResponse.json({ error: "Unknown proof topic." }, { status: 400 });
    }
    topic = body.topic;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const source = proofTopics[topic];
  const now = Date.now();
  const cached = proofCache.get(topic);
  if (cached && cached.expiresAt > now) {
    return NextResponse.json(cached.result, {
      headers: { "X-Proof-Cache": "HIT" },
    });
  }

  const fallback = {
    topic,
    label: source.label,
    source: source.url,
    status: "fallback" as const,
    insight: source.fallback,
    fetchedAt: new Date().toISOString(),
  };
  const apiKey = process.env.FIRECRAWL_API_KEY;

  if (!apiKey) {
    cacheProof(fallback, 60_000);
    return NextResponse.json(fallback, {
      headers: { "X-Proof-Cache": "FALLBACK" },
    });
  }

  if (now - rateWindowStartedAt >= RATE_WINDOW_MS) {
    rateWindowStartedAt = now;
    liveScrapeCount = 0;
  }
  if (liveScrapeCount >= MAX_LIVE_SCRAPES_PER_WINDOW) {
    cacheProof(fallback, 60_000);
    return NextResponse.json(fallback, {
      headers: { "X-Proof-Cache": "RATE-LIMITED" },
    });
  }
  liveScrapeCount += 1;

  try {
    const response = await fetch("https://api.firecrawl.dev/v1/scrape", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url: source.url, formats: ["markdown"] }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });

    if (!response.ok) {
      cacheProof(fallback, 60_000);
      return NextResponse.json(fallback, {
        headers: { "X-Proof-Cache": "FALLBACK" },
      });
    }

    const result = (await response.json()) as {
      data?: { markdown?: string };
    };
    const markdown = result.data?.markdown?.replace(/\s+/g, " ").trim();
    if (!markdown) {
      cacheProof(fallback, 60_000);
      return NextResponse.json(fallback, {
        headers: { "X-Proof-Cache": "FALLBACK" },
      });
    }

    const liveResult: ProofResult = {
      ...fallback,
      status: "live",
      insight: markdown.slice(0, 900),
    };
    cacheProof(liveResult);
    return NextResponse.json(liveResult, {
      headers: { "X-Proof-Cache": "MISS" },
    });
  } catch {
    cacheProof(fallback, 60_000);
    return NextResponse.json(fallback, {
      headers: { "X-Proof-Cache": "FALLBACK" },
    });
  }
}
