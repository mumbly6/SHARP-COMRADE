import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { Buffer } from "buffer";

export type InjectedWallet = {
  publicKey?: { toString(): string };
  connect(): Promise<{ publicKey: { toString(): string } }>;
  signAndSendTransaction(
    transaction: Transaction,
    options?: { preflightCommitment?: "confirmed" },
  ): Promise<string | { signature: string }>;
};

export class TransactionConfirmationError extends Error {
  constructor(
    message: string,
    readonly signature: string,
    readonly confirmed = false,
  ) {
    super(message);
    this.name = "TransactionConfirmationError";
  }
}

declare global {
  interface Window {
    solana?: InjectedWallet & { isPhantom?: boolean };
  }
}

export const DEVNET_RPC =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";
export const CLUSTER =
  process.env.NEXT_PUBLIC_SOLANA_CLUSTER || "devnet";
export const PROGRAM_ID =
  process.env.NEXT_PUBLIC_KIPAWAGUARD_PROGRAM_ID ||
  "11111111111111111111111111111111";
const DEVNET_GENESIS_HASH = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1";
export const explorerUrl = (signature: string) =>
  `https://explorer.solana.com/tx/${signature}?cluster=${encodeURIComponent(CLUSTER)}`;

async function getRpcConfig() {
  const response = await fetch("/api/solana/rpc-config", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not resolve the Solana RPC endpoint.");
  const config = (await response.json()) as {
    endpoint: string;
    display: string;
  };
  return {
    endpoint: config.endpoint.startsWith("/")
      ? new URL(config.endpoint, window.location.origin).toString()
      : config.endpoint,
    display: config.display,
  };
}

export async function createSolanaConnection() {
  const config = await getRpcConfig();
  return new Connection(config.endpoint, "confirmed");
}

export async function assertDevnetConnection(connection: Connection) {
  if (CLUSTER.toLowerCase() !== "devnet") {
    throw new Error("Transactions are only enabled on Solana Devnet.");
  }
  const genesisHash = await connection.getGenesisHash();
  if (genesisHash !== DEVNET_GENESIS_HASH) {
    throw new Error("The configured RPC endpoint is not connected to Solana Devnet.");
  }
}

export async function checkSolanaRpc() {
  const config = await getRpcConfig();
  const connection = new Connection(config.endpoint, "confirmed");
  await assertDevnetConnection(connection);
  await connection.getVersion();
  return config;
}

export async function writeMemoAttestation(
  wallet: InjectedWallet,
  proof: string,
) {
  const payer = new PublicKey(wallet.publicKey?.toString() || "");
  const connection = await createSolanaConnection();
  await assertDevnetConnection(connection);
  const memoProgram = new PublicKey(
    "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
  );
  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash("confirmed");
  const transaction = new Transaction({
    feePayer: payer,
    blockhash,
    lastValidBlockHeight,
  }).add(
    new TransactionInstruction({
      keys: [],
      programId: memoProgram,
      data: Buffer.from(proof, "utf8"),
    }),
  );
  const sent = await wallet.signAndSendTransaction(transaction, {
    preflightCommitment: "confirmed",
  });
  const signature = typeof sent === "string" ? sent : sent.signature;
  try {
    const confirmation = await connection.confirmTransaction(
      { signature, blockhash, lastValidBlockHeight },
      "confirmed",
    );
    if (confirmation.value.err) {
      throw new TransactionConfirmationError(
        "The Devnet transaction was confirmed with an execution error.",
        signature,
        true,
      );
    }
  } catch (error) {
    if (error instanceof TransactionConfirmationError) throw error;
    throw new TransactionConfirmationError(
      "The Devnet transaction was submitted, but confirmation could not be verified.",
      signature,
    );
  }
  return signature;
}
