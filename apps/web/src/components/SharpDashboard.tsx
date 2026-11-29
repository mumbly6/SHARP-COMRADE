"use client";

import { useEffect, useMemo, useState } from "react";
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
  IS_DEPLOYED_PROGRAM_CONFIGURED,
  explorerUrl,
  checkSolanaRpc,
  writeMemoAttestation,
  type InjectedWallet,
} from "@/lib/solana/client";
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
  { title: "Gig habit split", detail: "Nov 25 · Local session", amount: "+ KSh 1,000", icon: "↗" },
];

type Screen = "overview" | "guardian" | "habits" | "pod" | "receipts" | "settings";

const navigation: { id: Screen; label: string; icon: string }[] = [
  { id: "overview", label: "Overview", icon: "⌂" },
  { id: "guardian", label: "Guardian vault", icon: "▣" },
  { id: "habits", label: "Habits & growth", icon: "↗" },
  { id: "pod", label: "Campus chama", icon: "◎" },
  { id: "receipts", label: "Receipts & agent", icon: "▤" },
];

const money = (amount: number) =>
  `KSh ${Math.round(amount).toLocaleString("en-KE")}`;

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
  const [executionStatus, setExecutionStatus] = useState<"Local Session State" | "Deployed Anchor Program (Devnet)" | "Devnet Memo Receipt">("Local Session State");
  const [rpcStatus, setRpcStatus] = useState("Checking Devnet RPC…");
  const [rpcDisplay, setRpcDisplay] = useState(DEVNET_RPC);
  const [railPreview, setRailPreview] = useState("");
  const [notice, setNotice] = useState("");
  const [requestAmount, setRequestAmount] = useState(500);
  const [requestCategory, setRequestCategory] = useState(categories[0].name);
  const [requestProofAttached, setRequestProofAttached] = useState(false);
  const [requestReason, setRequestReason] = useState("Unexpected campus expense this month.");
  const [guardianView, setGuardianView] = useState<"student" | "guardian">("student");
  const [gigAmount, setGigAmount] = useState(4000);
  const [savePercent, setSavePercent] = useState(15);
  const [poolPercent, setPoolPercent] = useState(10);
  const [monthlyInvestment, setMonthlyInvestment] = useState(2000);
  const [annualReturn, setAnnualReturn] = useState(8);
  const [hustleCheckedIn, setHustleCheckedIn] = useState(false);
  const [monthlyCheckins, setMonthlyCheckins] = useState(20);
  const [pool, setPool] = useState(1750);
  const [votes, setVotes] = useState(3);
  const [hasVoted, setHasVoted] = useState(false);
  const [voteChoice, setVoteChoice] = useState<"mmf" | "buffer">("mmf");
  const [activity, setActivity] = useState(initialActivity);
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
      .catch(() => { if (active) setRpcStatus("Offline · Local session state remains available"); });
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

  const recordDailyCheckIn = () => {
    if (hustleCheckedIn) {
      setNotice("Today’s habit check-in is already recorded.");
      return;
    }
    setHustleCheckedIn(true);
    setMonthlyCheckins((value) => Math.min(31, value + 1));
    addActivity("Daily wealth check-in", "Micro-save habit · Local session state", "Checked in");
    setNotice("Your daily habit check-in was recorded in this session.");
  };

  const connectWallet = async () => {
    const provider = window.solana;
    if (!provider) {
      setNotice("No Solana wallet detected. Local session actions remain available; install Phantom to sign Devnet transactions.");
      return;
    }
    try {
      const response = await provider.connect();
      const address = response.publicKey.toString();
      setWallet(provider);
      setWalletAddress(address);
      setNotice("Wallet connected. Transactions require your wallet approval.");
    } catch {
      setNotice("Wallet connection was cancelled.");
    }
  };

  const loadProof = async (topic: ProofTopic) => {
    setProofTopic(topic);
    if (topic !== "costs") setRequestProofAttached(false);
    setProofLoading(true);
    setProofOpen(true);
    setProof(null);
    try {
      const response = await fetch("/api/proof", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic }),
        signal: AbortSignal.timeout(17_000),
      });
      if (!response.ok) throw new Error("Proof request failed");
      setProof((await response.json()) as ProofResult);
      if (topic === "costs") setRequestProofAttached(true);
    } catch {
      setProof({
        topic,
        label: proofTopics[topic].label,
        source: proofTopics[topic].url,
        status: "fallback",
        insight: proofTopics[topic].fallback,
        fetchedAt: new Date().toISOString(),
      });
      if (topic === "costs") setRequestProofAttached(true);
    } finally {
      setProofLoading(false);
    }
  };

  const recordReceipt = async (description: string) => {
    if (!wallet || !proof) {
      const localId = `SESSION-${Date.now().toString(36).toUpperCase()}`;
      setLatestTx("");
      setExecutionStatus("Local Session State");
      setTxLabel(`${localId} · Local session receipt`);
      addActivity(description, "Saved locally · Local session state", "Recorded");
      setNotice("Receipt recorded in this browser session. Connect a wallet and approve a transaction to write on Devnet.");
      return;
    }

    try {
      const hash = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(
          JSON.stringify({ topic: proof.topic, source: proof.source, insight: proof.insight }),
        ),
      );
      const digest = Array.from(new Uint8Array(hash))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
      const signature = await writeMemoAttestation(
        wallet,
        `SHARP-COMRADE ${proof.topic} proof sha256:${digest}`,
      );
      setLatestTx(signature);
      setExecutionStatus("Devnet Memo Receipt");
      setTxLabel(signature);
      addActivity(description, "Solana Devnet · Memo attestation", "Confirmed");
      setNotice("Attestation confirmed on Solana Devnet.");
    } catch {
      setNotice("Transaction was not completed. Check your Devnet SOL balance, RPC connection, and wallet approval.");
    }
  };

  const submitRequest = () => {
    const selected =
      categories.find((category) => category.name === requestCategory) ||
      categories[0];
    const result = evaluateBudgetRequest(
      { name: selected.name, limit: selected.amount, spent: selected.amount * 0.62 },
      requestAmount,
    );
    if (!requestReason.trim()) {
      setNotice("Add a specific reason before submitting this top-up or reallocation.");
      return;
    }
    if (!requestProofAttached && requestAmount >= 1000) {
      setNotice("Firecrawl cost proof is required for this top-up/reallocation before guardian review.");
      return;
    }
    if (!result.allowed || result.requiresReview) {
      setNotice(
        result.requiresReview
          ? `Guardrail blocked: ${result.reason} The request cannot be approved without a guardian reallocation.`
          : result.reason,
      );
      return;
    }
    setNotice(
      `${result.reason} Request ${money(requestAmount)} submitted for guardian review.`,
    );
    if (result.allowed) {
      const proofStatus = requestProofAttached ? "Campus-cost proof attached" : "No proof attached";
      addActivity(
        "Top-up / reallocation request sent",
        `${selected.name} · ${proofStatus}`,
        money(requestAmount),
      );
    }
  };

  const logGig = () => {
    addActivity("Gig income split preview", "Personal vault / chama / available", `+ ${money(split.personal + split.pod)}`);
    setNotice(
      `Split preview: ${money(split.personal)} to personal wealth, ${money(split.pod)} to pod, ${money(split.available)} available. No transfer was made.`,
    );
  };

  const castVote = () => {
    if (hasVoted) {
      setNotice("Your vote is already recorded for this session.");
      return;
    }
    setHasVoted(true);
    setVotes((value) => Math.min(5, value + 1));
    const choice = voteChoice === "mmf" ? "MMF research" : "emergency buffer";
    setNotice("Your pod vote was recorded locally. Pod allocation is not executed on-chain.");
    addActivity("Voted: KU Micro-Wealth Pod", `Strategy: ${choice} · Local session`, "Vote recorded");
  };

  const contribute = () => {
    setPool((value) => value + 100);
    addActivity("Pod contribution", "Kenyatta University · Local session pool", `+ ${money(100)}`);
    setNotice("KSh 100 added to the session pod total. No external funds moved.");
  };

  const previewKenyanRail = () => {
    try {
      const preview = previewRailSettlement(1000);
      setRailPreview(
        `${preview.status}: ${money(preview.amountKsh)} ≈ $${preview.simulatedUsdEquivalent.toFixed(2)} at KSh 129 / USD. Reference ${preview.reference}; no transfer occurred.`,
      );
    } catch (error) {
      setRailPreview(error instanceof Error ? error.message : "Unable to preview rail.");
    }
  };

  const title = navigation.find((item) => item.id === screen)?.label ?? "Overview";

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
                  <div className="eyebrow">SATURDAY, NOVEMBER 28, 2026 <span className="live-tag"><i /> SOLANA DEVNET</span></div>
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
                    <button className="checkin-button" onClick={recordDailyCheckIn}>{hustleCheckedIn ? "✓ Checked in" : "＋ Check in"}</button>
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
            </>
          )}

          {screen === "guardian" && (
            <section className="screen-stack">
              <ScreenIntro eyebrow="40% · PARENT / GUARDIAN GUARDRAILS" title="A safety net, not a cage." description="Clear category budgets and respectful requests keep students supported without invasive monitoring." />
              <div className="two-column">
                <article className="panel">
                  <div className="panel-heading"><div><h2>Monthly category budgets</h2><p>{money(8000)} guardian upkeep · {money(8500)} category allocation · {money(3500)} surplus</p></div><div className="proof-tabs" aria-label="Guardian view"><button className={guardianView === "student" ? "selected" : ""} onClick={() => setGuardianView("student")}>Student</button><button className={guardianView === "guardian" ? "selected" : ""} onClick={() => setGuardianView("guardian")}>Guardian</button></div></div>
                  <div className="category-list large-list">{categories.map((category, index) => <div className="category-row" key={category.name}><span className={`category-icon ${category.color}`}>{category.icon}</span><span className="category-name">{category.name}<small>{index === 0 ? "KSh 2,604 used" : index === 1 ? "KSh 960 used" : index === 2 ? "KSh 403 used" : "KSh 150 used"}</small></span><span className="category-value">{money(category.amount)}<small>monthly cap</small></span></div>)}</div>
                  <div className="privacy-note"><span>◉</span><p><strong>{guardianView === "guardian" ? "Guardian oversight view" : "Student privacy view"}</strong><br />{guardianView === "guardian" ? "Guardians review category usage and approved reallocation requests—not private gig details." : "Students control private activity; guardians see only allowance and opt-in review details."}</p></div>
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
                  <button className="text-button proof-request" onClick={() => loadProof("costs")}>{requestProofAttached ? "Campus-cost proof attached ✓" : "Attach a campus-cost proof →"}</button>
                  <button className="button-primary full-button" onClick={submitRequest}>Send request for review <span>→</span></button>
                  <small className="form-footnote">Valid requests enter guardian review. No funds move until a guardian approves and a compatible on-chain action is submitted.</small>
                </article>
              </div>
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
                  <button className="button-primary full-button" onClick={logGig}>Preview this month&apos;s split <span>→</span></button>
                  <small className="form-footnote">Preview only. No gig income or funds are transferred.</small>
                </article>
                <article className="panel">
                  <div className="panel-heading"><div><h2>Daily wealth habit</h2><p>Start with a small, repeatable action</p></div><span className="streak-badge">✦ 12 day streak</span></div>
                  <div className="habit-setting"><span className="habit-setting-icon">◷</span><span><strong>Micro-save target</strong><small>Auto-save reminder · not an automatic transfer</small></span><strong>{money(100)}<small>/ day</small></strong></div>
                  <div className="habit-progress"><span style={{ width: "71%" }} /></div>
                  <div className="habit-foot"><span>{weeklyCheckins} / 7 check-ins this week</span><button className="text-button" onClick={recordDailyCheckIn}>{hustleCheckedIn ? "Checked in ✓" : "Check in today →"}</button></div>
                  <div className="scorecard">
                    <div><small>MONTHLY CONSISTENCY</small><b>{Math.round((monthlyCheckins / 31) * 100)}%</b></div><div><small>SAVINGS RATE</small><b>{gigAmount > 0 ? ((split.personal / gigAmount) * 100).toFixed(1) : "0"}%</b></div><div><small>EMERGENCY BUFFER</small><b>{(pool / 3000).toFixed(1)} mo</b></div>
                  </div>
                </article>
              </div>
              <article className="panel projection-panel">
                <div className="panel-heading"><div><h2>What could consistency become?</h2><p>Illustrative projection · no yield is guaranteed</p></div><span className="projection-tag">COMPOUNDING SIMULATOR</span></div>
                <div className="projection-controls">
                  <label>Monthly allocation <input type="number" min="0" max="3500" step="100" value={monthlyInvestment} onChange={(event) => setMonthlyInvestment(Math.min(3500, Math.max(0, Number(event.target.value))))} /></label>
                  <label>Illustrative annual return <input type="number" min="0" max="50" step="0.5" value={annualReturn} onChange={(event) => setAnnualReturn(Math.min(50, Math.max(0, Number(event.target.value))))} />%</label>
                  <span className="projection-disclaimer">Editable planning assumption only. Not financial advice.</span>
                </div>
                <div className="projection-grid">{projections.map(({ years, value }) => <div className="projection-item" key={years}><span>{years} {years === 1 ? "YEAR" : "YEARS"}</span><strong>{money(value)}</strong><small>from {money(monthlyInvestment * years * 12)} contributions</small><div className="projection-bar"><span style={{ height: `${Math.min(100, 25 + years * 7)}%` }} /></div></div>)}</div>
                <div className="surplus-note"><span>↗</span> Baseline monthly surplus: <strong>{money(3500)}</strong> · Habit allocation: <strong>{money(monthlyInvestment)}</strong> · Flexible buffer: <strong>{money(Math.max(0, 3500 - monthlyInvestment))}</strong></div>
              </article>
            </section>
          )}

          {screen === "pod" && (
            <section className="screen-stack">
              <ScreenIntro eyebrow="CAMPUS CHAMA · SHARED BY STUDENTS" title="Small stakes. Shared direction." description="A working session for a student-led campus pool: contributions, transparent votes and visible allocation decisions." />
              <div className="stats-grid pod-stats">
                <StatCard label="POD BALANCE" amount={money(pool)} note="Simulated · not on-chain" tone="mint" />
                <StatCard label="ACTIVE MEMBERS" amount="5 students" note="Kenyatta University · Session" tone="blue" />
                <StatCard label="YOUR CONTRIBUTIONS" amount={money(350)} note="Illustrative micro-stakes" tone="purple" />
                <StatCard label="OPEN STRATEGY VOTE" amount="01" note={`${votes} of 5 members voted`} tone="orange" />
              </div>
              <div className="two-column">
                <article className="panel">
                  <div className="panel-heading"><div><h2>KU Micro-Wealth Pod</h2><p>Student-governed · Kenyatta University</p></div><span className="status-badge">Local pod state</span></div>
                  <div className="pool-total"><span>Current simulated pool</span><strong>{money(pool)}</strong><small>5 members contributing KSh 100–500 monthly</small></div>
                  <div className="member-list">{["Amani M.", "Brian K.", "Faith W.", "Kevin O.", "Njeri M."].map((name, index) => <div className="member-row" key={name}><span className={`member-avatar member-${index}`}>{name.split(" ").map((part) => part[0]).join("")}</span><span>{name}<small>{index === 0 ? "You · Member" : "Member"}</small></span><strong>{money([350, 500, 300, 400, 200][index])}</strong></div>)}</div>
                  <button className="button-primary full-button" onClick={contribute}>＋ Record KSh 100 contribution</button>
                  <small className="form-footnote">Simulated contribution; no assets or funds move.</small>
                </article>
                <article className="panel vote-panel">
                  <div className="panel-heading"><div><h2>Allocation vote</h2><p>Vote on a shared learning strategy</p></div><span className="vote-count">{votes}/5 votes</span></div>
                  <button className={`vote-option ${voteChoice === "mmf" ? "selected" : ""}`} onClick={() => setVoteChoice("mmf")}><span className={voteChoice === "mmf" ? "radio-dot" : "radio-empty"} /><span><strong>Compare low-minimum MMFs</strong><small>Research fees, minimums and withdrawal terms</small></span><b>60%</b></button>
                  <button className={`vote-option ${voteChoice === "buffer" ? "selected" : ""}`} onClick={() => setVoteChoice("buffer")}><span className={voteChoice === "buffer" ? "radio-dot" : "radio-empty"} /><span><strong>Build the emergency buffer</strong><small>Keep a portion liquid for member needs</small></span><b>40%</b></button>
                  <div className="vote-bar"><span /></div>
                  <div className="privacy-note"><span>i</span><p><strong>Voting is a preview</strong><br />Member preferences are recorded in this browser session; the allocation has not been executed on-chain.</p></div>
                  <button className="button-primary full-button" onClick={castVote} disabled={hasVoted}>{hasVoted ? "Vote recorded" : `Vote for ${voteChoice === "mmf" ? "MMF research" : "the emergency buffer"} →`}</button>
                </article>
              </div>
            </section>
          )}

          {screen === "receipts" && (
            <section className="screen-stack">
              <ScreenIntro eyebrow="TRANSPARENCY · AGENT AUDIT LOG" title="Every action leaves a trail." description="See which action uses local session state, a Devnet Memo, or a configured Anchor program." />
              <div className="two-column">
                <article className="panel receipt-panel">
                  <div className="panel-heading"><div><h2>Recent activity</h2><p>Allowance, habits and pod actions</p></div><span className="status-badge">{activity.length} records</span></div>
                  <div className="activity-list receipt-list">{activity.map((item, index) => <div className="activity-row" key={`${item.title}-${index}`}><span className={`activity-icon activity-${index % 3}`}>{item.icon}</span><span className="activity-copy"><strong>{item.title}</strong><small>{item.detail}</small></span><span className="activity-amount">{item.amount}</span></div>)}</div>
                </article>
                <article className="panel">
                  <div className="panel-heading"><div><h2>On-chain receipts</h2><p>Attest a proof hash to Devnet</p></div><span className="chain-icon">◈</span></div>
                  <div className="tx-box"><span className="tx-status"><i /> {latestTx ? executionStatus.toUpperCase() : "AWAITING TRANSACTION"}</span><p>{txLabel}</p>{latestTx && executionStatus === "Devnet Memo Receipt" && <a href={explorerUrl(latestTx)} target="_blank" rel="noreferrer">View on Solana Explorer ↗</a>}</div>
                  <div className="receipt-help">A live wallet is required to send a Memo or Anchor instruction. Without one, the app records a clearly labeled local session receipt.</div>
                  <button className="button-primary full-button" onClick={() => loadProof("market")}>Fetch proof & prepare receipt <span>→</span></button>
                  <button className="subtle-button full-button secondary-action" onClick={() => setScreen("settings")}>Check network & environment</button>
                </article>
              </div>
            </section>
          )}

          {screen === "settings" && (
            <section className="screen-stack">
              <ScreenIntro eyebrow="SETTINGS · LIVE STATUS" title="Know what’s live." description="Network, wallet, agent and program configuration. Optional services never block local session actions." />
              <article className="panel status-panel">
                <div className="panel-heading"><div><h2>Environment status</h2><p>Honest boundary between Devnet and the sandbox</p></div><span className="network-pill"><i /> {CLUSTER}</span></div>
                <StatusRow label="Solana cluster" value={CLUSTER} status="ready" />
                <StatusRow label="RPC connection" value={`${rpcStatus} · ${rpcDisplay}`} status={rpcStatus.startsWith("Connected") ? "ready" : "local"} />
                <StatusRow label="Wallet" value={walletAddress || "Not connected · Local session state active"} status={walletAddress ? "ready" : "local"} />
                <StatusRow label="Program ID" value={IS_DEPLOYED_PROGRAM_CONFIGURED ? `${PROGRAM_ID} · Deployed ID configured` : `${PROGRAM_ID} · Placeholder / undeployed`} status={IS_DEPLOYED_PROGRAM_CONFIGURED ? "ready" : "local"} />
                <StatusRow label="Firecrawl" value={proof?.status === "live" ? "Live Firecrawl response received" : "Cached fallback available · key optional"} status={proof?.status === "live" ? "ready" : "local"} />
                <StatusRow label="Latest transaction" value={latestTx || "No Devnet transaction yet"} status={latestTx ? "ready" : "local"} />
                <div className="settings-actions"><button className="button-primary" onClick={connectWallet}>Connect wallet</button><button className="subtle-button" onClick={() => loadProof("costs")}>Test Firecrawl / fallback</button><button className="subtle-button" onClick={previewKenyanRail}>Preview M-PESA / MMF rail</button></div>
                {railPreview && <div className="rail-preview">{railPreview}</div>}
              </article>
              <div className="notice info-notice"><span>Sandbox / Simulated Off-Chain Rails: category budgets, gig splits, check-ins, pod contributions and votes use local or on-chain state as shown. M-PESA, Ziidi/MMF/SACCO settlement is not a real transfer. Only a wallet-signed transaction creates an actual Solana Devnet receipt.</span></div>
            </section>
          )}
        </div>
        <footer className="app-footer">SHARP COMRADE · Kenyan student wealth, built with care <span>Illustrative baseline · KSh 12,000 / month</span></footer>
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
            <div className="modal-footer"><span>{walletAddress ? "Wallet connected · Devnet signature will be requested" : "No wallet · local session receipt will be recorded"}</span><button className="button-primary" disabled={proofLoading || !proof} onClick={() => void recordReceipt("Research attestation prepared")}>{walletAddress ? "Write Devnet receipt" : "Save session receipt"} <span>→</span></button></div>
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

function StatusRow({ label, value, status }: { label: string; value: string; status: "ready" | "local" }) {
  return <div className="status-row"><span><i className={status} />{label}</span><strong title={value}>{value}</strong></div>;
}
