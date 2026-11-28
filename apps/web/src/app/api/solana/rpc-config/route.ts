import { connection, NextResponse } from "next/server";

const publicRpc =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";

export async function GET(request: Request) {
  await connection();
  if (!request.headers.get("host")) {
    return NextResponse.json({ error: "Host header is required." }, { status: 400 });
  }
  const proxied = Boolean(process.env.HELIUS_RPC_URL);
  return NextResponse.json(
    {
      endpoint: proxied ? "/api/solana/rpc" : publicRpc,
      display: proxied ? "Server-side Helius RPC proxy" : publicRpc,
    },
    { headers: { "Cache-Control": "no-store", Vary: "Host" } },
  );
}
