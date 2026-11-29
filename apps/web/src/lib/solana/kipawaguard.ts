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
const ATTESTATION_SEED = Buffer.from("research-proof");
const LAMPORTS_PER_SOL = BigInt(1_000_000_000);

export type AnchorAction =
  | "requestReallocation"
  | "approveReallocation"
  | "recordGigIncome"
  | "recordDailyCheckin"
  | "recordSpend"
  | "fundVault"
  | "initializeVault"
  | "contributeToPod"
  | "proposePodAllocation"
  | "voteOnAllocation"
  | "executePodAllocation"
  | "writeAttestation";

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
    if (!programId.equals(new PublicKey(idl.address))) {
      return {
        available: false,
        message: "The configured program ID does not match the checked-in Anchor IDL address.",
      };
    }
  } catch {
    return { available: false, message: "The checked-in Anchor IDL address is invalid." };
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

function deriveAttestation(programId: PublicKey, authority: PublicKey, nonce: bigint) {
  const nonceBytes = Buffer.alloc(8);
  nonceBytes.writeBigUInt64LE(nonce);
  return PublicKey.findProgramAddressSync(
    [ATTESTATION_SEED, authority.toBuffer(), nonceBytes],
    programId,
  )[0];
}

export function solToLamports(value: string, maximumSol = 100): bigint {
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,9})?$/.test(value)) {
    throw new Error("Enter a SOL amount with up to 9 decimal places.");
  }
  const [whole, fraction = ""] = value.split(".");
  const lamports =
    BigInt(whole) * LAMPORTS_PER_SOL +
    BigInt(fraction.padEnd(9, "0") || "0");
  if (lamports <= BigInt(0) || lamports > BigInt(maximumSol) * LAMPORTS_PER_SOL) {
    throw new Error(`Enter an amount greater than zero and no more than ${maximumSol} SOL.`);
  }
  return lamports;
}

function publicKey(value: string, label: string) {
  try {
    return new PublicKey(value);
  } catch {
    throw new Error(`Enter a valid ${label} public key.`);
  }
}

function deriveAttestation(programId: PublicKey, authority: PublicKey, nonce: bigint) {
  const nonceBytes = Buffer.alloc(8);
  nonceBytes.writeBigUInt64LE(nonce);
  return PublicKey.findProgramAddressSync(
    [ATTESTATION_SEED, authority.toBuffer(), nonceBytes],
    programId,
  )[0];
}

export function solToLamports(value: string, maximumSol = 100): bigint {
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,9})?$/.test(value)) {
    throw new Error("Enter a SOL amount with up to 9 decimal places.");
  }
  const [whole, fraction = ""] = value.split(".");
  const lamports =
    BigInt(whole) * LAMPORTS_PER_SOL +
    BigInt(fraction.padEnd(9, "0") || "0");
  if (lamports <= BigInt(0) || lamports > BigInt(maximumSol) * LAMPORTS_PER_SOL) {
    throw new Error(`Enter an amount greater than zero and no more than ${maximumSol} SOL.`);
  }
  return lamports;
}

function publicKey(value: string, label: string) {
  try {
    return new PublicKey(value);
  } catch {
    throw new Error(`Enter a valid ${label} public key.`);
  }
}

function verifyVaultAccount(
  account: { owner: PublicKey; data: Buffer },
  programId: PublicKey,
  guardian: PublicKey,
  student: PublicKey,
) {
  const discriminator = accountDiscriminators.get("AllowanceVault");
  if (!account.owner.equals(programId) || !discriminator || !account.data.subarray(0, 8).equals(discriminator)) {
    throw new Error("The derived allowance address is not a compatible KiPaWaguard vault.");
  }
  if (
    account.data.length < 72 ||
    !account.data.subarray(8, 40).equals(guardian.toBuffer()) ||
    !account.data.subarray(40, 72).equals(student.toBuffer())
  ) {
    throw new Error("The on-chain allowance vault does not match the selected guardian and student.");
  }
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
    guardian = publicKey(configuredGuardian, "configured guardian");
  }
  const vault = deriveVault(programId, guardian, owner);
  const existing = await connection.getAccountInfo(vault, "confirmed");
  if (!existing) {
    throw new Error(
      "No initialized allowance vault matches this student and guardian. Ask the guardian to initialize it first.",
    );
  }
  verifyVaultAccount(existing, programId, guardian, owner);

  const instruction = buildInstruction(
    name,
    args,
    { student: owner, vault },
    programId,
  );
  return submit(wallet, [instruction]);
}

export async function submitInitializeVault(
  wallet: InjectedWallet,
  studentAddress: string,
  categoryBudgets: bigint[],
) {
  if (categoryBudgets.length !== 4 || categoryBudgets.some((budget) => budget < BigInt(0))) {
    throw new Error("Provide four non-negative category caps in lamports.");
  }
  const { programId, owner: guardian } = await requireProgram(wallet);
  const student = publicKey(studentAddress, "student");
  const vault = deriveVault(programId, guardian, student);
  const connection = await createSolanaConnection();
  if (await connection.getAccountInfo(vault, "confirmed")) {
    throw new Error("An allowance vault already exists for this guardian and student.");
  }
  return submit(wallet, [
    buildInstruction(
      "initializeVault",
      [categoryBudgets],
      { guardian, student, vault, systemProgram: SystemProgram.programId },
      programId,
    ),
  ]);
}

export async function submitFundVault(
  wallet: InjectedWallet,
  studentAddress: string,
  amountLamports: bigint,
) {
  if (amountLamports <= BigInt(0)) throw new Error("Enter a positive SOL funding amount.");
  const { programId, owner: guardian } = await requireProgram(wallet);
  const student = publicKey(studentAddress, "student");
  const vault = deriveVault(programId, guardian, student);
  return submit(wallet, [
    buildInstruction(
      "fundVault",
      [amountLamports],
      { guardian, vault, systemProgram: SystemProgram.programId },
      programId,
    ),
  ]);
}

export async function submitApproveReallocation(
  wallet: InjectedWallet,
  studentAddress: string,
  category: number,
  newMonthlyCapLamports: bigint,
) {
  if (!Number.isInteger(category) || category < 0 || category > 3) {
    throw new Error("Choose one of the four allowance categories.");
  }
  const { programId, owner: guardian } = await requireProgram(wallet);
  const student = publicKey(studentAddress, "student");
  const vault = deriveVault(programId, guardian, student);
  return submit(wallet, [
    buildInstruction(
      "approveReallocation",
      [category, newMonthlyCapLamports],
      { guardian, vault },
      programId,
    ),
  ]);
}

export async function submitRecordSpend(
  wallet: InjectedWallet,
  guardianAddress: string,
  recipientAddress: string,
  category: number,
  amountLamports: bigint,
) {
  if (!Number.isInteger(category) || category < 0 || category > 3) {
    throw new Error("Choose one of the four allowance categories.");
  }
  if (amountLamports <= BigInt(0)) throw new Error("Enter a positive SOL spend amount.");
  const { programId, owner: student } = await requireProgram(wallet);
  const guardian = publicKey(guardianAddress, "guardian");
  const recipient = publicKey(recipientAddress, "recipient");
  const vault = deriveVault(programId, guardian, student);
  return submit(wallet, [
    buildInstruction(
      "recordSpend",
      [category, amountLamports],
      { student, vault, recipient },
      programId,
    ),
  ]);
}

export async function submitPodContribution(
  wallet: InjectedWallet,
  organizerAddress: string,
  amountLamports: bigint,
) {
  if (amountLamports <= BigInt(0)) throw new Error("Enter a positive SOL contribution.");
  const { programId, owner } = await requireProgram(wallet);
  const connection = await createSolanaConnection();
  const organizer = publicKey(organizerAddress, "pod organizer");
  const pod = derivePod(programId, organizer);
  const existing = await connection.getAccountInfo(pod, "confirmed");
  const instructionsToSend: TransactionInstruction[] = [];

  if (!existing) {
    if (!organizer.equals(owner)) {
      throw new Error("The selected on-chain KU pod has not been initialized.");
    }
    instructionsToSend.push(
      buildInstruction(
        "createPod",
        [CAMPUS_NAME],
        { organizer: owner, pod, systemProgram: SystemProgram.programId },
        programId,
      ),
    );
  } else {
    const discriminator = accountDiscriminators.get("CampusPod");
    if (!existing.owner.equals(programId) || !discriminator || !existing.data.subarray(0, 8).equals(discriminator)) {
      throw new Error("The derived campus pod address is not a compatible KiPaWaguard pod.");
    }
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

export async function submitPodProposal(
  wallet: InjectedWallet,
  recipientAddress: string,
  amountLamports: bigint,
  choice: 0 | 1,
) {
  if (amountLamports <= BigInt(0)) throw new Error("Enter a positive SOL allocation amount.");
  const { programId, owner } = await requireProgram(wallet);
  const connection = await createSolanaConnection();
  const pod = derivePod(programId, owner);
  const existing = await connection.getAccountInfo(pod, "confirmed");
  const discriminator = accountDiscriminators.get("CampusPod");
  if (!existing || !existing.owner.equals(programId) || !discriminator || !existing.data.subarray(0, 8).equals(discriminator)) {
    throw new Error("Create or contribute to this wallet's on-chain pod before proposing an allocation.");
  }
  const recipient = publicKey(recipientAddress, "allocation recipient");
  return submit(wallet, [
    buildInstruction(
      "proposePodAllocation",
      [amountLamports, choice],
      { organizer: owner, pod, recipient },
      programId,
    ),
  ]);
}

function readPodProposal(data: Buffer, voter?: PublicKey) {
  const discriminator = accountDiscriminators.get("CampusPod");
  if (!discriminator || !data.subarray(0, 8).equals(discriminator)) {
    throw new Error("The on-chain account is not a compatible CampusPod account.");
  }
  let offset = 8 + 32;
  if (offset + 4 > data.length) throw new Error("The CampusPod account data is incomplete.");
  const nameLength = data.readUInt32LE(offset);
  offset += 4 + nameLength + 8;
  if (offset + 16 + 16 + 8 + 32 + 1 + 9 > data.length) {
    throw new Error("The CampusPod proposal data is incomplete.");
  }
  const votes = [data.readBigUInt64LE(offset), data.readBigUInt64LE(offset + 8)] as const;
  offset += 16 + 16 + 8;
  const recipient = new PublicKey(data.subarray(offset, offset + 32));
  offset += 32;
  const choice = data.readUInt8(offset);
  offset += 1;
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
    if (voter && data.subarray(offset, offset + 32).equals(voter.toBuffer())) isMember = true;
    offset += 40;
  }
  return { nonce, executed, isMember, recipient, choice, votes };
}

export async function submitPodVote(
  wallet: InjectedWallet,
  organizerAddress: string,
  choice: 0 | 1,
) {
  const { programId, owner } = await requireProgram(wallet);
  const connection = await createSolanaConnection();
  const organizer = publicKey(organizerAddress, "pod organizer");
  const pod = derivePod(programId, organizer);
  const podAccount = await connection.getAccountInfo(pod, "confirmed");
  if (!podAccount || !podAccount.owner.equals(programId)) {
    throw new Error("No on-chain KU pod for the selected organizer was found.");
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

export async function submitPodAllocation(wallet: InjectedWallet, recipientAddress: string) {
  const { programId, owner } = await requireProgram(wallet);
  const connection = await createSolanaConnection();
  const pod = derivePod(programId, owner);
  const podAccount = await connection.getAccountInfo(pod, "confirmed");
  if (!podAccount || !podAccount.owner.equals(programId)) {
    throw new Error("No on-chain KU pod for this organizer was found.");
  }
  const proposal = readPodProposal(podAccount.data);
  if (proposal.executed) throw new Error("There is no active on-chain pod proposal.");
  const recipient = publicKey(recipientAddress, "allocation recipient");
  if (!proposal.recipient.equals(recipient)) {
    throw new Error("Recipient must match the current on-chain proposal.");
  }
  return submit(wallet, [
    buildInstruction(
      "executePodAllocation",
      [proposal.nonce],
      { organizer: owner, pod, recipient },
      programId,
    ),
  ]);
}

export async function submitProofAttestation(
  wallet: InjectedWallet,
  proofHash: Uint8Array,
  nonce = BigInt(Date.now()),
) {
  if (proofHash.length !== 32) throw new Error("A SHA-256 proof hash must be 32 bytes.");
  const { programId, owner: authority } = await requireProgram(wallet);
  const attestation = deriveAttestation(programId, authority, nonce);
  return submit(wallet, [
    buildInstruction(
      "writeAttestation",
      [nonce, Array.from(proofHash)],
      { authority, attestation, systemProgram: SystemProgram.programId },
      programId,
    ),
  ]);
}
