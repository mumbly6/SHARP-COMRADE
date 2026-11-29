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
export const IS_DEPLOYED_PROGRAM_CONFIGURED =
  PROGRAM_ID !== "11111111111111111111111111111111" &&
  PROGRAM_ID !== "GHNw3P57QsmuE3q3CocdDs51XcPXCHWdmdXkzibyrpmC";
export const explorerUrl = (signature: string) =>
  `https://explorer.solana.com/tx/${signature}?cluster=devnet`;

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

export async function checkSolanaRpc() {
  const config = await getRpcConfig();
  const connection = new Connection(config.endpoint, "confirmed");
  await connection.getVersion();
  return config;
}

export async function executeAnchorInstruction(
  wallet: InjectedWallet,
  instructionName: "requestReallocation" | "recordGigIncome" | "recordDailyCheckin" | "contributeToPod",
) {
  if (!IS_DEPLOYED_PROGRAM_CONFIGURED) {
    throw new Error("The deployed KiPaWaguard program ID is not configured.");
  }
  new PublicKey(wallet.publicKey?.toString() || "");
  await getRpcConfig();
  const discriminators: Record<typeof instructionName, number[]> = {
    requestReallocation: [89, 190, 95, 134, 129, 22, 161, 198],
    recordGigIncome: [181, 108, 66, 51, 225, 82, 199, 22],
    recordDailyCheckin: [54, 159, 222, 22, 161, 73, 71, 143],
    contributeToPod: [177, 200, 49, 173, 128, 38, 190, 227],
  };
  if (discriminators[instructionName].length !== 8) {
    throw new Error("The Anchor instruction discriminator is invalid.");
  }

  if (instructionName === "contributeToPod") {
    throw new Error("Pod instructions require the deployed pod PDA; use the demo vote until the pod account is initialized.");
  }

  throw new Error("Vault instructions require the deployed vault PDA and IDL account derivation.");
}

export async function writeMemoAttestation(
  wallet: InjectedWallet,
  proof: string,
) {
  const payer = new PublicKey(wallet.publicKey?.toString() || "");
  const { endpoint } = await getRpcConfig();
  const connection = new Connection(endpoint, "confirmed");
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
  const confirmation = await connection.confirmTransaction(
    { signature, blockhash, lastValidBlockHeight },
    "confirmed",
  );
  if (confirmation.value.err) {
    throw new Error("The Devnet transaction was confirmed with an execution error.");
  }
  return signature;
}
