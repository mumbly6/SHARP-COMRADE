import { Buffer } from "buffer";
import {
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import idl from "./kipawaguard.idl.json";
import {
  CLUSTER,
  createSolanaConnection,
  PROGRAM_ID,
  type InjectedWallet,
} from "./client";

type IdlType =
  | "u8"
  | "u16"
  | "u32"
  | "u64"
  | "string"
  | { array: [IdlType, number] };

type IdlInstruction = {
  name: string;
  discriminator: number[];
  accounts: { name: string; writable: boolean; signer: boolean }[];
  args: { name: string; type: IdlType }[];
};

const instructions = idl.instructions as IdlInstruction[];
const accountDiscriminators = new Map(
  idl.accounts.map((account) => [account.name, Buffer.from(account.discriminator)]),
);
const CAMPUS_NAME = "Kenyatta University KU Micro-Wealth Pod";
const POD_SEED = Buffer.from("campus-pod");
const VAULT_SEED = Buffer.from("allowance");
const VOTE_SEED = Buffer.from("pod-vote");

export type AnchorAction =
  | "requestReallocation"
  | "recordGigIncome"
  | "recordDailyCheckin"
  | "contributeToPod"
  | "voteOnAllocation";

export type AnchorReadiness = {
  available: boolean;
  message: string;
};

export class AnchorTransactionError extends Error {
  constructor(
    message: string,
    readonly signature?: string,
    readonly confirmed = false,
  ) {
    super(message);
    this.name = "AnchorTransactionError";
  }
}

function walletKey(wallet: InjectedWallet) {
  const key = wallet.publicKey?.toString();
  if (!key) throw new Error("Connect a wallet before sending an Anchor instruction.");
  return new PublicKey(key);
}

export async function getAnchorReadiness(): Promise<AnchorReadiness> {
  if (CLUSTER.toLowerCase() !== "devnet") {
    return { available: false, message: "Anchor actions are limited to Solana Devnet." };
  }

  let programId: PublicKey;
  try {
    programId = new PublicKey(PROGRAM_ID);
  } catch {
    return { available: false, message: "The configured Anchor program ID is invalid." };
  }
  if (programId.equals(SystemProgram.programId)) {
    return { available: false, message: "The configured program ID is still the placeholder." };
  }

  try {
    const connection = await createSolanaConnection();
    const program = await connection.getAccountInfo(programId, "confirmed");
    if (!program?.executable) {
      return { available: false, message: "No executable KiPaWaguard program is deployed at this ID." };
    }
    return { available: true, message: "Executable KiPaWaguard program found on Devnet." };
  } catch {
    return { available: false, message: "Could not verify the Anchor program on Devnet." };
  }
}

function encodeValue(type: IdlType, value: unknown): Buffer {
  if (typeof type === "object") {
    if (!Array.isArray(value) || value.length !== type.array[1]) {
      throw new Error("Anchor instruction received an invalid fixed-size array.");
    }
    return Buffer.concat(value.map((item) => encodeValue(type.array[0], item)));
  }

  if (type === "string") {
    if (typeof value !== "string") throw new Error("Anchor string argument is invalid.");
    const text = Buffer.from(value, "utf8");
    const length = Buffer.alloc(4);
    length.writeUInt32LE(text.length);
    return Buffer.concat([length, text]);
  }

  const number = typeof value === "bigint" ? value : BigInt(value as number);
  const bytes = type === "u8" ? 1 : type === "u16" ? 2 : type === "u32" ? 4 : 8;
  const max = (BigInt(1) << BigInt(bytes * 8)) - BigInt(1);
  if (number < BigInt(0) || number > max) throw new Error(`Anchor ${type} argument is out of range.`);
  const encoded = Buffer.alloc(bytes);
  if (bytes === 1) encoded.writeUInt8(Number(number));
  else if (bytes === 2) encoded.writeUInt16LE(Number(number));
  else if (bytes === 4) encoded.writeUInt32LE(Number(number));
  else encoded.writeBigUInt64LE(number);
  return encoded;
}

function buildInstruction(
  name: string,
  args: unknown[],
  accounts: Record<string, PublicKey>,
  programId: PublicKey,
) {
  const definition = instructions.find((instruction) => instruction.name === name);
  if (!definition || definition.args.length !== args.length) {
    throw new Error(`The checked-in Anchor IDL does not define ${name}.`);
  }
  const keys = definition.accounts.map((account) => {
    const pubkey = accounts[account.name];
    if (!pubkey) throw new Error(`Missing Anchor account: ${account.name}.`);
    return {
      pubkey,
      isSigner: account.signer,
      isWritable: account.writable,
    };
  });
  const encodedArgs = definition.args.map((argument, index) =>
    encodeValue(argument.type, args[index]),
  );
  return new TransactionInstruction({
    programId,
    keys,
    data: Buffer.concat([Buffer.from(definition.discriminator), ...encodedArgs]),
  });
}

function deriveVault(programId: PublicKey, guardian: PublicKey, student: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [VAULT_SEED, guardian.toBuffer(), student.toBuffer()],
    programId,
  )[0];
}

function derivePod(programId: PublicKey, organizer: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [POD_SEED, organizer.toBuffer()],
    programId,
  )[0];
}

async function submit(
  wallet: InjectedWallet,
  instructionsToSend: TransactionInstruction[],
): Promise<string> {
  const connection = await createSolanaConnection();
  const payer = walletKey(wallet);
  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash("confirmed");
  const transaction = new Transaction({
    feePayer: payer,
    blockhash,
    lastValidBlockHeight,
  }).add(...instructionsToSend);

  let signature: string;
  try {
    const sent = await wallet.signAndSendTransaction(transaction, {
      preflightCommitment: "confirmed",
    });
    signature = typeof sent === "string" ? sent : sent.signature;
  } catch {
    throw new Error("The wallet did not submit the Anchor transaction.");
  }

  try {
    const confirmation = await connection.confirmTransaction(
      { signature, blockhash, lastValidBlockHeight },
      "confirmed",
    );
    if (confirmation.value.err) {
      throw new AnchorTransactionError(
        "The Anchor transaction was confirmed with an execution error.",
        signature,
        true,
      );
    }
  } catch (error) {
    if (error instanceof AnchorTransactionError) throw error;
    throw new AnchorTransactionError(
      "The Anchor transaction was submitted, but confirmation could not be verified.",
      signature,
    );
  }
  return signature;
}

async function requireProgram(wallet: InjectedWallet) {
  const ready = await getAnchorReadiness();
  if (!ready.available) throw new Error(ready.message);
  const programId = new PublicKey(PROGRAM_ID);
  return { programId, owner: walletKey(wallet) };
}

export async function submitStudentAction(
  wallet: InjectedWallet,
  name: Extract<AnchorAction, "requestReallocation" | "recordGigIncome" | "recordDailyCheckin">,
  args: unknown[],
) {
  const { programId, owner } = await requireProgram(wallet);
  const connection = await createSolanaConnection();
  let guardian = owner;
  const configuredGuardian = process.env.NEXT_PUBLIC_KIPAWAGUARD_GUARDIAN_ADDRESS;
  if (configuredGuardian) {
    try {
      guardian = new PublicKey(configuredGuardian);
    } catch {
      throw new Error("The configured guardian public key is invalid.");
    }
  }
  const vault = deriveVault(programId, guardian, owner);
  const existing = await connection.getAccountInfo(vault, "confirmed");
  if (!existing) {
    throw new Error(
      "No initialized allowance vault matches this student and guardian. Ask the guardian to initialize it first.",
    );
  }
  if (!existing.owner.equals(programId)) {
    throw new Error("The derived allowance address is not owned by KiPaWaguard.");
  }

  const instruction = buildInstruction(
    name,
    args,
    { student: owner, vault },
    programId,
  );
  return submit(wallet, [instruction]);
}

export async function submitPodContribution(
  wallet: InjectedWallet,
  amountLamports: bigint,
) {
  if (amountLamports <= BigInt(0)) throw new Error("Enter a positive SOL contribution.");
  const { programId, owner } = await requireProgram(wallet);
  const connection = await createSolanaConnection();
  const pod = derivePod(programId, owner);
  const existing = await connection.getAccountInfo(pod, "confirmed");
  const instructionsToSend: TransactionInstruction[] = [];

  if (!existing) {
    instructionsToSend.push(
      buildInstruction(
        "createPod",
        [CAMPUS_NAME],
        { organizer: owner, pod, systemProgram: SystemProgram.programId },
        programId,
      ),
    );
  } else if (!existing.owner.equals(programId)) {
    throw new Error("The derived campus pod address is not owned by KiPaWaguard.");
  }

  instructionsToSend.push(
    buildInstruction(
      "contributeToPod",
      [amountLamports],
      { member: owner, pod, systemProgram: SystemProgram.programId },
      programId,
    ),
  );
  return submit(wallet, instructionsToSend);
}

function readPodProposal(data: Buffer, voter: PublicKey) {
  const discriminator = accountDiscriminators.get("CampusPod");
  if (!discriminator || !data.subarray(0, 8).equals(discriminator)) {
    throw new Error("The on-chain account is not a compatible CampusPod account.");
  }
  let offset = 8 + 32;
  if (offset + 4 > data.length) throw new Error("The CampusPod account data is incomplete.");
  const nameLength = data.readUInt32LE(offset);
  offset += 4 + nameLength + 8 + 16 + 16 + 8 + 32 + 1;
  if (offset + 13 > data.length) throw new Error("The CampusPod proposal data is incomplete.");
  const nonce = data.readBigUInt64LE(offset);
  offset += 8;
  const executed = data.readUInt8(offset) !== 0;
  offset += 1;
  const memberCount = data.readUInt32LE(offset);
  offset += 4;
  if (memberCount > 32) throw new Error("The CampusPod account exceeds its member limit.");
  let isMember = false;
  for (let index = 0; index < memberCount; index += 1) {
    if (offset + 40 > data.length) throw new Error("The CampusPod member data is incomplete.");
    if (data.subarray(offset, offset + 32).equals(voter.toBuffer())) isMember = true;
    offset += 40;
  }
  return { nonce, executed, isMember };
}

export async function submitPodVote(wallet: InjectedWallet, choice: 0 | 1) {
  const { programId, owner } = await requireProgram(wallet);
  const connection = await createSolanaConnection();
  const pod = derivePod(programId, owner);
  const podAccount = await connection.getAccountInfo(pod, "confirmed");
  if (!podAccount || !podAccount.owner.equals(programId)) {
    throw new Error("No on-chain KU pod for this wallet was found.");
  }
  const proposal = readPodProposal(podAccount.data, owner);
  if (proposal.executed) throw new Error("There is no active on-chain pod proposal.");
  if (!proposal.isMember) throw new Error("Only a recorded on-chain pod member can vote.");

  const nonceBytes = Buffer.alloc(8);
  nonceBytes.writeBigUInt64LE(proposal.nonce);
  const vote = PublicKey.findProgramAddressSync(
    [VOTE_SEED, pod.toBuffer(), nonceBytes, owner.toBuffer()],
    programId,
  )[0];
  return submit(wallet, [
    buildInstruction(
      "voteOnAllocation",
      [proposal.nonce, choice],
      { voter: owner, pod, vote, systemProgram: SystemProgram.programId },
      programId,
    ),
  ]);
}
