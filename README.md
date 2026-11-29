# SHARP COMRADE

SHARP COMRADE is an interactive Kenyan student-and-guardian treasury demo. It puts parent/guardian guardrails around essential spending while giving students practical daily saving, gig-split and campus-chama tools.

## What is implemented

- **40% guardian guardrails:** illustrative KSh 8,000 upkeep, four category caps, usage context, privacy note and non-blocking top-up/reallocation request review.
- **60% student wealth tools:** KSh 4,000 gig income split, editable personal/pod percentages, daily habit check-in, monthly scorecard and interactive 1/3/5/10-year compounding assumptions.
- **KU campus chama:** seeded members and KSh pool figures are clearly local demo data. With a compatible deployed program, users can inspect actual pod state, contribute SOL, vote on an active proposal, and as organizer create or execute a majority-approved proposal.
- **Research agent:** server-side Firecrawl scrapes fixed CMA/KNBS source pages when `FIRECRAWL_API_KEY` is configured. Only topic-relevant extracted text is labeled live; missing, irrelevant, timed-out, or rate-limited results use a deterministic tagged fallback.
- **Solana Devnet:** optional injected wallet connection. When the Anchor program is executable, proof hashes are written as Anchor attestation PDAs; without a deployment, connected users can choose the separate Memo-program receipt. Confirmed signatures link to the configured cluster's explorer; local receipts never receive fake transaction signatures.
- **Anchor client:** the checked-in IDL subset covers vault initialization/funding, student KSh requests and gig/habit accounting, guardian cap approval, lamport-denominated category spending, pod contributions/votes/proposals/execution, and proof attestations. Dashboard actions use Anchor only after the configured program ID is executable on a Devnet RPC endpoint; otherwise they clearly remain in local demo state.
- **Kenyan rails preview:** deterministic KSh/USD conversion at the illustrative KSh 129/USD rate, clearly labeled as a simulated off-chain rail.

The KSh 12,000 monthly baseline is illustrative, not a quoted average or financial advice. It consists of KSh 8,000 guardian upkeep and KSh 4,000 gig income. Core monthly needs total KSh 8,500 (food 4,200; fare 2,000; study/data 1,300; health/emergency 1,000), leaving KSh 3,500 surplus before habits or investment. The default KSh 2,000 habit allocation is kept separate from expense accounting. The demo FX display assumption is USD 1 ≈ KSh 129.

## Architecture

```text
apps/web/
  src/app/                 Next.js App Router dashboard and proof API
  src/components/          Interactive student/guardian/chama screens
  src/lib/agent/           Budget policy, proof topics and Firecrawl data
  src/lib/solana/          Anchor IDL/client, Devnet Memo receipt and Kenya rails preview
programs/kipawaguard/      Anchor vault, split, habit, pod and proof instructions
  tests/rules.rs           Rust rule tests for category indexes and gig splits
```

The proof API accepts only two fixed topic identifiers and selects source URLs on the server. It never accepts an arbitrary URL or exposes the Firecrawl key to the browser. When a private Helius URL is configured, Solana RPC is proxied through a same-origin API route with a restricted method allowlist, a 256 KiB request-body cap, and per-process request/send limits. The client checks the RPC genesis hash before writes so a mislabeled non-Devnet endpoint cannot be treated as Devnet.

The Anchor source is not deployed by default. `Anchor.toml` and the IDL contain the build placeholder `GHNw3P57QsmuE3q3CocdDs51XcPXCHWdmdXkzibyrpmC`; it is not a live Devnet program address. The web default program ID (`11111111111111111111111111111111`) is also a placeholder. Set `NEXT_PUBLIC_KIPAWAGUARD_PROGRAM_ID` to an executable Devnet deployment whose instruction/account interface matches the checked-in IDL. The client verifies the configured account is executable on the actual Devnet endpoint before submitting; the environment ID may be changed without editing the IDL address, but the deployed binary must use this interface.

The web app remains usable without an Anchor deployment or wallet. Student requests, gig accounting, and check-ins require an initialized allowance vault for the connected student and configured guardian (the default guardian is the connected wallet). The guardian console can initialize the vault, fund it, approve a pending request, and submit an explicitly labeled SOL category spend. Requests and gig totals are recorded in whole KSh accounting units; guardian spending caps and transfers use exact SOL/lamports. No KSh-to-lamports exchange rate is assumed. The campus pod screen separately labels seeded KSh values as demo data; the connected wallet can select the on-chain pod organizer address, and votes require an active proposal plus recorded membership. A proposal/execution action requires the connected wallet to be that pod's organizer. When available, proof hashes use Anchor attestation PDAs; otherwise an optional separate Memo transaction can be submitted. Transactions submitted but not confirmed are labeled as uncertain and linked for inspection instead of being called successful. The checked-in IDL subset is `apps/web/src/lib/solana/kipawaguard.idl.json`; update its instruction schema when the Rust interface changes.

## Run locally

Requirements: Node.js 20.9 or newer and npm.

```bash
cp .env.example apps/web/.env.local
cd apps/web
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The seeded demo works without API keys, wallet extensions, or Devnet SOL.

Available checks:

```bash
cd apps/web
npm run lint
npm run typecheck
npm run build

cd ../..
cargo test -p kipawaguard
```

`anchor build` requires the Anchor CLI. To use real app actions, deploy a source-compatible program to Devnet, set `NEXT_PUBLIC_KIPAWAGUARD_PROGRAM_ID`, keep `NEXT_PUBLIC_SOLANA_CLUSTER=devnet`, configure a Devnet RPC endpoint, connect a compatible wallet, and approve each wallet transaction. The guardian console's student account defaults to the connected wallet; enter another student's public key for a guardian-managed vault. A guardian identity can be selected with `NEXT_PUBLIC_KIPAWAGUARD_GUARDIAN_ADDRESS`. Initialize the vault with SOL-denominated category caps, fund it with an explicit SOL amount, then use the KSh request workflow or SOL spending controls as appropriate. The connected wallet needs Devnet SOL for fees and transfers. Without a deployment, wallet, or confirmation, the app reports local or uncertain state accurately.

## Environment

See [`.env.example`](.env.example). Copy it to `apps/web/.env.local` and replace placeholders locally only. `FIRECRAWL_API_KEY` is optional: missing keys, upstream failures, irrelevant content, and timeouts return a tagged fallback. When `HELIUS_RPC_URL` is set, Solana RPC requests use a same-origin server proxy so the credential-bearing URL is not sent to the browser; otherwise the app uses `NEXT_PUBLIC_SOLANA_RPC_URL`. `NEXT_PUBLIC_KIPAWAGUARD_PROGRAM_ID` defaults to the system program only as a placeholder, not a deployed KiPaWaguard ID.

## Demo walkthrough

1. **Overview:** inspect the KSh 12,000 baseline and separate KSh 8,500 needs from KSh 3,500 surplus.
2. **Guardian vault:** review the fixed illustrative KSh categories, request reallocation with a browser-side Firecrawl snapshot, and inspect Devnet vault initialization/funding/approval/spend controls. On-chain cap/funding/spend fields are in SOL, not KSh.
3. **Research with agent:** choose investment or campus-cost context. The source and live/fallback label are visible.
4. **Habits & growth:** tune gig income/splits, check in, and edit monthly contribution and return assumptions.
5. **Campus chama:** preview the KSh 100 local contribution, or connect a wallet and choose an organizer to inspect a real pod, contribute SOL, vote, propose, or execute a majority-approved allocation.
6. **Receipts & agent:** save a local demo receipt; with a wallet, write an Anchor proof attestation when deployed or use the separate Memo receipt fallback.
7. **Settings & status:** inspect cluster/RPC, wallet, configured program ID, Anchor executable status, action execution mode, Firecrawl mode and latest transaction. The M-PESA/MMF preview is simulated and never moves fiat or tokens.

## Explicit demo boundaries

This repository ships a hackathon demo and Anchor source, not a production treasury. The program includes native SOL vault funding/spend caps, guardian-reviewed category cap changes, gig split accounting, daily habit streaks, member contributions, per-proposal votes, majority-gated pod allocations, and proof-hash attestations. These actions run on-chain only when a compatible program is deployed and executable at the configured Devnet ID; otherwise state is visibly local demo state. Memo receipts are a separate real Devnet transaction used when Anchor is unavailable. No investment yield, MMF/NSE trade, fiat transfer, guardian matching, token mint, or automatic sweep is performed. Verify current rates and product terms with regulated providers before making financial decisions.
