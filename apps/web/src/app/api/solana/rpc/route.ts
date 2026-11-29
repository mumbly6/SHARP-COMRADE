const rpcMethods = new Set([
  "getVersion",
  "getGenesisHash",
  "getLatestBlockhash",
  "getBlockHeight",
  "getSignatureStatuses",
  "getFeeForMessage",
  "getAccountInfo",
  "getBalance",
  "getMinimumBalanceForRentExemption",
  "getRecentBlockhash",
  "getEpochInfo",
  "simulateTransaction",
  "sendTransaction",
]);
const MAX_RPC_BODY_BYTES = 256 * 1024;
const MAX_RPC_REQUESTS_PER_MINUTE = 300;
const MAX_RPC_SENDS_PER_MINUTE = 20;
let requestWindowStartedAt = Date.now();
let rpcRequestCount = 0;
let transactionSendCount = 0;

export async function POST(request: Request) {
  let payload: { id?: number | string | null; method?: string; params?: unknown };
  try {
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > MAX_RPC_BODY_BYTES) {
      return Response.json({ error: "JSON-RPC request is too large." }, { status: 413 });
    }
    const parsed: unknown = JSON.parse(body);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return Response.json({ error: "Invalid JSON-RPC request." }, { status: 400 });
    }
    payload = parsed as typeof payload;
  } catch {
    return Response.json({ error: "Invalid JSON-RPC request." }, { status: 400 });
  }

  if (!payload.method || !rpcMethods.has(payload.method)) {
    return Response.json({ error: "Unsupported JSON-RPC method." }, { status: 400 });
  }
  const now = Date.now();
  if (now - requestWindowStartedAt >= 60_000) {
    requestWindowStartedAt = now;
    rpcRequestCount = 0;
    transactionSendCount = 0;
  }
  if (rpcRequestCount >= MAX_RPC_REQUESTS_PER_MINUTE) {
    return Response.json({ error: "RPC request limit reached; retry in one minute." }, { status: 429 });
  }
  if (payload.method === "sendTransaction" && transactionSendCount >= MAX_RPC_SENDS_PER_MINUTE) {
    return Response.json({ error: "Devnet transaction relay limit reached; retry in one minute." }, { status: 429 });
  }
  rpcRequestCount += 1;
  if (payload.method === "sendTransaction") transactionSendCount += 1;

  const upstream =
    process.env.HELIUS_RPC_URL ||
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL ||
    "https://api.devnet.solana.com";

  try {
    const url = new URL(upstream);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      (url.protocol === "http:" &&
        !["localhost", "127.0.0.1"].includes(url.hostname))
    ) {
      return Response.json({ error: "Invalid configured RPC URL." }, { status: 500 });
    }

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    return new Response(await response.text(), {
      status: response.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return Response.json({ error: "Configured Solana RPC is unavailable." }, { status: 502 });
  }
}
