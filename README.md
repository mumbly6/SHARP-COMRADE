# SHARP COMRADE

SHARP COMRADE is an interactive Kenyan student-and-guardian treasury demo. It puts parent/guardian guardrails around essential spending while giving students practical daily saving, gig-split and campus-chama tools.

## What is implemented

- **40% guardian guardrails:** illustrative KSh 8,000 upkeep, four category caps, usage context, privacy note and non-blocking top-up/reallocation request review.
- **60% student wealth tools:** KSh 4,000 gig income split, editable personal/pod percentages, daily habit check-in, monthly scorecard and interactive 1/3/5/10-year compounding assumptions.
- **KU campus chama:** five seeded members, contribution preview and a local allocation vote.
- **Research agent:** server-side Firecrawl scrape for CMA/KNBS source pages when `FIRECRAWL_API_KEY` is configured; otherwise a deterministic, explicitly labeled cached/fallback snapshot.
- **Solana Devnet:** optional injected Phantom wallet connection. With wallet approval, the app hashes a proof and submits a Memo-program transaction to Devnet, then links the confirmed signature to Solana Explorer.
- **Anchor client:** a checked-in IDL subset and client encode vault request, KSh gig accounting, daily check-in, KU pod contribution, and eligible pod vote instructions. Actions submit only after the configured Devnet program account is verified executable; otherwise the same controls clearly fall back to local demo state. Pod contributions show the exact SOL amount before wallet approval.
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

The proof API accepts only two fixed topic identifiers and selects source URLs on the server. It never accepts an arbitrary URL or exposes the Firecrawl key to the browser. When a private Helius URL is configured, Solana RPC is proxied through a same-origin API route with a restricted method allowlist. The proof receipt written by the web UI is a compact SHA-256 summary submitted as a Memo instruction; it is **not** an Anchor program instruction.

The Anchor source is not deployed by default. `Anchor.toml` contains the build placeholder `GHNw3P57QsmuE3q3CocdDs51XcPXCHWdmdXkzibyrpmC`; it is not a live Devnet program address. The web default program ID (`11111111111111111111111111111111`) is also a placeholder. Set `NEXT_PUBLIC_KIPAWAGUARD_PROGRAM_ID` to the actual executable Devnet deployment ID before using real Anchor actions. The client verifies the ID is executable on Devnet and refuses to report success otherwise.

The web app remains usable without an Anchor deployment or wallet. Category requests, gig accounting, and check-ins require an already initialized allowance vault; the connected wallet is treated as the student, and `NEXT_PUBLIC_KIPAWAGUARD_GUARDIAN_ADDRESS` selects the guardian PDA (defaults to the connected wallet for a self-managed vault). The client never initializes a family vault or assumes a KSh-to-lamports exchange rate. These operations record KSh planning values and do not transfer SOL; on-chain spend caps are denominated in lamports and require a deliberate guardian configuration. Pod contribution is a real transfer of the exact user-entered SOL amount only when the verified Anchor program is available. Pod voting requires an active on-chain proposal and recorded pod membership. Proof hashes continue to use a separate Memo transaction; attestation PDA writing is not yet exposed in the web client. The checked-in IDL subset is `apps/web/src/lib/solana/kipawaguard.idl.json`; update it when the Rust instruction interface changes.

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

`anchor build` requires the Anchor CLI; it is not installed in the current development environment. For a real receipt, configure a Devnet RPC endpoint and `NEXT_PUBLIC_SOLANA_CLUSTER=devnet`, install a compatible browser wallet such as Phantom, connect it, and approve the Memo transaction. The connected wallet needs Devnet SOL for transaction fees. Without a wallet, receipts are session-local demo records.

## Environment

See [`.env.example`](.env.example). Copy it to `apps/web/.env.local` and replace placeholders locally only. `FIRECRAWL_API_KEY` is optional: missing keys, upstream failures and timeouts return a tagged fallback. When `HELIUS_RPC_URL` is set, Solana RPC requests use a same-origin server proxy so the credential-bearing URL is not sent to the browser; otherwise the app uses `NEXT_PUBLIC_SOLANA_RPC_URL`. `NEXT_PUBLIC_KIPAWAGUARD_PROGRAM_ID` is displayed as configuration only—the default system-program value is a placeholder, not a deployed KiPaWaguard program ID.

## Demo walkthrough

1. **Overview:** inspect the KSh 12,000 baseline and separate KSh 8,500 needs from KSh 3,500 surplus.
2. **Guardian vault:** submit a non-blocking category request; requests only enter demo activity.
3. **Research with agent:** choose investment or campus-cost context. The source and live/fallback label are visible.
4. **Habits & growth:** tune gig income/splits, check in, and edit monthly contribution and return assumptions.
5. **Campus chama:** preview a KSh 100 contribution and vote on a learning strategy. Neither action transfers funds.
6. **Receipts & agent:** save a local demo receipt or connect a wallet to submit a real proof-hash Memo to Devnet.
7. **Settings & status:** inspect cluster/RPC, wallet, configured program ID, Anchor executable status, action execution mode, Firecrawl mode and latest transaction. The M-PESA/MMF preview is simulated and never moves fiat or tokens.

## Explicit demo boundaries

This repository ships an interactive demo and Anchor source, not a production treasury. The program includes native SOL vault funding/spend caps, guardian-reviewed category cap changes, gig split accounting, daily habit streaks, member contributions, per-proposal votes, majority-gated pod allocations and proof-hash attestations. Dashboard Anchor actions fall back to local demo state unless a compatible program is actually deployed and executable at the configured Devnet ID. The client currently submits vault request, gig accounting, check-in, contribution and eligible vote instructions; it does not yet expose guardian approval, vault spending, pod allocation proposals/execution, or Anchor proof-attestation writes. Memo receipts are a separate real Devnet transaction. No investment yield, MMF/NSE trade, fiat transfer, guardian matching, token mint, or automatic sweep is performed. Verify current rates and product terms with regulated providers before making financial decisions.
