const rpcMethods = new Set([
  "getVersion",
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

export async function POST(request: Request) {
  let payload: { id?: number | string | null; method?: string; params?: unknown };
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON-RPC request." }, { status: 400 });
  }

  if (!payload.method || !rpcMethods.has(payload.method)) {
    return Response.json({ error: "Unsupported JSON-RPC method." }, { status: 400 });
  }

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
