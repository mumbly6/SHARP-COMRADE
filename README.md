# SHARP COMRADE

**Programmable Student–Guardian Treasury, Campus Chama Wealth Pool & Firecrawl Market-Proof Engine on Solana**

SHARP COMRADE is a Solana application built for Kenyan university students and their parents or guardians. It combines **40% parent/guardian allowance guardrails and Firecrawl-verified cost/market context** with **60% native Kenyan wealth-building mechanics**—including side-hustle/gig income splits, daily and monthly habit tracking, a **Kenyatta University (KU) crowdsourced micro-wealth/chama pod**, multi-year compounding projections, and comparisons across low-cash Kenyan investment avenues.

**Live app:** https://sharp-comrade.vercel.app  
**GitHub repository:** https://github.com/mumbly6/SHARP-COMRADE  
**Demo capture guide:** [DEMO_VIDEO/README.md](DEMO_VIDEO/README.md)

## Table of Contents

- [Problem & Solution](#problem--solution)
- [40 / 60 Product Architecture](#40--60-product-architecture)
- [Baseline Financial Model (KSh 12,000/Month)](#baseline-financial-model-ksh-12000month)
- [How AI (Firecrawl) & Solana Work Together](#how-ai-firecrawl--solana-work-together)
- [System Architecture & Repository Layout](#system-architecture--repository-layout)
- [Hackathon Submission Code Links](#hackathon-submission-code-links)
- [Tech Stack](#tech-stack)
- [On-Chain vs. Off-Chain / Sandbox Boundaries](#on-chain-vs-off-chain--sandbox-boundaries)
- [Local Setup & Environment Variables](#local-setup--environment-variables)
- [Validation & Deployment](#validation--deployment)
- [Hackathon Tracks Alignment](#hackathon-tracks-alignment)

## Problem & Solution

Campus students in Kenya—and the parents or guardians who support them—face two connected challenges:

1. **Unstructured allowance and blind reallocation requests:** A lump sum can run out early across food, fare, health, or study materials. Rigid blocks can also embarrass students or leave parents approving requests without real-world cost context.
2. **Low-cash wealth building beyond payday:** Students earning small amounts from side hustles or gigs want to build habits and invest small sums rather than waiting for large balances or guessing blindly. Parents need supportive mentorship—not invasive monitoring of every private gig.

SHARP COMRADE pairs **on-chain Solana vault rules and verifiable receipts** with a **Firecrawl-powered research and cost-verification workflow**:

- Guardians set category budgets and review Firecrawl-backed cost or market context before top-ups or reallocations.
- Students split gig income, track habits, pool funds in a KU campus pod, compare low-cash Kenyan options, and see 1, 3, 5, and 10-year projections.
- Solana Devnet provides transparent wallet/RPC status, wallet-signed Memo receipts, and deployment-aware Anchor program helpers.

## 40 / 60 Product Architecture

### 40% — Parent & Guardian Guardrails + Firecrawl Cost Proof

- **Category budgets and buffers:** Food & campus meals, transport/fare, data/printing/study supplies, and health/emergency reserves.
- **Non-blocking guardrails:** Clear policy checks and structured reallocation/top-up requests without silent blocking.
- **Firecrawl-backed justification:** Live web/cost context with timeout protection, caching, live/fallback labels, and deterministic source snapshots.
- **Mentor-not-surveillance mode:** Guardian views show allowance usage and opt-in milestones—not private gig activity.

### 60% — Kenyan Student Wealth Habits, Chama Pod & Compounding

- **Daily and monthly action loop:** Session-tracked check-ins, monthly consistency, habit progress, and editable 1/3/5/10-year projections.
- **Gig/side-hustle split:** Separate side-hustle income from guardian upkeep and allocate configurable percentages to personal wealth, campus pooling, or available spend.
- **KU Micro-Wealth / Chama Pod:** Five modeled members, KSh 100 contribution actions, transparent pool totals, and allocation voting.
- **Low-cash investment context:** MMFs, NSE shares through Ziidi Trader, SACCO/chama pools, CBK T-bill/T-bond benchmarks, and experimental Solana yield/RWA concepts.

## Baseline Financial Model (KSh 12,000/Month)

The dashboard uses this as an illustrative planning baseline:

| Component | Amount (KSh/month) | Role |
| :--- | ---: | :--- |
| Parent/Guardian upkeep | KSh 8,000 | Core allowance and guardrail baseline |
| Student gig/side-hustle income | KSh 4,000 | Student wealth engine |
| Total monthly inflow | **KSh 12,000** | Combined baseline |
| Food & campus meals | KSh 4,200 | Core category |
| Transport/fare | KSh 2,000 | Core category |
| Data, printing & study supplies | KSh 1,300 | Core category |
| Health/emergency | KSh 1,000 | Core category |
| Total core expenses | **KSh 8,500** | Tracked category allocations |
| Surplus before habit/chama/investment allocations | **KSh 3,500** | Kept separate from core expenses |

## How AI (Firecrawl) & Solana Work Together

1. **Firecrawl intelligence:** Fixed server-side topic URLs are scraped through Firecrawl. Missing keys, upstream failures, and timeouts return clearly labeled cached/fallback snapshots.
2. **Policy and guardrail layer:** The UI checks top-up/reallocation reasons, category caps, and attached cost proof before allowing guardian review.
3. **Solana on-chain layer:** Injected wallet signing, Devnet RPC reads, Memo receipts, and deployment-aware KiPaWaguard instruction helpers share one status model.
4. **Transparent execution status:** The app distinguishes **Deployed Anchor Program (Devnet)**, **Devnet Memo Receipt**, and **Local Session State**; it never invents a confirmed signature.

## System Architecture & Repository Layout

```text
apps/web/
  src/app/                 Next.js App Router dashboard and API routes
  src/components/          Guardrail, habits, pod, receipt and settings UI
  src/lib/agent/           Budget policy and Firecrawl proof topics
  src/lib/solana/          Wallet/Memo helpers, RPC, IDL and Kenyan rail preview
programs/kipawaguard/       Anchor vault, split, habit, pod and attestation program
DEMO_VIDEO/                 2:15 voiceover script, shot list and capture blueprint
README.md
```

## Hackathon Submission Code Links

### Overall Solana application

- [Live SHARP COMRADE app](https://sharp-comrade.vercel.app)
- [Main dashboard and all interactive flows](https://github.com/mumbly6/SHARP-COMRADE/blob/main/apps/web/src/components/SharpDashboard.tsx)
- [Solana wallet, Memo and deployment-aware client](https://github.com/mumbly6/SHARP-COMRADE/blob/main/apps/web/src/lib/solana/client.ts)
- [Devnet RPC proxy](https://github.com/mumbly6/SHARP-COMRADE/blob/main/apps/web/src/app/api/solana/rpc/route.ts)
- [KiPaWaguard Anchor program](https://github.com/mumbly6/SHARP-COMRADE/blob/main/programs/kipawaguard/src/lib.rs)

### Firecrawl integration

- [Firecrawl proof endpoint](https://github.com/mumbly6/SHARP-COMRADE/blob/main/apps/web/src/app/api/proof/route.ts)
- [Firecrawl source topics and fallback copy](https://github.com/mumbly6/SHARP-COMRADE/blob/main/apps/web/src/lib/agent/proofs.ts)
- [Dashboard proof modal and receipt flow](https://github.com/mumbly6/SHARP-COMRADE/blob/main/apps/web/src/components/SharpDashboard.tsx)

### Agentic application on Solana

- [Agent/audit dashboard](https://github.com/mumbly6/SHARP-COMRADE/blob/main/apps/web/src/components/SharpDashboard.tsx)
- [Budget policy engine](https://github.com/mumbly6/SHARP-COMRADE/blob/main/apps/web/src/lib/agent/policy.ts)
- [Guardrail and gig-split program instructions](https://github.com/mumbly6/SHARP-COMRADE/blob/main/programs/kipawaguard/src/lib.rs)
- [Anchor IDL](https://github.com/mumbly6/SHARP-COMRADE/blob/main/apps/web/src/lib/solana/idl.json)

## Tech Stack

- Next.js App Router
- React and TypeScript
- Solana Web3.js and injected wallet providers
- Anchor/Rust program with category, gig, habit, pod, vote and attestation rules
- Firecrawl server API
- Vercel production deployment

## On-Chain vs. Off-Chain / Sandbox Boundaries

### Real Solana Devnet behavior

The app can submit a wallet-signed Memo transaction and, when a deployed program ID and compatible account setup are configured, expose deployment-aware Anchor instruction status. A wallet is required for signing; transaction signatures are shown only after a transaction is sent and confirmed.

### Local/session state

Category totals, gig previews, check-ins, pod contributions and votes can work in local session state when no compatible wallet/program setup is available.

### Sandbox / Simulated Off-Chain Rails

M-PESA, Ziidi Trader, MMF, SACCO, external trading and transfer rails are **not real transfers**. The app provides transparent planning previews and research context only. Live rates, eligibility, fees and trading rules must be confirmed with regulated providers.

## Local Setup & Environment Variables

Requirements: Node.js 20.9 or newer and npm.

```bash
cp .env.example apps/web/.env.local
cd apps/web
npm install
npm run dev
```

Open http://localhost:3000.

Key environment variables:

```text
NEXT_PUBLIC_SOLANA_CLUSTER=devnet
NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com
NEXT_PUBLIC_KIPAWAGUARD_PROGRAM_ID=<deployed Devnet program ID>
FIRECRAWL_API_KEY=<optional>
HELIUS_RPC_URL=<optional server-only RPC URL>
```

## Validation & Deployment

```bash
cd apps/web
npm run lint
npm run typecheck
npm run build

cd ../..
cargo test -p kipawaguard
```

Vercel is deployed with `apps/web` as the root directory and `main` as the production branch. The public app is https://sharp-comrade.vercel.app.

## Hackathon Tracks Alignment

- **Solana Overall / Solana App:** Real wallet-aware Devnet Memo flow, deployment-aware Anchor helpers, Devnet RPC proxy, and verifiable execution status.
- **Firecrawl / Agentic intelligence:** Server-side fixed-topic Firecrawl research with live/fallback caching and policy-attached cost context.
- **Agentic application on Solana:** Firecrawl + budget policy + Solana action and receipt workflows in one auditable student/guardian interface.
- **Kenyan market relevance:** MMFs, Ziidi Trader/NSE, SACCO/chama, CBK benchmarks, M-PESA trading-window notes, and KSh-based student planning.
