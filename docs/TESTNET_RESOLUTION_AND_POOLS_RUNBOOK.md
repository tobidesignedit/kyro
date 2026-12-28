# Testnet Pools Batch & NVDA Resolution / Claim Runbook (Chain `46630`)

> **Status:** Testnet contracts **live** on Robinhood Chain Testnet (`46630`). Contracts are **unaudited** and use **test tokens only** (zero real money). Do **not** resolve the real NVDA pool before its scheduled earnings release (`2027-01-02 21:00 UTC`).

---

## 1. Prepared Testnet Pool Batch (1-Click Presets in `/admin`)

All 8 presets below are wired into **https://kyro-one-bice.vercel.app/admin** → **Pool Operations → Create Team Pool (No Bond)** as 1-click fill buttons. Nothing is deployed on-chain until **you** review and sign in MetaMask / Rabby as `0x13B75f4119Daaa4c86d319244053373C8B1cB399` (`ADMIN_ROLE` bypasses the `5,000 KYRO` bond).

> **Important — No Fake EPS Numbers:** Every preset sets `consensusEps` to `"TBD — confirm from EPS feed"`. Confirm the exact upcoming report date and consensus EPS estimate from `FINNHUB_API_KEY` / `FMP_API_KEY` (or SEC filings / Company IR) **before** clicking **Deploy Team Pool**.

| Ticker | Company | Sector | Pool Type | Consensus EPS | Suggested Seed Liquidity |
| --- | --- | --- | --- | --- | --- |
| `AAPL` | Apple Inc. | Consumer Tech | Standard (`USDC`) | `TBD — confirm from EPS feed` | `50 USDC` BEAT / `50 USDC` MISS |
| `MSFT` | Microsoft Corporation | Cloud & AI | Standard (`USDC`) | `TBD — confirm from EPS feed` | `50 USDC` BEAT / `50 USDC` MISS |
| `META` | Meta Platforms, Inc. | Social & AI | Standard (`USDC`) | `TBD — confirm from EPS feed` | `50 USDC` BEAT / `50 USDC` MISS |
| `AMZN` | Amazon.com, Inc. | E-Commerce | Standard (`USDC`) | `TBD — confirm from EPS feed` | `50 USDC` BEAT / `50 USDC` MISS |
| `TSLA` | Tesla, Inc. | Automotive & AI | Token (`$KYRO`) | `TBD — confirm from EPS feed` | Optional boost: `2,500 $KYRO` |
| `AMD` | Advanced Micro Devices, Inc. | Semiconductors | Token (`$KYRO`) | `TBD — confirm from EPS feed` | Optional boost: `2,500 $KYRO` |
| `HOOD` | Robinhood Markets, Inc. | Fintech | Standard (`USDC`) | `TBD — confirm from EPS feed` | `50 USDC` BEAT / `50 USDC` MISS |
| `COIN` | Coinbase Global, Inc. | Crypto | Token (`$KYRO`) | `TBD — confirm from EPS feed` | Optional boost: `2,500 $KYRO` |

### Seed Liquidity Guidance (Treasury Balances)
- **Treasury (`0x3BeD95078599a09D07ead9549E94Dfe55fD46fE6`) holds:** `250,000` test `USDC` + `80,000,000` test `$KYRO`.
- **Standard `USDC` pools** require **`>= 50 USDC` on BOTH Beat and Miss** (`EarningsPool.MIN_SIDE_TOTAL = 50e6`) before `lockPool()` is called, or `lockPool()` automatically cancels the pool with 0%-fee refunds.
  - Seed via `/admin` → **Seed Liquidity & Prize Boosts** (`Treasury.seedEarningsPool`).
  - Seeding `50 USDC` Beat / `50 USDC` Miss per pool costs `100 USDC` from Treasury (covers up to **2,500 pools** from the `250,000` test USDC reserve).
- **Token `$KYRO` pools** accept optional Treasury prize pool boosts via `Treasury.fundTokenPoolBoost` (e.g., `2,500 $KYRO`).

### Steps to Launch a Preset Pool
1. Connect `0x13B75f4119Daaa4c86d319244053373C8B1cB399` on **https://kyro-one-bice.vercel.app/admin** (chain `46630`).
2. Click a preset pill (e.g., **`AAPL · USDC`**).
3. Replace `"TBD — confirm from EPS feed"` with the verified consensus estimate and confirm the UTC report date/time (`lockTime = reportTime - 30 min`).
4. Click **Deploy Team Pool** and sign in Rabby/MetaMask.
5. Select the new pool under **Seed Liquidity & Prize Boosts** and seed `50` BEAT / `50` MISS (for USDC pools) or optional boost (for `$KYRO` pools). The UI triggers `/api/sync` automatically.

---

## 2. Live NVDA Pool Resolution & Claim Runbook

- **Pool Address:** `0xb91d1e94076baf287985eed675e037adce54f8a5`
- **Explorer:** https://explorer.testnet.chain.robinhood.com/address/0xb91d1e94076baf287985eed675e037adce54f8a5
- **Lock Time:** `2027-01-02 20:30 UTC` (unix `1798921800`)
- **Report Time:** `2027-01-02 21:00 UTC` (unix `1798923600`)
- **Current Position:** `5 USDC` BEAT / `0 USDC` MISS (1 bettor)

> **CRITICAL PRE-LOCK ACTION:** Right now, NVDA has **`5 USDC` BEAT** and **`0 USDC` MISS** — **below** `MIN_SIDE_TOTAL = 50 USDC` per side! If it locks with `< 50 USDC` on either side, `lockPool()` will **auto-cancel** it with 0%-fee refunds instead of resolving Beat/Miss.
> To test full settlement on NVDA, **seed `50` BEAT / `50` MISS (or place `>= 45 USDC` BEAT + `>= 50 USDC` MISS)** **before `2027-01-02 20:30 UTC`**.

### Contract Lifecycle & Roles (`EarningsPool` + `ResolutionModule`)

| Step | When | Function / UI | Who Can Call | Details |
| --- | --- | --- | --- | --- |
| 1. Lock | `>= 2027-01-02 20:30 UTC` | `lockPool()` · `/admin` → Resolver → **Lock Pool** | Anyone (permissionless) | Moves `Open → Locked` if both sides `>= 50 USDC`; otherwise `Open → Cancelled` (0%-fee refunds). |
| 2. Propose | After earnings release (`>= 21:00 UTC`) | `ResolutionModule.proposeOutcome(pool, isBeat, evidenceUri)` · `/admin` → **Propose Beat / Miss** | `RESOLVER_ROLE` (`0x13B7…B399` on testnet) | Moves `Locked → Resolving` and starts **24h `DISPUTE_WINDOW`**. Paste SEC 8-K / Company IR link as `evidenceUri`. |
| 3a. Dispute *(optional)* | Within 24h window | `ResolutionModule.disputeOutcome(pool, reason)` · `/pools/[addr]` → **Challenge / Dispute** | Anyone | Requires **`250 USDC`** bond (`approve` + `disputeOutcome`). Pauses auto-finalization. |
| 3b. Arbitrate *(if disputed)* | Anytime after dispute | `ResolutionModule.resolveDispute(pool, finalBeat, upholdChallenger)` · `/admin` → **Resolve Dispute** | `DEFAULT_ADMIN_ROLE` (`0x13B7…B399` on testnet) | Refunds `250 USDC` bond to challenger if upheld, slashes to Treasury otherwise; settles pool & resolves creator bond. |
| 4. Finalize *(if undisputed)* | `>= disputeDeadline` (24h after proposal) | `ResolutionModule.finalizeOutcome(pool)` · `/pools/[addr]` or `/admin` → **Finalize Outcome** | Anyone (permissionless) | Moves `Resolving → Settled` and records final Beat/Miss outcome. |
| 5. Claim Payout | Anytime after `Settled` | `claimPayout()` or `EntryRouter.claimAll([pool])` · **`/closed`** | Winners (never paused) | Transfers stake + pro-rata share of losing pool minus protocol fee. Check `$KYRO` bonuses on `/rewards`. |
| 6. Cancel / Stale Refund | Anytime before settlement (Admin), or `>= reportTime + 7 days` (Anyone) | `cancelPool(pool, reason)` or `cancelStalePool()` · `/admin` or `/pools/[addr]` → **Cancel & Refund** | Admin anytime; **permissionless** at `2027-01-09 21:00 UTC` | Moves pool to `Cancelled`. All bettors claim 100% stake refund (`claimRefund()`) on **`/closed`** with **0% fee**. |

---

## 3. Pre-Jan-2 Short-Lock Rehearsal Checklist

Use the new **1-click `Short-Lock Rehearsal (Locks in 5m)`** preset in `/admin` to rehearse the full resolution + claim cycle **before** the real NVDA report:

1. **Create rehearsal pool #1 (Settlement test):**
   - Go to `/admin` → **Pool Operations** → click **`Short-Lock Rehearsal (Locks in 5m)`**.
   - Click **Deploy Team Pool** and sign in Rabby.
2. **Seed & bet:**
   - Under **Seed Liquidity**, select `REHEARSE · USDC` and execute `50` BEAT / `50` MISS (`Treasury.seedEarningsPool`).
   - Open `/pools`, click `REHEARSE`, and place a `5 USDC` BEAT bet (and optionally a `5 USDC` MISS bet from a second wallet).
3. **Wait 5 minutes & lock:**
   - In `/admin` → **Resolver Console**, click **Lock Pool** once `now >= lockTime`. Confirm state flips to `Locked`.
4. **Propose outcome:**
   - Click **Propose Beat**, paste a test evidence note/URL, and sign. Confirm state flips to `Resolving` with a 24h deadline (`disputeDeadline`).
5. **Test either Dispute OR Undisputed Finalize:**
   - *Dispute path (instant):* Open `/pools/[rehearse]`, click **Challenge / Dispute** (approves & locks `250 USDC` bond). Then in `/admin` → **Resolver Console**, click **Resolve Dispute** (`finalBeat=true`, `upholdChallenger=false` or `true`). Confirm state flips immediately to `Settled`!
   - *Undisputed path:* Wait 24h after proposal, click **Finalize Outcome** on `/pools/[rehearse]` or `/admin`.
6. **Claim payout & check bonus:**
   - Visit **`/closed`**, verify your winning `REHEARSE` payout appears, and click **Claim Payout** (or **Claim All**).
   - Visit **`/rewards`** to verify any eligible `$KYRO` bonus status.
7. **Test auto-cancel refund path (optional):**
   - Create a second `Short-Lock Rehearsal` pool (`REHEARSE2`), do **NOT** seed it (leave `< 50 USDC` per side), place one `5 USDC` bet, wait 5m, click **Lock Pool** → verify it transitions directly to **`Cancelled`**, then claim the 0%-fee `5 USDC` refund on **`/closed`**.
