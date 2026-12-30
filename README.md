# kyro — Earnings Prediction Market on Robinhood Chain

**kyro** is an on-chain parimutuel earnings prediction market built for **Robinhood Chain** (Arbitrum Orbit L2). Users bet **Beat** or **Miss** on tokenized stock earnings using **USDC**, **USDT**, or **ETH** (auto-swapped to USDC via `EntryRouter`). Winners share the losing pool minus a capped protocol fee (default **2.5%**, hard cap **3.0%**), so the protocol never pays winners from team funds.

The **`$KYRO`** token (`ERC20Votes` + `ERC20Permit`, fixed `100,000,000` supply) is strictly optional and unlocks bonus-back rewards, conviction multipliers, token-only boosted pools, market creation bonds, and governance.

---

## Architecture Overview

```text
/home/antigravity/kyro (pnpm monorepo)
├── DESIGN.md                       # Google DESIGN.md spec (obsidian dark-fintech palette)
├── packages/
│   ├── contracts/                  # Solidity 0.8.24 + Foundry + OpenZeppelin v5
│   │   ├── src/                    # 12 core contracts + KyroTimelock + libraries + mocks
│   │   ├── test/                   # KyroProtocol.t.sol (15 tests) + KyroInvariants.t.sol (64 runs)
│   │   └── script/                 # DeployKyro.s.sol, SeedLocalPools.s.sol, ExportAbis.mjs
│   └── shared/                     # @kyro/shared (chains, tier constants, bigint math, ABIs)
└── apps/
    └── web/                        # Next.js 15 App Router + Tailwind v4 + viem/wagmi + Drizzle
        ├── public/brand/           # kyro-mark.svg, kyro-mark.png, kyro-wordmark.png
        ├── public/badges/          # 8 flat SVG tier badges (Scout/Runner/Operator/Apex + locked)
        └── src/
            ├── app/                # 12 app screens + 8 REST API routes
            ├── components/         # Brand, Layout (AppShell), UI primitives, Pools, SVG charts
            └── lib/                # Web3/embedded-wallet auth, 3-mode Drizzle store, 13-event indexer
```

---

## Smart Contracts (Robinhood Chain / Solidity 0.8.24)

| Contract | Pattern | Responsibility |
| --- | --- | --- |
| `KyroToken` | Immutable (`ERC20Votes` + `ERC20Permit`) | Fixed `100,000,000 $KYRO` supply, timestamp clock (`mode=timestamp`) |
| `KyroTimelock` | `TimelockController` | `48 hour` minimum execution delay for governance & upgrades |
| `KyroGovernor` | Immutable | Token-weighted governance (`5 day` vote, `4%` quorum, `10k` proposal threshold) |
| `Treasury` | UUPS Proxy | Holds protocol fees, dispute slashes, `$KYRO` reserves, and seed funds |
| `TierBadge` | Immutable Soulbound ERC-721 | Non-transferable on-chain badge token with flat `BadgeSVG.sol` + ERC-4906 metadata |
| `TierRegistry` | UUPS Proxy | Tracks lifetime wagered, monotonic earned tiers, team grants & expiry |
| `ConvictionLock` | UUPS Proxy | Locks `$KYRO` for `>= 7d` for a linear multiplier up to `+15%` at `10,000 $KYRO` |
| `RewardsManager` | UUPS Proxy | Calculates tier bonus (`5/7/10/12%`) — claim instant or `2x` locked for 4 weeks |
| `PoolFactory` | UUPS Proxy | Deploys EIP-1167 pool clones, holds creation bonds (`5k` / `2.5k` Apex), `PAUSER_ROLE` |
| `EarningsPool` | EIP-1167 Clone | Single-asset USDC parimutuel pool (`5` min bet, `50`/side lock check, `20%` creator fee) |
| `TokenPool` | EIP-1167 Clone | `$KYRO`-denominated pool with optional Treasury prize boost (refunded if cancelled) |
| `ResolutionModule` | UUPS Proxy | `24h` dispute window, permissionless `250 USDC` bonded disputes, 7-day stale cancel |
| `EntryRouter` | UUPS Proxy | Routes USDC, USDT/ETH auto-swaps (`ISwapRouter`), `$KYRO`, and 1-click `claimAll` |

### Key Safety Invariants
- **Hard Fee Cap**: `protocolFeeBps <= 300` (3.0%) enforced in `PoolFactory`, `EarningsPool`, and `TokenPool`.
- **Unpausable Exits**: `PAUSER_ROLE` stops new bets only — `claimPayout`, `claimRefund`, `claimBonusInstant`, `lockBonusFourWeeks`, `claimLockedBonus`, and `ConvictionLock.unlock` are **never** paused.
- **Strict Solvency**: Tier fee discounts (`0% / 10% / 20% / 30%`) are applied per winner directly on their share of the losing pool (`Math.mulDiv`). One-sided or underfunded (`< 50 USDC`/side) pools auto-cancel with `0` fee.
- **Soulbound Badges**: `TierBadge._update` reverts on any transfer where `from != address(0) && to != address(0)`.
- **Mainnet Timelock Handoff**: On chain `4663`, `DeployKyro.s.sol` grants `DEFAULT_ADMIN_ROLE` to `KyroTimelock` and renounces `deployer` from all 8 contracts plus `KyroTimelock`.

---

## Tier Ladder

| Tier | Lifetime Wagered | `$KYRO` Bonus Back | Fee Discount | Max Bet / Pool | Early Access |
| --- | --- | --- | --- | --- | --- |
| **Tier 1 · Scout** | `$0` | `5%` (`10%` 4w lock) | `0%` | `$500` | — |
| **Tier 2 · Runner** | `$1,000` | `7%` (`14%` 4w lock) | `10%` | `$2,500` | — |
| **Tier 3 · Operator** | `$10,000` | `10%` (`20%` 4w lock) | `20%` | `$10,000` | `1 hour` |
| **Tier 4 · Apex** | `$50,000` | `12%` (`24%` 4w lock) | `30%` | `$50,000` | `24 hours` + half creation bond |

Effective tier is `max(earnedTier, activeGrantedTier)`. Earned tiers never drop (refunds subtract lifetime volume without downgrading). Granted tiers display a **`Team`** pill mark.

---

## Web App Screens (12 Routes)

- `/` & `/signin` — Sign in with Connect Wallet (EIP-6963), Google, or Email (lightweight embedded wallet), plus 3-step explainer
- `/dashboard` — Balance, active bets, 30-day wins, `$KYRO` balance, tier progress card, next pools to close
- `/pools` — Filterable open markets (`All`, `This week`, `Token-only`, `Tech`, `Early access`) + `BetSlipDialog`
- `/pools/[address]` — Depth chart, inline bet slip, 24h dispute window + `250 USDC` bonded challenge, finalize, 7d cancel
- `/closed` — Summary stats, one-click `Claim All`, responsive results & refunds table
- `/wallet` — Balances (`bonus-back %` beside `$KYRO`), Swap/Faucet/Deposit/Withdraw modals, Conviction & 4w bonus locks
- `/rewards` — Claimable `$KYRO` bonus (`Claim Now` vs `Lock 4 Weeks 2x`), full tier ladder, 4 optional token uses
- `/create` — Earnings calendar picker, Standard vs Token-only pool, Apex 50% bond discount
- `/governance` — Vote delegation, proposals with 5d vote + 48h timelock status, Operator/Apex ticker suggestions
- `/profile` — `128px` badge, on-chain soulbound SVG inspector, tier history timeline, Leaderboard tab
- `/tiers` — Full comparison matrix + interactive Fee Savings & Bonus calculator
- `/admin` — Role-gated Team Console (Pool Seeding, Resolver/Disputes, Tier Granter, Pauser circuit breaker)

---

## Quickstart (Local Anvil)

```bash
# 1. Install workspace & Foundry contract dependencies
pnpm install
forge install --root packages/contracts OpenZeppelin/openzeppelin-contracts@v5.1.0 OpenZeppelin/openzeppelin-contracts-upgradeable@v5.1.0 foundry-rs/forge-std --no-git

# 2. Run smart contract & shared math test suites
pnpm contracts:test
pnpm --filter @kyro/shared test

# 3. Start local Anvil (Chain ID 31337) in terminal 1
anvil --chain-id 31337 --port 8545 --host 127.0.0.1

# 4. Deploy all 12 contracts, seed 10 pools, and export ABIs in terminal 2
pnpm contracts:deploy:local
cast rpc evm_increaseTime 10 --rpc-url http://127.0.0.1:8545 && cast rpc evm_mine --rpc-url http://127.0.0.1:8545
pnpm contracts:seed:local
pnpm contracts:export-abis

# 5. Configure apps/web/.env.local and run Next.js
cp <(printf "NEXT_PUBLIC_CHAIN_ID=31337\nNEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545\nNEXT_PUBLIC_ENABLE_DEMO_SWITCHER=true\n") apps/web/.env.local
pnpm web:dev
```

---

## Deploying to Robinhood Chain

| Network | Chain ID | RPC URL | Blockscout Explorer |
| --- | --- | --- | --- |
| **Testnet** | `46630` (`0xb626`) | `https://rpc.testnet.chain.robinhood.com/rpc` | `https://explorer.testnet.chain.robinhood.com` |
| **Mainnet** | `4663` (`0x1237`) | `https://rpc.mainnet.chain.robinhood.com` | `https://robinhoodchain.blockscout.com` |

```bash
# Deploy to Robinhood Chain Testnet (46630)
cd packages/contracts
PRIVATE_KEY=0x... forge script script/DeployKyro.s.sol:DeployKyro \
  --rpc-url https://rpc.testnet.chain.robinhood.com/rpc \
  --broadcast --verify

# Export updated addresses & ABIs to @kyro/shared
node script/ExportAbis.mjs
```

For **Mainnet (`4663`)**, also pass `USDC_ADDRESS`, `USDT_ADDRESS`, and `SWAP_ROUTER_ADDRESS`.

---

## Environment Variables (`apps/web`)

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_CHAIN_ID` | `31337` (Anvil), `46630` (Testnet), or `4663` (Mainnet) |
| `NEXT_PUBLIC_RPC_URL` | RPC endpoint for event indexing and client reads |
| `NEXT_PUBLIC_ENABLE_DEMO_SWITCHER` | Set `true` to enable local/preview demo account switching |
| `DATABASE_URL` | Optional Postgres/Neon URL. Local dev defaults to SQLite (`data/kyro.db`); stateless Vercel previews fall back gracefully to the seeded in-memory store. |
| `FINNHUB_API_KEY` / `FMP_API_KEY` | Optional live stock earnings calendar API keys (falls back to curated tokenized-stock feed). |
| `KYRO_AI_API_KEY` | Optional server-only key for EPS-data-only AI thesis generation in pool Research panels. |
| `KYRO_AI_BASE_URL` / `KYRO_AI_MODEL` | Optional OpenAI-compatible endpoint and model for the Research thesis. |
