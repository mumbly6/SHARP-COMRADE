"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { evaluateBudgetRequest, gigSplit } from "@/lib/agent/policy";
import {
  proofTopics,
  type ProofResult,
  type ProofTopic,
} from "@/lib/agent/proofs";
import {
  CLUSTER,
  DEVNET_RPC,
  PROGRAM_ID,
  explorerUrl,
  checkSolanaRpc,
  TransactionConfirmationError,
  writeMemoAttestation,
  type InjectedWallet,
} from "@/lib/solana/client";
import {
  getAnchorReadiness,
  readPodOnChainSummary,
  solToLamports,
  submitApproveReallocation,
  submitFundVault,
  submitInitializeVault,
  submitPodAllocation,
  submitPodContribution,
  submitPodProposal,
  submitPodVote,
  submitProofAttestation,
  submitRecordSpend,
  submitStudentAction,
} from "@/lib/solana/kipawaguard";
import { previewRailSettlement } from "@/lib/solana/kenyaRailsAdapter";

const categories = [
  { name: "Food & campus meals", amount: 4200, icon: "◒", color: "mint" },
  { name: "Transport & fare", amount: 2000, icon: "↗", color: "blue" },
  { name: "Data & study supplies", amount: 1300, icon: "▤", color: "purple" },
  { name: "Health & emergency", amount: 1000, icon: "✳", color: "orange" },
];

const initialActivity = [
  { title: "Monthly guardian upkeep received", detail: "Today · Allowance vault", amount: "+ KSh 8,000", icon: "↓" },
  { title: "Campus meals allocation", detail: "Yesterday · Food", amount: "− KSh 760", icon: "◒" },
  { title: "Gig habit split preview", detail: "Nov 25 · Demo", amount: "+ KSh 1,000", icon: "↗" },
];

type Screen = "overview" | "guardian" | "habits" | "pod" | "receipts" | "settings";
type ExecutionMode =
  | "Deployed Anchor Program (Devnet)"
  | "Devnet Memo Receipt"
  | "Devnet Submission Unconfirmed"
  | "Devnet Transaction Failed"
  | "Action Not Executed"
  | "Local Demo State";

type ActionOutcome = {
  mode: ExecutionMode;
  detail: string;
};

const navigation: { id: Screen; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "⌂" },
  { id: "guardian", label: "Guardian vault", icon: "▣" },
  { id: "habits", label: "Habits & growth", icon: "↗" },
  { id: "pod", label: "Campus chama", icon: "◎" },
  { id: "receipts", label: "Receipts & agent", icon: "▤" },
];

const money = (amount: number) =>
  `KSh ${Math.round(amount).toLocaleString("en-KE")}`;
const outcomeLabel = (mode: ExecutionMode) =>
  mode === "Deployed Anchor Program (Devnet)"
    ? "Confirmed on Devnet"
    : mode === "Devnet Submission Unconfirmed"
      ? "Submitted · confirmation unknown"
      : mode === "Devnet Transaction Failed"
        ? "Devnet transaction failed"
        : mode === "Action Not Executed"
          ? "Not executed"
        : "Local demo preview";

function Icon({ children }: { children: string }) {
  return <span className="icon" aria-hidden="true">{children}</span>;
}

export function SharpDashboard() {
  const [screen, setScreen] = useState<Screen>("overview");
  const [proofOpen, setProofOpen] = useState(false);
  const [proofTopic, setProofTopic] = useState<ProofTopic>("market");
  const [proof, setProof] = useState<ProofResult | null>(null);
  const [proofLoading, setProofLoading] = useState(false);
  const [wallet, setWallet] = useState<InjectedWallet | null>(null);
  const [walletAddress, setWalletAddress] = useState("");
  const [latestTx, setLatestTx] = useState("");
  const [txLabel, setTxLabel] = useState("No transaction yet");
  const [latestTxStatus, setLatestTxStatus] = useState<"none" | "confirmed" | "unconfirmed" | "failed">("none");
  const [actionStatus, setActionStatus] = useState<ActionOutcome>({
    mode: "Local Demo State",
    detail: "No action has been submitted.",
  });
  const [actionPending, setActionPending] = useState(false);
  const [anchorStatus, setAnchorStatus] = useState("Checking configured program…");
  const [rpcStatus, setRpcStatus] = useState("Checking Devnet RPC…");
  const [rpcDisplay, setRpcDisplay] = useState(DEVNET_RPC);
  const [railPreview, setRailPreview] = useState("");
  const [notice, setNotice] = useState("");
  const [requestAmount, setRequestAmount] = useState(500);
  const [requestCategory, setRequestCategory] = useState(categories[0].name);
  const [requestReason, setRequestReason] = useState("Unexpected campus expense this month.");
  const [requestProofAttached, setRequestProofAttached] = useState(false);
  const [vaultStudentAddress, setVaultStudentAddress] = useState("");
  const [vaultCapsSol, setVaultCapsSol] = useState(["0.1", "0.1", "0.1", "0.1"]);
  const [vaultFundingSol, setVaultFundingSol] = useState("0.1");
  const [approvedCapSol, setApprovedCapSol] = useState("0.1");
  const [spendAmountSol, setSpendAmountSol] = useState("0.001");
  const [spendRecipient, setSpendRecipient] = useState("");
  const [guardianCategory, setGuardianCategory] = useState(0);
  const [gigAmount, setGigAmount] = useState(4000);
  const [savePercent, setSavePercent] = useState(15);
  const [poolPercent, setPoolPercent] = useState(10);
  const [monthlyInvestment, setMonthlyInvestment] = useState(2000);
  const [annualReturn, setAnnualReturn] = useState(8);
  const [hustleCheckedIn, setHustleCheckedIn] = useState(false);
  const [streakDays, setStreakDays] = useState(12);
  const [pool, setPool] = useState(1750);
  const [podContributionSol, setPodContributionSol] = useState("0.001");
  const [podOrganizerAddress, setPodOrganizerAddress] = useState("");
  const [podProposalAmountSol, setPodProposalAmountSol] = useState("0.001");
  const [podProposalRecipient, setPodProposalRecipient] = useState("");
  const [podChainSummary, setPodChainSummary] = useState("Not checked · seeded member and pool figures are local demo state.");
  const [podStatusLoading, setPodStatusLoading] = useState(false);
  const [votes, setVotes] = useState(3);
  const [hasVoted, setHasVoted] = useState(false);
  const [voteUnconfirmed, setVoteUnconfirmed] = useState(false);
  const [checkinUnconfirmed, setCheckinUnconfirmed] = useState(false);
  const [voteChoice, setVoteChoice] = useState<"mmf" | "buffer">("mmf");
  const [activity, setActivity] = useState(initialActivity);
  const proofRequestId = useRef(0);
  const actionPendingRef = useRef(false);
  const weeklyCheckins = 5 + Number(hustleCheckedIn);

  useEffect(() => {
    let active = true;
    checkSolanaRpc()
      .then((config) => {
        if (active) {
          setRpcStatus("Connected · Solana RPC responded");
          setRpcDisplay(config.display);
        }
      })
      .catch(() => { if (active) setRpcStatus("Offline · Demo state remains available"); });
    getAnchorReadiness().then((readiness) => {
      if (active) setAnchorStatus(readiness.message);
    }).catch(() => {
      if (active) setAnchorStatus("Could not verify the Anchor program on Devnet.");
    });
    return () => { active = false; };
  }, []);

  const split = useMemo(
    () => gigSplit(gigAmount, savePercent, poolPercent),
    [gigAmount, savePercent, poolPercent],
  );
  const projections = useMemo(
    () =>
      [1, 3, 5, 10].map((years) => {
        const months = years * 12;
        const rate = annualReturn / 100 / 12;
        const value =
          rate === 0
            ? monthlyInvestment * months
            : monthlyInvestment *
              (((1 + rate) ** months - 1) / rate) *
              (1 + rate);
        return { years, value };
      }),
    [annualReturn, monthlyInvestment],
  );

  const addActivity = (title: string, detail: string, amount: string) => {
    setActivity((items) => [
      { title, detail, amount, icon: "✓" },
      ...items,
    ]);
  };

  const runAnchorAction = async (
    label: string,
    action: () => Promise<string>,
  ): Promise<ActionOutcome> => {
    if (!wallet) {
      const outcome = {
        mode: "Local Demo State" as const,
        detail: "No wallet connected; this action remains local.",
      };
      setActionStatus(outcome);
      return outcome;
    }
    if (actionPendingRef.current) {
      return {
        mode: "Action Not Executed",
        detail: "Another wallet action is already awaiting completion; no transaction or local action was made.",
      };
    }
    actionPendingRef.current = true;
    setActionPending(true);
    try {
      const signature = await action();
      const outcome = {
        mode: "Deployed Anchor Program (Devnet)" as const,
        detail: `${label} confirmed on Devnet.`,
      };
      setLatestTx(signature);
      setTxLabel(`${label} · ${signature}`);
      setLatestTxStatus("confirmed");
      setActionStatus(outcome);
      return outcome;
    } catch (error) {
      const submitted = error instanceof TransactionConfirmationError;
      if (submitted) {
        setLatestTx(error.signature);
        setLatestTxStatus(error.confirmed ? "failed" : "unconfirmed");
        setTxLabel(
          `${label} · ${error.confirmed ? "confirmed with failure" : "submitted; confirmation unknown"} · ${error.signature}`,
        );
      }
      const detail = submitted
        ? error.confirmed
          ? `${error.message} Signature: ${error.signature}`
          : `${error.message} Signature: ${error.signature}`
        : error instanceof Error
          ? error.message
          : "Anchor transaction failed.";
      const outcome = {
        mode: submitted
          ? error.confirmed
            ? "Devnet Transaction Failed" as const
            : "Devnet Submission Unconfirmed" as const
          : "Local Demo State" as const,
        detail,
      };
      setActionStatus(outcome);
      return outcome;
    } finally {
      actionPendingRef.current = false;
      setActionPending(false);
    }
  };

  const recordDailyCheckIn = async () => {
    if (hustleCheckedIn) {
      setNotice("Today’s habit check-in is already recorded.");
      return;
    }
    const outcome = await runAnchorAction("Daily habit check-in", () =>
      submitStudentAction(wallet!, "recordDailyCheckin", []),
    );
    const unconfirmed = outcome.mode === "Devnet Submission Unconfirmed";
    if (unconfirmed) setCheckinUnconfirmed(true);
    else if (
      outcome.mode === "Deployed Anchor Program (Devnet)" ||
      outcome.mode === "Local Demo State"
    ) {
      setHustleCheckedIn(true);
      setStreakDays((days) => days + 1);
    }
    addActivity(
      "Daily wealth check-in",
      `Micro-save habit · ${outcomeLabel(outcome.mode)}`,
      unconfirmed
        ? "Pending"
        : outcome.mode === "Devnet Transaction Failed" ||
            outcome.mode === "Action Not Executed"
          ? "Not recorded"
          : "Checked in",
    );
    setNotice(
      outcome.mode === "Deployed Anchor Program (Devnet)"
        ? `${outcome.detail} No money was transferred.`
        : outcome.mode === "Devnet Submission Unconfirmed"
          ? `${outcome.detail} Inspect the transaction before trying again.`
          : outcome.mode === "Devnet Transaction Failed" ||
              outcome.mode === "Action Not Executed"
            ? outcome.detail
          : `${outcome.detail} Local habit check-in recorded; no money was transferred.`,
    );
  };

  const connectWallet = async () => {
    const provider = window.solana;
    if (!provider) {
      setNotice("No Solana wallet detected. Demo mode is ready; install Phantom to sign Devnet transactions.");
      return;
    }
    try {
      const response = await provider.connect();
      const address = response.publicKey.toString();
      setWallet(provider);
      setWalletAddress(address);
      setNotice("Wallet connected. Transactions require your wallet approval.");
    } catch (error) {
      setNotice(error instanceof Error ? `Wallet connection failed: ${error.message}` : "Wallet connection was cancelled.");
    }
  };

  const loadProof = async (topic: ProofTopic) => {
    setProofTopic(topic);
    if (topic !== "costs") setRequestProofAttached(false);
    setProofLoading(true);
    setProofOpen(true);
    setProof(null);
    const requestId = ++proofRequestId.current;
    try {
      const response = await fetch("/api/proof", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic }),
        signal: AbortSignal.timeout(18_000),
      });
      if (!response.ok) throw new Error("Proof request failed");
      const result = (await response.json()) as ProofResult;
      if (result.topic !== topic || !result.insight || !result.source) {
        throw new Error("The proof service returned an invalid response.");
      }
      if (requestId === proofRequestId.current) {
        setProof(result);
        if (topic === "costs") setRequestProofAttached(true);
      }
    } catch {
      if (requestId === proofRequestId.current) {
        setProof({
          topic,
          label: proofTopics[topic].label,
          source: proofTopics[topic].url,
          status: "fallback",
          insight: proofTopics[topic].fallback,
          fetchedAt: new Date().toISOString(),
        });
        if (topic === "costs") setRequestProofAttached(true);
      }
    } finally {
      if (requestId === proofRequestId.current) setProofLoading(false);
    }
  };

  const recordReceipt = async (description: string) => {
    if (actionPendingRef.current) {
      setNotice("Another wallet action is awaiting completion. Try again after it finishes.");
      return;
    }
    if (!wallet || !proof) {
      const localId = `DEMO-${Date.now().toString(36).toUpperCase()}`;
      setActionStatus({
        mode: "Local Demo State",
        detail: `Receipt ${localId} saved in this browser session; no transaction was sent.`,
      });
      addActivity(description, "Saved locally · Demo mode", "Recorded");
      setNotice("Receipt recorded in this demo session only. Connect a wallet and approve a transaction to write on Devnet.");
      return;
    }

    actionPendingRef.current = true;
    setActionPending(true);
    try {
      const hash = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(
          JSON.stringify({ topic: proof.topic, source: proof.source, insight: proof.insight }),
        ),
      );
      const proofHash = new Uint8Array(hash);
      const digest = Array.from(new Uint8Array(hash))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
      const readiness = await getAnchorReadiness();
      const signature = readiness.available
        ? await submitProofAttestation(wallet, proofHash)
        : await writeMemoAttestation(wallet, `SHARP-COMRADE ${proof.topic} proof sha256:${digest}`);
      setLatestTx(signature);
      setTxLabel(`${readiness.available ? "Anchor attestation" : "Memo receipt"} · ${signature}`);
      setLatestTxStatus("confirmed");
      setActionStatus({
        mode: readiness.available ? "Deployed Anchor Program (Devnet)" : "Devnet Memo Receipt",
        detail: readiness.available
          ? "Proof hash attestation confirmed on Devnet."
          : "Proof hash confirmed on Devnet via the Memo program.",
      });
      addActivity(
        description,
        `${readiness.available ? "Deployed Anchor Program (Devnet)" : "Devnet Memo Receipt"} · Confirmed`,
        "Confirmed",
      );
      setNotice(readiness.available
        ? "Anchor proof attestation confirmed on Solana Devnet."
        : "Memo receipt confirmed on Solana Devnet.");
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Transaction was not completed.";
      if (error instanceof TransactionConfirmationError) {
        setLatestTx(error.signature);
        setLatestTxStatus(error.confirmed ? "failed" : "unconfirmed");
        setTxLabel(
          `Proof receipt · ${error.confirmed ? "confirmed with failure" : "submitted; confirmation unknown"} · ${error.signature}`,
        );
        if (!error.confirmed) {
          setActionStatus({
            mode: "Devnet Submission Unconfirmed",
            detail: `${detail} Do not retry until you inspect this signature.`,
          });
          setNotice(`${detail} Inspect the transaction before retrying.`);
          return;
        }
      }
      const localId = `DEMO-${Date.now().toString(36).toUpperCase()}`;
      setActionStatus({
        mode: "Local Demo State",
        detail: `Memo was not confirmed; local receipt ${localId} was saved instead.`,
      });
      addActivity(description, "Local Demo State · Memo was not confirmed", "Recorded");
      setNotice(`Devnet receipt failed; saved a local demo receipt instead. ${detail}`);
    } finally {
      actionPendingRef.current = false;
      setActionPending(false);
    }
  };

  const submitRequest = async () => {
    if (!Number.isSafeInteger(requestAmount) || requestAmount <= 0) {
      setNotice("Enter a whole-number KSh amount greater than zero.");
      return;
    }
    if (!requestReason.trim()) {
      setNotice("Add a short reason so your guardian can review the request.");
      return;
    }
    if (!requestProofAttached) {
      setNotice("Fetching a campus-cost snapshot. Review it, then submit the request.");
      await loadProof("costs");
      return;
    }
    const selected =
      categories.find((category) => category.name === requestCategory) ||
      categories[0];
    const result = evaluateBudgetRequest(
      { name: selected.name, limit: selected.amount, spent: selected.amount * 0.62 },
      requestAmount,
    );
    if (!result.allowed) {
      setNotice(result.reason);
      return;
    }
    const outcome = await runAnchorAction("Guardian reallocation request", () =>
      submitStudentAction(wallet!, "requestReallocation", [
        categories.indexOf(selected),
        BigInt(requestAmount),
      ]),
    );
    const proofStatus = requestProofAttached
      ? `Browser-only campus-cost ${proof?.status === "live" ? "Firecrawl proof" : "fallback snapshot"} context`
      : "No proof attached";
    addActivity(
      "Top-up / reallocation request sent",
      `${selected.name} · ${proofStatus} · ${outcome.mode} · Local reason: ${requestReason.trim().slice(0, 100)}`,
      money(requestAmount),
    );
    setNotice(
      outcome.mode === "Deployed Anchor Program (Devnet)"
        ? `${result.reason} Request recorded on Devnet in KSh accounting units; it does not transfer funds. The research context stays in this browser.`
        : outcome.mode === "Devnet Submission Unconfirmed"
          ? `${outcome.detail} Inspect the signature before retrying; research context remains browser-only.`
          : outcome.mode === "Devnet Transaction Failed"
            ? `${outcome.detail} No local request was recorded; research context remains browser-only.`
            : outcome.mode === "Action Not Executed"
              ? outcome.detail
            : `${result.reason} Request recorded in local demo state. ${outcome.detail}`,
    );
  };

  const logGig = async () => {
    if (!Number.isSafeInteger(gigAmount) || gigAmount <= 0) {
      setNotice("Enter a whole-number gig amount greater than zero.");
      return;
    }
    const outcome = await runAnchorAction("Gig split accounting", () =>
      submitStudentAction(wallet!, "recordGigIncome", [
        BigInt(gigAmount),
        Math.round(savePercent * 100),
        Math.round(poolPercent * 100),
      ]),
    );
    addActivity(
      "Gig income split",
      `Personal wealth / pod / available · ${outcomeLabel(outcome.mode)}`,
      outcome.mode === "Devnet Submission Unconfirmed"
        ? "Pending"
        : outcome.mode === "Devnet Transaction Failed"
          ? "Failed"
          : `+ ${money(split.personal + split.pod)}`,
    );
    setNotice(
      `${money(split.personal)} to personal wealth, ${money(split.pod)} to pod, ${money(split.available)} available. ${outcome.mode === "Deployed Anchor Program (Devnet)" ? "The Anchor instruction records KSh accounting totals only; no SOL was transferred." : outcome.mode === "Devnet Submission Unconfirmed" ? outcome.detail : `No transfer was made. ${outcome.detail}`}`,
    );
  };

  const refreshPodStatus = async () => {
    if (!wallet) {
      setPodChainSummary("Connect a wallet to inspect on-chain pod data.");
      return;
    }
    const organizer = podOrganizerAddress.trim() || walletAddress;
    if (!organizer) {
      setPodChainSummary("Enter a pod organizer address.");
      return;
    }
    setPodStatusLoading(true);
    try {
      const state = await readPodOnChainSummary(wallet, organizer);
      setVotes(Number(state.votes[0] + state.votes[1]));
      setPodChainSummary(
        `On-chain pod · ${state.totalContributions.toString()} lamports contributed · proposal #${state.nonce.toString()} ${state.executed ? "closed" : "active"} · ${state.proposalAmount.toString()} lamports proposed · ${state.votes[0].toString()} MMF / ${state.votes[1].toString()} buffer votes · ${state.isMember ? "connected wallet is a member" : "connected wallet is not a member"}`,
      );
    } catch (error) {
      setPodChainSummary(error instanceof Error ? error.message : "Could not read on-chain pod state.");
    } finally {
      setPodStatusLoading(false);
    }
  };

  const castVote = async () => {
    if (hasVoted) {
      setNotice("Your vote is already recorded for this demo session.");
      return;
    }
    const choice = voteChoice === "mmf" ? "MMF research" : "emergency buffer";
    const outcome = await runAnchorAction("KU pod allocation vote", () =>
      submitPodVote(
        wallet!,
        podOrganizerAddress.trim() || walletAddress,
        voteChoice === "mmf" ? 0 : 1,
      ),
    );
    if (outcome.mode === "Deployed Anchor Program (Devnet)") {
      void refreshPodStatus();
    }
    if (outcome.mode === "Devnet Submission Unconfirmed") {
      setVoteUnconfirmed(true);
    } else if (outcome.mode !== "Devnet Transaction Failed") {
      setHasVoted(true);
    }
    if (outcome.mode === "Local Demo State") {
      setVotes((value) => Math.min(5, value + 1));
    }
    setNotice(
      outcome.mode === "Deployed Anchor Program (Devnet)"
        ? `Vote for ${choice} recorded on Devnet. Allocation is not executed by voting.`
        : outcome.mode === "Devnet Submission Unconfirmed"
          ? `${outcome.detail} Inspect the signature before retrying.`
          : outcome.mode === "Devnet Transaction Failed" ||
              outcome.mode === "Action Not Executed"
            ? outcome.detail
            : `${outcome.detail} Your vote was recorded in local demo state; allocation was not executed.`,
    );
    addActivity(
      "KU Micro-Wealth Pod vote",
      `Strategy: ${choice} · ${outcomeLabel(outcome.mode)}`,
      outcome.mode === "Devnet Submission Unconfirmed"
        ? "Pending"
        : outcome.mode === "Devnet Transaction Failed"
          ? "Failed"
          : "Vote recorded",
    );
  };

  const contribute = async () => {
    let lamports: bigint;
    try {
      lamports = solToLamports(podContributionSol);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Enter a valid SOL contribution.");
      return;
    }
    const solAmount = Number(podContributionSol);
    const outcome = await runAnchorAction("KU pod contribution", () =>
      submitPodContribution(
        wallet!,
        podOrganizerAddress.trim() || walletAddress,
        lamports,
      ),
    );
    if (outcome.mode === "Deployed Anchor Program (Devnet)") {
      void refreshPodStatus();
    }
    if (outcome.mode === "Local Demo State") {
      setPool((value) => value + 100);
    }
    addActivity(
      outcome.mode === "Deployed Anchor Program (Devnet)" ? "Pod contribution" : "Pod contribution preview",
      `Kenyatta University · ${outcomeLabel(outcome.mode)}`,
      outcome.mode === "Deployed Anchor Program (Devnet)"
        ? `+ ${solAmount} SOL`
        : outcome.mode === "Devnet Submission Unconfirmed"
          ? "Pending"
          : outcome.mode === "Devnet Transaction Failed"
            ? "Failed"
            : `+ ${money(100)}`,
    );
    setNotice(outcome.mode === "Deployed Anchor Program (Devnet)"
      ? `${solAmount} Devnet SOL contribution confirmed in the KU pod. This is a real transfer.`
      : outcome.mode === "Devnet Submission Unconfirmed"
        ? `${outcome.detail} Inspect the signature before retrying.`
        : outcome.mode === "Devnet Transaction Failed"
          ? `${outcome.detail} No local contribution was recorded.`
          : outcome.mode === "Action Not Executed"
            ? outcome.detail
          : `KSh 100 added to the local demo pool; no funds moved. ${outcome.detail}`);
  };

  const targetStudent = () => vaultStudentAddress.trim() || walletAddress;

  const initializeAllowanceVault = async () => {
    let categoryCaps: bigint[];
    try {
      categoryCaps = vaultCapsSol.map((amount) => solToLamports(amount));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Enter valid SOL caps.");
      return;
    }
    const outcome = await runAnchorAction("Allowance vault initialization", () =>
      submitInitializeVault(wallet!, targetStudent(), categoryCaps),
    );
    addActivity(
      "Allowance vault initialization",
      `${outcomeLabel(outcome.mode)} · Category caps set in lamports`,
      outcome.mode === "Deployed Anchor Program (Devnet)" ? "Initialized" : outcome.mode === "Devnet Submission Unconfirmed" ? "Pending" : "Preview",
    );
    setNotice(outcome.mode === "Deployed Anchor Program (Devnet)"
      ? `${outcome.detail} Four category caps are denominated in lamports.`
      : outcome.mode === "Devnet Submission Unconfirmed"
        ? `${outcome.detail} Inspect the signature before retrying.`
        : `No vault was initialized on-chain. ${outcome.detail}`);
  };

  const fundAllowanceVault = async () => {
    let amount: bigint;
    try {
      amount = solToLamports(vaultFundingSol);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Enter a valid SOL amount.");
      return;
    }
    const outcome = await runAnchorAction("Allowance vault funding", () =>
      submitFundVault(wallet!, targetStudent(), amount),
    );
    addActivity(
      "Guardian allowance vault funding",
      `${outcomeLabel(outcome.mode)} · ${vaultFundingSol} SOL`,
      outcome.mode === "Deployed Anchor Program (Devnet)" ? `− ${vaultFundingSol} SOL` : outcome.mode === "Devnet Submission Unconfirmed" ? "Pending" : "Preview",
    );
    setNotice(outcome.mode === "Deployed Anchor Program (Devnet)"
      ? `${outcome.detail} ${vaultFundingSol} Devnet SOL was transferred to the vault.`
      : outcome.mode === "Devnet Submission Unconfirmed"
        ? `${outcome.detail} Inspect the signature before retrying.`
        : `No SOL moved. ${outcome.detail}`);
  };

  const approveReallocation = async () => {
    let newCap: bigint;
    try {
      newCap = solToLamports(approvedCapSol);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Enter a valid SOL cap.");
      return;
    }
    const outcome = await runAnchorAction("Guardian category-cap approval", () =>
      submitApproveReallocation(wallet!, targetStudent(), guardianCategory, newCap),
    );
    addActivity(
      "Guardian category-cap review",
      `${categories[guardianCategory].name} · ${outcomeLabel(outcome.mode)}`,
      outcome.mode === "Deployed Anchor Program (Devnet)" ? "Approved" : outcome.mode === "Devnet Submission Unconfirmed" ? "Pending" : "Preview",
    );
    setNotice(outcome.mode === "Deployed Anchor Program (Devnet)"
      ? `${outcome.detail} New on-chain spending cap: ${approvedCapSol} SOL. The request itself was recorded in KSh.`
      : outcome.mode === "Devnet Submission Unconfirmed"
        ? `${outcome.detail} Inspect the signature before retrying.`
        : `No on-chain cap was changed. ${outcome.detail}`);
  };

  const recordCategorySpend = async () => {
    let amount: bigint;
    try {
      amount = solToLamports(spendAmountSol);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Enter a valid SOL amount.");
      return;
    }
    const guardianAddress =
      process.env.NEXT_PUBLIC_KIPAWAGUARD_GUARDIAN_ADDRESS || walletAddress;
    const outcome = await runAnchorAction("Category spending", () =>
      submitRecordSpend(
        wallet!,
        guardianAddress,
        spendRecipient.trim(),
        guardianCategory,
        amount,
      ),
    );
    addActivity(
      "Category spending",
      `${categories[guardianCategory].name} · ${outcomeLabel(outcome.mode)}`,
      outcome.mode === "Deployed Anchor Program (Devnet)" ? `− ${spendAmountSol} SOL` : outcome.mode === "Devnet Submission Unconfirmed" ? "Pending" : "Preview",
    );
    setNotice(outcome.mode === "Deployed Anchor Program (Devnet)"
      ? `${outcome.detail} ${spendAmountSol} Devnet SOL was transferred to the specified recipient.`
      : outcome.mode === "Devnet Submission Unconfirmed"
        ? `${outcome.detail} Inspect the signature before retrying.`
        : `No funds moved. ${outcome.detail}`);
  };

  const proposePodAllocation = async () => {
    let amount: bigint;
    try {
      amount = solToLamports(podProposalAmountSol);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Enter a valid SOL amount.");
      return;
    }
    const outcome = await runAnchorAction("KU pod allocation proposal", () =>
      submitPodProposal(
        wallet!,
        podProposalRecipient.trim(),
        amount,
        voteChoice === "mmf" ? 0 : 1,
      ),
    );
    if (outcome.mode === "Deployed Anchor Program (Devnet)") {
      void refreshPodStatus();
    }
    addActivity(
      "KU pod allocation proposal",
      `Choice: ${voteChoice === "mmf" ? "MMF research" : "emergency buffer"} · ${outcomeLabel(outcome.mode)}`,
      outcome.mode === "Deployed Anchor Program (Devnet)" ? `${podProposalAmountSol} SOL proposed` : outcome.mode === "Devnet Submission Unconfirmed" ? "Pending" : "Preview",
    );
    setNotice(outcome.mode === "Deployed Anchor Program (Devnet)"
      ? `${outcome.detail} Members must approve it before execution.`
      : outcome.mode === "Devnet Submission Unconfirmed"
        ? `${outcome.detail} Inspect the signature before retrying.`
        : `No on-chain proposal was created. ${outcome.detail}`);
  };

  const executePodAllocation = async () => {
    const outcome = await runAnchorAction("KU pod allocation execution", () =>
      submitPodAllocation(wallet!, podProposalRecipient.trim()),
    );
    if (outcome.mode === "Deployed Anchor Program (Devnet)") {
      void refreshPodStatus();
    }
    addActivity(
      "KU pod allocation execution",
      outcomeLabel(outcome.mode),
      outcome.mode === "Deployed Anchor Program (Devnet)" ? "Executed" : outcome.mode === "Devnet Submission Unconfirmed" ? "Pending" : "Preview",
    );
    setNotice(outcome.mode === "Deployed Anchor Program (Devnet)"
      ? `${outcome.detail} The on-chain majority-approved allocation was executed.`
      : outcome.mode === "Devnet Submission Unconfirmed"
        ? `${outcome.detail} Inspect the signature before retrying.`
        : `No allocation was executed. ${outcome.detail}`);
  };

  const previewKenyanRail = () => {
    try {
      const preview = previewRailSettlement(1000);
      setRailPreview(
        `${preview.status}: ${money(preview.amountKsh)} ≈ $${preview.demoUsdEquivalent.toFixed(2)} at KSh 129 / USD. Reference ${preview.reference}; no transfer occurred.`,
      );
    } catch (error) {
      setRailPreview(error instanceof Error ? error.message : "Unable to preview rail.");
    }
  };

  const title = screen === "settings"
    ? "Settings & status"
    : navigation.find((item) => item.id === screen)?.label ?? "Overview";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setScreen("overview"); }}>
          <span className="brand-mark">S</span>
          <span><strong>sharp</strong><small>COMRADE</small></span>
        </a>
        <div className="workspace-label">YOUR MONEY SPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              className={`nav-item ${screen === item.id ? "active" : ""}`}
              key={item.id}
              onClick={() => setScreen(item.id)}
            >
              <Icon>{item.icon}</Icon>{item.label}
              {item.id === "receipts" && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="pod-mini">
            <span className="pod-mini-icon">◎</span>
            <span><strong>KU Wealth Pod</strong><small>5 members · active</small></span>
            <span className="online-dot" />
          </div>
          <button className="nav-item settings-link" onClick={() => setScreen("settings")}>
            <Icon>⚙</Icon> Settings & status
          </button>
          <div className="profile">
            <div className="avatar">AM</div>
            <span><strong>Amani M.</strong><small>Student account</small></span>
            <span className="profile-menu">···</span>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>My workspace</span><b>/</b><strong>{title}</strong></div>
          <div className="topbar-actions">
            <span className="network-pill"><i /> {CLUSTER}</span>
            <button className="wallet-button" onClick={connectWallet}>
              <span className="wallet-symbol">◈</span>
              {walletAddress ? `${walletAddress.slice(0, 4)}…${walletAddress.slice(-4)}` : "Connect wallet"}
            </button>
            <button className="mobile-settings" aria-label="Settings" onClick={() => setScreen("settings")}>⚙</button>
          </div>
        </header>

        <div className="page-content">
          {notice && (
            <div className="notice" role="status">
              <span>{notice}</span><button aria-label="Dismiss notification" onClick={() => setNotice("")}>×</button>
            </div>
          )}

          {screen === "overview" && (
            <>
              <section className="welcome-row">
                <div>
                  <div className="eyebrow">SATURDAY, NOVEMBER 28, 2026 <span className="live-tag"><i /> DEMO SPACE</span></div>
                  <h1>Habari, Amani <span>✦</span></h1>
                  <p>Your money has a plan. Here&apos;s where things stand this month.</p>
                </div>
                <button className="button-primary" onClick={() => loadProof("market")}><span>✦</span> Research with agent</button>
              </section>

              <section className="stats-grid">
                <article className="stat-card inflow-card">
                  <div className="stat-head"><span>MONTHLY INFLOW</span><span className="stat-icon mint-icon">↘</span></div>
                  <strong>{money(12000)}</strong>
                  <div className="stat-foot"><span className="dot mint-dot" /> Illustrative baseline <span className="separator">·</span> <b>Nov 2026</b></div>
                </article>
                <article className="stat-card">
                  <div className="stat-head"><span>GUARDIAN UPKEEP</span><span className="stat-icon blue-icon">⌂</span></div>
                  <strong>{money(8000)}</strong>
                  <div className="stat-foot"><span className="dot blue-dot" /> 4 category guardrails <span className="separator">·</span> <b>40% core</b></div>
                </article>
                <article className="stat-card">
                  <div className="stat-head"><span>GIG / SIDE-HUSTLE</span><span className="stat-icon purple-icon">↗</span></div>
                  <strong>{money(4000)}</strong>
                  <div className="stat-foot"><span className="dot purple-dot" /> Habit split enabled <span className="separator">·</span> <b>60% focus</b></div>
                </article>
                <article className="stat-card surplus-card">
                  <div className="stat-head"><span>FLEXIBLE SURPLUS</span><span className="stat-icon orange-icon">◎</span></div>
                  <strong>{money(3500)}</strong>
                  <div className="stat-foot"><span className="dot orange-dot" /> After core needs <span className="separator">·</span> <b>Not double-counted</b></div>
                </article>
              </section>

              <section className="dashboard-grid">
                <article className="panel spend-panel">
                  <div className="panel-heading">
                    <div><h2>Monthly needs</h2><p>Core monthly needs · category allocation caps</p></div>
                    <button className="subtle-button" onClick={() => setScreen("guardian")}>Manage budgets <span>→</span></button>
                  </div>
                  <div className="spend-total"><strong>{money(8500)}</strong><span>of {money(8500)} allocated</span></div>
                  <div className="spend-meter"><span className="meter-food" /><span className="meter-fare" /><span className="meter-study" /><span className="meter-health" /></div>
                  <div className="category-list">
                    {categories.map((category, index) => (
                      <div className="category-row" key={category.name}>
                        <span className={`category-icon ${category.color}`}>{category.icon}</span>
                        <span className="category-name">{category.name}<small>{index === 0 ? "62% used" : index === 1 ? "48% used" : index === 2 ? "31% used" : "15% reserved"}</small></span>
                        <span className="category-value">{money(category.amount)}<small>monthly cap</small></span>
                      </div>
                    ))}
                  </div>
                </article>

                <article className="panel habit-panel">
                  <div className="panel-heading">
                    <div><h2>Your wealth habit</h2><p>Small steps, steady growth</p></div>
                    <span className="streak-badge">✦ 12 day streak</span>
                  </div>
                  <div className="habit-amount"><strong>{money(100)}</strong><span>/ day target</span></div>
                  <div className="week-labels"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span></div>
                  <div className="week-dots">{Array.from({ length: 7 }, (_, index) => index < weeklyCheckins).map((done, index) => <span className={done ? "done" : ""} key={index}>{done ? "✓" : ""}</span>)}</div>
                  <div className="habit-bottom">
                    <span><b>{weeklyCheckins} of 7</b><small>this week</small></span>
                    <button className="checkin-button" disabled={hustleCheckedIn || checkinUnconfirmed || actionPending} onClick={() => void recordDailyCheckIn()}>{hustleCheckedIn ? "✓ Checked in" : checkinUnconfirmed ? "Confirmation pending" : actionPending ? "Submitting…" : "＋ Check in"}</button>
                  </div>
                </article>

                <article className="panel activity-panel">
                  <div className="panel-heading"><div><h2>Recent activity</h2><p>Your latest money moves</p></div><button className="text-button" onClick={() => setScreen("receipts")}>View all →</button></div>
                  <div className="activity-list">
                    {activity.slice(0, 4).map((item, index) => (
                      <div className="activity-row" key={`${item.title}-${index}`}>
                        <span className={`activity-icon activity-${index % 3}`}>{item.icon}</span>
                        <span className="activity-copy"><strong>{item.title}</strong><small>{item.detail}</small></span>
                        <span className="activity-amount">{item.amount}</span>
                      </div>
                    ))}
                  </div>
                </article>
              </section>
              <DemoBanner onClick={() => setScreen("settings")} />
            </>
          )}

          {screen === "guardian" && (
            <section className="screen-stack">
              <ScreenIntro eyebrow="40% · PARENT / GUARDIAN GUARDRAILS" title="A safety net, not a cage." description="Clear category budgets and respectful requests keep students supported without invasive monitoring." />
              <div className="two-column">
                <article className="panel">
                  <div className="panel-heading"><div><h2>Monthly category budgets</h2><p>{money(8000)} guardian upkeep + {money(4000)} student gig income · {money(8500)} core needs · {money(3500)} surplus</p></div><span className="status-badge">Illustrative baseline</span></div>
                  <div className="category-list large-list">{categories.map((category, index) => <div className="category-row" key={category.name}><span className={`category-icon ${category.color}`}>{category.icon}</span><span className="category-name">{category.name}<small>{index === 0 ? "KSh 2,604 used" : index === 1 ? "KSh 960 used" : index === 2 ? "KSh 403 used" : "KSh 150 used"}</small></span><span className="category-value">{money(category.amount)}<small>monthly cap</small></span></div>)}</div>
                  <div className="privacy-note"><span>◉</span><p><strong>Privacy-respecting mentor view</strong><br />Guardians see allowance usage and student opt-in milestones—not private gig details.</p></div>
                </article>
                <article className="panel request-panel">
                  <div className="panel-heading"><div><h2>Request a top-up</h2><p>Non-blocking · Send a reasoned request</p></div><span className="request-mark">↗</span></div>
                  <p className="form-intro">Need a little more room this month? Requests are reviewed by your guardian and never silently block essential spending.</p>
                  <label className="field-label" htmlFor="request-category">CATEGORY</label>
                  <select id="request-category" value={requestCategory} onChange={(event) => setRequestCategory(event.target.value)}>{categories.map((category) => <option key={category.name}>{category.name}</option>)}</select>
                  <label className="field-label" htmlFor="request-amount">AMOUNT (KSh)</label>
                  <input id="request-amount" type="number" min="1" value={requestAmount} onChange={(event) => setRequestAmount(Number(event.target.value))} />
                  <label className="field-label" htmlFor="request-reason">WHY DO YOU NEED IT?</label>
                  <textarea id="request-reason" value={requestReason} onChange={(event) => setRequestReason(event.target.value)} rows={3} />
                  <button className="text-button proof-request" onClick={() => void loadProof("costs")}>{requestProofAttached ? `Browser context: ${proof?.status === "live" ? "Live Firecrawl" : "fallback snapshot"} reviewed ✓` : "Check campus costs with Firecrawl →"}</button>
                  <button className="button-primary full-button" disabled={actionPending} onClick={() => void submitRequest()}>{actionPending ? "Submitting…" : "Send request for review"} <span>→</span></button>
                  <small className="form-footnote">Anchor records the KSh request amount only; proof and reason remain browser-side context, and no funds move.</small>
                </article>
              </div>
              <article className="panel anchor-tools">
                <div className="panel-heading">
                  <div><h2>Devnet guardian & vault controls</h2><p>Real Anchor instructions only when an executable program is verified; every SOL amount is explicit.</p></div>
                  <span className="status-badge">Wallet signature required</span>
                </div>
                <label className="field-label" htmlFor="vault-student">STUDENT WALLET ADDRESS</label>
                <input id="vault-student" value={vaultStudentAddress} onChange={(event) => setVaultStudentAddress(event.target.value)} placeholder={walletAddress || "Defaults to connected wallet"} />
                <div className="anchor-tools-grid">
                  <div className="anchor-tool-block">
                    <h3>Initialize allowance vault</h3>
                    <p>Set separate category spending caps in SOL lamports. These are not KSh budget values.</p>
                    {categories.map((category, index) => (
                      <label className="field-label" key={category.name} htmlFor={`vault-cap-${index}`}>
                        {category.name.toUpperCase()} CAP (SOL)
                        <input
                          id={`vault-cap-${index}`}
                          type="number"
                          min="0.000000001"
                          max="100"
                          step="0.001"
                          value={vaultCapsSol[index]}
                          onChange={(event) => setVaultCapsSol((caps) => caps.map((cap, capIndex) => capIndex === index ? event.target.value : cap))}
                        />
                      </label>
                    ))}
                    <button className="button-primary full-button" disabled={actionPending} onClick={() => void initializeAllowanceVault()}>Initialize vault →</button>
                  </div>
                  <div className="anchor-tool-block">
                    <h3>Fund the vault</h3>
                    <p>This transfers the exact displayed Devnet SOL from the connected guardian wallet.</p>
                    <label className="field-label" htmlFor="vault-funding-sol">FUNDING AMOUNT (SOL)</label>
                    <input id="vault-funding-sol" type="number" min="0.000000001" max="100" step="0.001" value={vaultFundingSol} onChange={(event) => setVaultFundingSol(event.target.value)} />
                    <button className="button-primary full-button" disabled={actionPending} onClick={() => void fundAllowanceVault()}>Fund vault →</button>
                  </div>
                  <div className="anchor-tool-block">
                    <h3>Review a pending KSh request</h3>
                    <p>The request is recorded in KSh. The guardian sets its on-chain category cap in SOL lamports.</p>
                    <label className="field-label" htmlFor="guardian-category">CATEGORY</label>
                    <select id="guardian-category" value={guardianCategory} onChange={(event) => setGuardianCategory(Number(event.target.value))}>
                      {categories.map((category, index) => <option value={index} key={category.name}>{category.name}</option>)}
                    </select>
                    <label className="field-label" htmlFor="approved-cap-sol">NEW CATEGORY CAP (SOL)</label>
                    <input id="approved-cap-sol" type="number" min="0.000000001" max="100" step="0.001" value={approvedCapSol} onChange={(event) => setApprovedCapSol(event.target.value)} />
                    <button className="button-primary full-button" disabled={actionPending} onClick={() => void approveReallocation()}>Approve cap change →</button>
                  </div>
                  <div className="anchor-tool-block">
                    <h3>Record an on-chain category spend</h3>
                    <p>Requires the student wallet and guardian address configured above; sends SOL to the recipient.</p>
                    <label className="field-label" htmlFor="spend-recipient">RECIPIENT WALLET ADDRESS</label>
                    <input id="spend-recipient" value={spendRecipient} onChange={(event) => setSpendRecipient(event.target.value)} placeholder="System wallet public key" />
                    <label className="field-label" htmlFor="spend-amount-sol">SPEND AMOUNT (SOL)</label>
                    <input id="spend-amount-sol" type="number" min="0.000000001" max="100" step="0.001" value={spendAmountSol} onChange={(event) => setSpendAmountSol(event.target.value)} />
                    <button className="button-primary full-button" disabled={actionPending} onClick={() => void recordCategorySpend()}>Send category spend →</button>
                  </div>
                </div>
              </article>
            </section>
          )}

          {screen === "habits" && (
            <section className="screen-stack">
              <ScreenIntro eyebrow="60% · KENYAN STUDENT WEALTH" title="Make your hustle work harder." description="Model daily micro-habits, gig splits and compounding. Change the inputs and see your own path." />
              <div className="two-column">
                <article className="panel">
                  <div className="panel-heading"><div><h2>Kazi / gig split</h2><p>Separate side-hustle income from guardian upkeep</p></div><span className="status-badge">Editable</span></div>
                  <label className="field-label" htmlFor="gig-income">MONTHLY GIG INCOME (KSh)</label>
                  <input id="gig-income" type="number" min="0" value={gigAmount} onChange={(event) => setGigAmount(Number(event.target.value))} />
                  <div className="slider-control"><label htmlFor="personal-percent">Personal wealth vault <b>{savePercent}%</b></label><input id="personal-percent" type="range" min="0" max="40" value={savePercent} onChange={(event) => setSavePercent(Number(event.target.value))} /></div>
                  <div className="slider-control"><label htmlFor="pool-percent">Campus pod / buffer <b>{poolPercent}%</b></label><input id="pool-percent" type="range" min="0" max="40" value={poolPercent} onChange={(event) => setPoolPercent(Number(event.target.value))} /></div>
                  <div className="split-results">
                    <div><span className="result-dot purple-dot" /><span>Personal wealth</span><b>{money(split.personal)}</b></div>
                    <div><span className="result-dot mint-dot" /><span>Campus pod / buffer</span><b>{money(split.pod)}</b></div>
                    <div><span className="result-dot grey-dot" /><span>Available to spend</span><b>{money(split.available)}</b></div>
                  </div>
                  <button className="button-primary full-button" disabled={actionPending} onClick={() => void logGig()}>{actionPending ? "Submitting…" : "Record this month's split"} <span>→</span></button>
                  <small className="form-footnote">Anchor records the KSh split totals only; no income or funds are transferred.</small>
                </article>
                <article className="panel">
                  <div className="panel-heading"><div><h2>Daily wealth habit</h2><p>Start with a small, repeatable action</p></div><span className="streak-badge">✦ Seeded demo · {streakDays} days</span></div>
                  <div className="habit-setting"><span className="habit-setting-icon">◷</span><span><strong>Micro-save target</strong><small>Auto-save reminder · not an automatic transfer</small></span><strong>{money(100)}<small>/ day</small></strong></div>
                  <div className="habit-progress"><span style={{ width: "71%" }} /></div>
                  <div className="habit-foot"><span>{weeklyCheckins} / 7 check-ins this week</span><button className="text-button" disabled={hustleCheckedIn || checkinUnconfirmed || actionPending} onClick={() => void recordDailyCheckIn()}>{hustleCheckedIn ? "Checked in ✓" : checkinUnconfirmed ? "Confirmation pending" : actionPending ? "Submitting…" : "Check in today →"}</button></div>
                  <small className="form-footnote">Monthly scorecard below is illustrative demo data; the connected check-in records only the on-chain habit event.</small>
                  <div className="scorecard">
                    <div><small>MONTHLY CONSISTENCY</small><b>78%</b></div><div><small>SAVINGS RATE</small><b>16.7%</b></div><div><small>EMERGENCY BUFFER</small><b>1.2 mo</b></div>
                  </div>
                </article>
              </div>
              <article className="panel investment-map">
                <div className="panel-heading">
                  <div><h2>Kenyan low-cash investment map</h2><p>Compare constraints before choosing; all live terms require provider verification.</p></div>
                  <button className="text-button" onClick={() => void loadProof("market")}>Research current context →</button>
                </div>
                <div className="investment-grid">
                  <div><strong>Money Market Funds</strong><p>Low starting amounts; compare fees, liquidity, withdrawal timing, and daily accrual terms.</p></div>
                  <div><strong>NSE shares · Ziidi Trader</strong><p>Eligibility includes age 18+; check M-PESA access, trading windows, and provider rules.</p></div>
                  <div><strong>SACCOs & campus chama</strong><p>Peer accountability and scheduled contributions; governance and dividends vary.</p></div>
                  <div><strong>CBK T-bills / T-bonds</strong><p>Useful benchmark; direct minimums, auction schedules, and time horizons differ.</p></div>
                  <div><strong>Solana yield / RWA</strong><p>Protocol and counterparty risk apply. Devnet SOL and test assets have no investment yield.</p></div>
                </div>
                <small className="form-footnote">Illustrative comparison only—not financial advice. Confirm current terms with regulated providers.</small>
              </article>
              <article className="panel projection-panel">
                <div className="panel-heading"><div><h2>What could consistency become?</h2><p>Illustrative projection · no yield is guaranteed</p></div><span className="projection-tag">COMPOUNDING SIMULATOR</span></div>
                <div className="projection-controls">
                  <label>Monthly allocation <input type="number" min="0" max="3500" step="100" value={monthlyInvestment} onChange={(event) => { const value = Number(event.target.value); setMonthlyInvestment(Number.isFinite(value) ? Math.min(3500, Math.max(0, value)) : 0); }} /></label>
                  <label>Illustrative annual return <input type="number" min="0" max="50" step="0.5" value={annualReturn} onChange={(event) => { const value = Number(event.target.value); setAnnualReturn(Number.isFinite(value) ? Math.min(50, Math.max(0, value)) : 0); }} />%</label>
                  <span className="projection-disclaimer">Editable planning assumption only. Not financial advice.</span>
                </div>
                <div className="projection-grid">{projections.map(({ years, value }) => <div className="projection-item" key={years}><span>{years} {years === 1 ? "YEAR" : "YEARS"}</span><strong>{money(value)}</strong><small>from {money(monthlyInvestment * years * 12)} contributions</small><div className="projection-bar"><span style={{ height: `${Math.min(100, 25 + years * 7)}%` }} /></div></div>)}</div>
                <div className="surplus-note"><span>↗</span> Baseline monthly surplus: <strong>{money(3500)}</strong> · Habit allocation: <strong>{money(monthlyInvestment)}</strong> · Flexible buffer: <strong>{money(Math.max(0, 3500 - monthlyInvestment))}</strong></div>
              </article>
            </section>
          )}

          {screen === "pod" && (
            <section className="screen-stack">
              <ScreenIntro eyebrow="CAMPUS CHAMA · SHARED BY STUDENTS" title="Small stakes. Shared direction." description="A demo of a student-led campus pool: contributions, transparent votes and visible allocation decisions." />
              <div className="stats-grid pod-stats">
                <StatCard label="POD BALANCE" amount={money(pool)} note="Simulated · not on-chain" tone="mint" />
                <StatCard label="ACTIVE MEMBERS" amount="5 students" note="Kenyatta University · Demo" tone="blue" />
                <StatCard label="YOUR CONTRIBUTIONS" amount={money(350)} note="Illustrative micro-stakes" tone="purple" />
                <StatCard label="DEMO STRATEGY VOTE" amount="Preview" note={`${votes} of 5 demo votes`} tone="orange" />
              </div>
              <div className="two-column">
                <article className="panel">
                  <div className="panel-heading"><div><h2>KU Micro-Wealth Pod</h2><p>Student-governed · Kenyatta University</p></div><span className="status-badge">Demo pod</span></div>
                  <div className="pool-total"><span>Current simulated pool</span><strong>{money(pool)}</strong><small>5 members contributing KSh 100–500 monthly</small></div>
                  <div className="member-list">{["Amani M.", "Brian K.", "Faith W.", "Kevin O.", "Njeri M."].map((name, index) => <div className="member-row" key={name}><span className={`member-avatar member-${index}`}>{name.split(" ").map((part) => part[0]).join("")}</span><span>{name}<small>{index === 0 ? "You · Member" : "Member"}</small></span><strong>{money([350, 500, 300, 400, 200][index])}</strong></div>)}</div>
                  <label className="field-label" htmlFor="pod-organizer">ON-CHAIN POD ORGANIZER ADDRESS</label>
                  <input id="pod-organizer" value={podOrganizerAddress} onChange={(event) => setPodOrganizerAddress(event.target.value)} placeholder={walletAddress || "Defaults to connected wallet"} />
                  <small className="form-footnote">Leave blank to use your connected wallet as organizer. The address must identify an initialized pod to vote.</small>
                  <button className="subtle-button full-button secondary-action" disabled={podStatusLoading} onClick={() => void refreshPodStatus()}>{podStatusLoading ? "Reading Devnet…" : "Refresh real on-chain pod state"}</button>
                  <p className="pod-chain-summary" aria-live="polite">{podChainSummary}</p>
                  <label className="field-label" htmlFor="pod-sol-amount">DEVNET SOL CONTRIBUTION (REAL TRANSFER IF ANCHOR IS DEPLOYED)</label>
                  <input id="pod-sol-amount" type="number" min="0.000000001" max="100" step="0.001" value={podContributionSol} onChange={(event) => setPodContributionSol(event.target.value)} />
                  <button className="button-primary full-button" disabled={actionPending} onClick={() => void contribute()}>{actionPending ? "Submitting…" : walletAddress ? `Try ${podContributionSol || "0"} SOL Devnet contribution` : "Preview KSh 100 contribution"} <span>→</span></button>
                  <small className="form-footnote">A deployed-program transaction transfers the displayed SOL from your wallet. Otherwise this adds KSh 100 to local demo state.</small>
                  <div className="pod-proposal-tools">
                    <h3>On-chain allocation proposal</h3>
                    <p>Organizer-only Anchor actions. Voting alone never transfers the proposed amount.</p>
                    <label className="field-label" htmlFor="pod-proposal-recipient">ALLOCATION RECIPIENT (SYSTEM WALLET)</label>
                    <input id="pod-proposal-recipient" value={podProposalRecipient} onChange={(event) => setPodProposalRecipient(event.target.value)} placeholder="Recipient wallet public key" />
                    <label className="field-label" htmlFor="pod-proposal-amount">PROPOSED AMOUNT (SOL)</label>
                    <input id="pod-proposal-amount" type="number" min="0.000000001" max="100" step="0.001" value={podProposalAmountSol} onChange={(event) => setPodProposalAmountSol(event.target.value)} />
                    <button className="button-primary full-button" disabled={actionPending} onClick={() => void proposePodAllocation()}>Create proposal for {voteChoice === "mmf" ? "MMF research" : "emergency buffer"} →</button>
                    <button className="subtle-button full-button secondary-action" disabled={actionPending} onClick={() => void executePodAllocation()}>Execute majority-approved proposal</button>
                  </div>
                </article>
                <article className="panel vote-panel">
                  <div className="panel-heading"><div><h2>Allocation vote</h2><p>Vote on a shared learning strategy · demo totals only</p></div><span className="vote-count">{votes}/5 votes</span></div>
                  <button className={`vote-option ${voteChoice === "mmf" ? "selected" : ""}`} onClick={() => setVoteChoice("mmf")}><span className={voteChoice === "mmf" ? "radio-dot" : "radio-empty"} /><span><strong>Compare low-minimum MMFs</strong><small>Research fees, minimums and withdrawal terms</small></span><b>A</b></button>
                  <button className={`vote-option ${voteChoice === "buffer" ? "selected" : ""}`} onClick={() => setVoteChoice("buffer")}><span className={voteChoice === "buffer" ? "radio-dot" : "radio-empty"} /><span><strong>Build the emergency buffer</strong><small>Keep a portion liquid for member needs</small></span><b>B</b></button>
                  <div className="privacy-note"><span>i</span><p><strong>Demo data is separate from chain data</strong><br />Seeded members and pool figures are local only. With a deployed program, your vote is an Anchor transaction; voting does not execute an allocation.</p></div>
                  <button className="button-primary full-button" onClick={() => void castVote()} disabled={hasVoted || voteUnconfirmed || actionPending}>{hasVoted ? "Vote recorded" : voteUnconfirmed ? "Confirmation pending · inspect transaction" : actionPending ? "Submitting…" : `Vote for ${voteChoice === "mmf" ? "MMF research" : "the emergency buffer"} →`}</button>
                </article>
              </div>
            </section>
          )}

          {screen === "receipts" && (
            <section className="screen-stack">
              <ScreenIntro eyebrow="TRANSPARENCY · AGENT AUDIT LOG" title="Every action leaves a trail." description="See what is a local demo record and what was signed as a real Solana Devnet transaction." />
              <div className="two-column">
                <article className="panel receipt-panel">
                  <div className="panel-heading"><div><h2>Recent activity</h2><p>Allowance, habits and pod actions</p></div><span className="status-badge">{activity.length} records</span></div>
                  <div className="activity-list receipt-list">{activity.map((item, index) => <div className="activity-row" key={`${item.title}-${index}`}><span className={`activity-icon activity-${index % 3}`}>{item.icon}</span><span className="activity-copy"><strong>{item.title}</strong><small>{item.detail}</small></span><span className="activity-amount">{item.amount}</span></div>)}</div>
                </article>
                <article className="panel">
                  <div className="panel-heading"><div><h2>On-chain receipts</h2><p>Attest a proof hash to Devnet</p></div><span className="chain-icon">◈</span></div>
                  <div className="tx-box"><span className="tx-status"><i /> {latestTxStatus === "confirmed" ? "CONFIRMED ON DEVNET" : latestTxStatus === "unconfirmed" ? "SUBMITTED · CONFIRMATION UNKNOWN" : latestTxStatus === "failed" ? "CONFIRMED FAILURE" : "AWAITING TRANSACTION"}</span><p>{txLabel}</p>{latestTx && <a href={explorerUrl(latestTx)} target="_blank" rel="noreferrer">Inspect on Solana Explorer ↗</a>}</div>
                  <div className="receipt-help">A live wallet is required to send a real memo transaction. Without one, this app records a clearly labeled local demo receipt.</div>
                  <button className="button-primary full-button" onClick={() => loadProof("market")}>Fetch proof & prepare receipt <span>→</span></button>
                  <button className="subtle-button full-button secondary-action" onClick={() => setScreen("settings")}>Check network & environment</button>
                </article>
              </div>
            </section>
          )}

          {screen === "settings" && (
            <section className="screen-stack">
              <ScreenIntro eyebrow="SETTINGS · LIVE DEMO CHECKLIST" title="Know what’s live." description="Network, wallet, agent and program configuration. Optional keys never block the seeded demo." />
              <article className="panel status-panel">
                <div className="panel-heading"><div><h2>Environment status</h2><p>Honest boundary between Devnet and the sandbox</p></div><span className="network-pill"><i /> {CLUSTER}</span></div>
                <StatusRow label="Solana cluster" value={CLUSTER} status="ready" />
                <StatusRow label="RPC connection" value={`${rpcStatus} · ${rpcDisplay}`} status={rpcStatus.startsWith("Connected") ? "ready" : "demo"} />
                <StatusRow label="Wallet" value={walletAddress || "Not connected · Demo wallet state active"} status={walletAddress ? "ready" : "demo"} />
                <StatusRow label="Program ID" value={PROGRAM_ID} status={anchorStatus.startsWith("Executable") ? "ready" : "demo"} />
                <StatusRow label="Anchor deployment" value={anchorStatus} status={anchorStatus.startsWith("Executable") ? "ready" : "demo"} />
                <StatusRow label="Guardian vault owner" value={process.env.NEXT_PUBLIC_KIPAWAGUARD_GUARDIAN_ADDRESS || "Connected wallet (self-managed vault)"} status={process.env.NEXT_PUBLIC_KIPAWAGUARD_GUARDIAN_ADDRESS ? "ready" : "demo"} />
                <StatusRow label="Latest action execution" value={`${actionStatus.mode} · ${actionStatus.detail}`} status={actionStatus.mode === "Local Demo State" ? "demo" : actionStatus.mode === "Devnet Submission Unconfirmed" || actionStatus.mode === "Devnet Transaction Failed" || actionStatus.mode === "Action Not Executed" ? "error" : "ready"} />
                <StatusRow label="Firecrawl" value={proof?.status === "live" ? "Live Firecrawl response received" : "Cached fallback available · key optional"} status={proof?.status === "live" ? "ready" : "demo"} />
                <StatusRow label="Latest transaction" value={latestTx ? `${latestTxStatus} · ${latestTx}` : "No Devnet transaction yet"} status={latestTxStatus === "confirmed" ? "ready" : "demo"} />
                <div className="settings-actions"><button className="button-primary" onClick={connectWallet}>Connect wallet</button><button className="subtle-button" onClick={() => loadProof("costs")}>Test Firecrawl / fallback</button><button className="subtle-button" onClick={previewKenyanRail}>Preview M-PESA / MMF rail</button></div>
                {railPreview && <div className="rail-preview">{railPreview}</div>}
              </article>
              <div className="notice info-notice"><span>Anchor guard: vault requests, KSh gig accounting, check-ins, SOL pod contributions and eligible votes use the program only when an executable Devnet deployment is verified. Otherwise they use Local Demo State. Memo receipts are a separate Devnet transaction. Off-ramp rails remain simulated.</span></div>
            </section>
          )}
        </div>
        <footer className="app-footer">SHARP COMRADE · Kenyan student wealth, built with care <span>Illustrative Baseline (KSh 12,000/mo)</span></footer>
      </main>

      {proofOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setProofOpen(false); }}>
          <section className="proof-modal" role="dialog" aria-modal="true" aria-labelledby="proof-title">
            <div className="modal-header"><div className="modal-icon">✦</div><button className="modal-close" aria-label="Close proof" onClick={() => setProofOpen(false)}>×</button></div>
            <div className="eyebrow">FIRECRAWL MARKET & COST PROOF</div>
            <h2 id="proof-title">Research, with receipts.</h2>
            <p className="modal-description">Fetch a source snapshot and review it before recording a compact, hashed attestation.</p>
            <div className="proof-tabs">
              {(["market", "costs"] as const).map((topic) => <button className={proofTopic === topic ? "selected" : ""} key={topic} onClick={() => loadProof(topic)}>{topic === "market" ? "Investment options" : "Campus costs"}</button>)}
            </div>
            {proofLoading ? <div className="proof-loading"><span className="spinner" /> Gathering source snapshot…</div> : proof && (
              <div className="proof-result">
                <div className={`source-badge ${proof.status}`}>{proof.status === "live" ? "● LIVE FIRECRAWL" : "◷ CACHED / FALLBACK SNAPSHOT"}</div>
                <h3>{proof.label}</h3>
                <a className="source-link" href={proof.source} target="_blank" rel="noreferrer">{proof.source} ↗</a>
                <p>{proof.insight}</p>
                <small>Fetched {new Date(proof.fetchedAt).toLocaleString()}</small>
              </div>
            )}
            <div className="modal-footer"><span>{walletAddress ? "Wallet connected · Devnet signature will be requested" : "No wallet · receipt will be demo-only"}</span><button className="button-primary" disabled={proofLoading || !proof} onClick={() => void recordReceipt("Research attestation prepared")}>{walletAddress ? "Write Devnet receipt" : "Save demo receipt"} <span>→</span></button></div>
          </section>
        </div>
      )}
    </div>
  );
}

function ScreenIntro({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="screen-intro"><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>;
}

function StatCard({ label, amount, note, tone }: { label: string; amount: string; note: string; tone: string }) {
  return <article className="stat-card"><div className="stat-head"><span>{label}</span><span className={`stat-icon ${tone}-icon`}>◎</span></div><strong>{amount}</strong><div className="stat-foot"><span className={`dot ${tone}-dot`} /> {note}</div></article>;
}

function DemoBanner({ onClick }: { onClick: () => void }) {
  return <button className="demo-banner" onClick={onClick}><span className="demo-banner-icon">✦</span><span><strong>Made for real life, built for long-term wealth.</strong><small>Devnet demo · KSh figures are illustrative · Off-chain rails are not real transfers</small></span><span className="banner-arrow">→</span></button>;
}

function StatusRow({ label, value, status }: { label: string; value: string; status: "ready" | "demo" | "error" }) {
  return <div className="status-row"><span><i className={status} />{label}</span><strong title={value}>{value}</strong></div>;
}
