# Kyro Go-Live Runbook

> **Status:** Pre-deployment. Smart contracts are **unaudited** and have **not** yet been deployed to Robinhood Chain Testnet (`46630`) or Mainnet (`4663`). Demo/simulated fallbacks are disabled in production.

## 1. Pre-Launch Gates (Required Before Real Funds)
- [ ] **External smart-contract audit** completed on `packages/contracts/src/*.sol` (UUPS proxies, parimutuel math, `ResolutionModule`, `EntryRouter`, `RewardsManager`, `ConvictionLock`, `KyroGovernor`).
- [ ] **Legal & regulatory sign-off**: jurisdiction/prediction-market analysis, geo-blocking rules, KYC/AML requirements, Terms of Service, Privacy Policy, Risk Disclosure, Eligibility rules, and `$KYRO` token characterization.
- [ ] **Multisig wallets provisioned** (e.g., Safe) for:
  - `OPS_MULTISIG_ADDRESS` (default fallback for operational roles)
  - `TREASURY_MULTISIG_ADDRESS` (receives remaining 20M `$KYRO` on mainnet deploy)
  - `RESOLVER_ADDRESS` (proposes/resolves earnings outcomes)
  - `PAUSER_ADDRESS` (emergency bet pause only — never blocks claims/refunds/unlocks)
  - `TIER_GRANTER_ADDRESS` (grants/ends temporary partner tier badges)
- [ ] **Real mainnet dependencies verified** (for chain `4663`):
  - `USDC_ADDRESS` (6-decimal settlement token)
  - `USDT_ADDRESS` (6-decimal input token for `EntryRouter`)
  - `SWAP_ROUTER_ADDRESS` (real DEX router implementing expected `EntryRouter` swap interface)

## 2. Smart Contract Deployment (Robinhood Chain)

### Testnet (`46630`)
See the full copy-paste checklist, verified official faucet details (`0.01 ETH` / 24h), simulated gas (`41,453,713` gas / `~0.00083 ETH`), and rollback steps in **[`docs/TESTNET_DEPLOY.md`](./TESTNET_DEPLOY.md)**.

### Mainnet (`4663`)
RPC: `https://rpc.mainnet.chain.robinhood.com` (verified reachable)

Required env vars (script reverts if missing on `4663`):
- `USDC_ADDRESS`, `USDT_ADDRESS`, `SWAP_ROUTER_ADDRESS`
- `OPS_MULTISIG_ADDRESS`
- `TIMELOCK_DELAY` (`>= 172800`, 48h minimum enforced)
- Optional dedicated addresses: `TREASURY_MULTISIG_ADDRESS`, `RESOLVER_ADDRESS`, `PAUSER_ADDRESS`, `TIER_GRANTER_ADDRESS`

On chain `4663`, the script automatically:
1. Grants `SEEDER_ROLE`, `TIER_GRANTER_ROLE`, `RESOLVER_ROLE`, and `PAUSER_ROLE` to the configured multisig/role addresses.
2. Revokes all operational roles (`FACTORY_ROLE`, `SEEDER_ROLE`, `TIER_GRANTER_ROLE`, `RESOLVER_ROLE`, `PAUSER_ROLE`) from the deployer EOA.
3. Transfers remaining `20,000,000 $KYRO` from the deployer to `TREASURY_MULTISIG_ADDRESS`.
4. Grants `DEFAULT_ADMIN_ROLE` on every core contract to `KyroTimelock` and renounces deployer `DEFAULT_ADMIN_ROLE`.

> **Post-deploy audit:** Verify on the block explorer that the deployer EOA holds `0` `$KYRO` and `false` for `DEFAULT_ADMIN_ROLE` and every operational role across all contracts.

## 3. Web App Production Env Vars (Vercel)
Set the deployed addresses from `deployments/<chainId>.json` in Vercel Project Settings (`kyro`):
- `NEXT_PUBLIC_CHAIN_ID` (`46630` for testnet, `4663` for mainnet)
- `NEXT_PUBLIC_RPC_URL`
- `NEXT_PUBLIC_SITE_URL` (e.g., `https://yourdomain.com`)
- `NEXT_PUBLIC_ENABLE_DEMO_SWITCHER=false`
- `NEXT_PUBLIC_ENABLE_LOCAL_EMBEDDED_AUTH=false`
- `KYRO_ENABLE_SEED_DATA=false`
- `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (optional — Reown Cloud project ID; enables WalletConnect QR/mobile wallets alongside the default injected MetaMask/Rabby button)
- `NEXT_PUBLIC_USDC_ADDRESS`, `NEXT_PUBLIC_USDT_ADDRESS`, `NEXT_PUBLIC_SWAP_ROUTER_ADDRESS`, `NEXT_PUBLIC_KYRO_TOKEN_ADDRESS`, `NEXT_PUBLIC_TIMELOCK_ADDRESS`, `NEXT_PUBLIC_GOVERNOR_ADDRESS`, `NEXT_PUBLIC_TREASURY_ADDRESS`, `NEXT_PUBLIC_TIER_BADGE_ADDRESS`, `NEXT_PUBLIC_TIER_REGISTRY_ADDRESS`, `NEXT_PUBLIC_CONVICTION_LOCK_ADDRESS`, `NEXT_PUBLIC_REWARDS_MANAGER_ADDRESS`, `NEXT_PUBLIC_EARNINGS_POOL_IMPL_ADDRESS`, `NEXT_PUBLIC_TOKEN_POOL_IMPL_ADDRESS`, `NEXT_PUBLIC_POOL_FACTORY_ADDRESS`, `NEXT_PUBLIC_RESOLUTION_MODULE_ADDRESS`, `NEXT_PUBLIC_ENTRY_ROUTER_ADDRESS`
- `DATABASE_URL` (managed Postgres — e.g., Neon / Supabase / Vercel Postgres. Remote hosts automatically use `ssl: "require"`, `prepare: false`, and pool timeouts; DDL is in `apps/web/drizzle/0000_init.sql` and auto-applied on startup via `CREATE TABLE IF NOT EXISTS`. `/api/health` exposes `databaseStatus`: `"connected" | "unconfigured" | "fallback-memory"`.)
- `FINNHUB_API_KEY` or `FMP_API_KEY` (earnings calendar feed; returns `{ items: [], source: "unconfigured" }` when absent, and `"TBD"` for null live EPS estimates instead of fake numbers)
- `CRON_SECRET` (random 32+ byte secret used by keeper/cron to call `POST /api/sync`)

## 4. Settlement, Dispute & Keeper Operations
1. **Pool creation** — Community (with `$KYRO` bond) or Team (`PoolFactory.createEarningsPool` / `createTokenPool`). Pools lock automatically 30 min before `reportTime`.
2. **Oracle proposal** — After earnings release, an address holding `RESOLVER_ROLE` calls `ResolutionModule.proposeOutcome(pool, isBeat, evidenceUri)` with an SEC EDGAR / Company IR link.
3. **24h dispute window** — Any user can post the USDC dispute bond via `challengeOutcome(pool, reason)`. Disputed pools require `RESOLVER_ROLE` to execute `resolveDispute(pool, finalIsBeat, upholdChallenger)`.
4. **Finalization** — After the 24h window with no dispute, anyone (or a keeper) can call `ResolutionModule.finalizeOutcome(pool)`.
5. **Claims / refunds** — Winners claim pro-rata payouts on `/closed` or `/pools/[address]`; cancelled/underfunded pools allow full 0%-fee refunds.
6. **Indexer sync** — Schedule an external cron (GitHub Actions, QStash, or Vercel Pro Cron) every 1–5 min:
   ```bash
   curl -fsS -X POST "https://<domain>/api/sync" \
     -H "Authorization: Bearer $CRON_SECRET"
   ```
   (Vercel Hobby plan does not allow sub-daily `crons` in `vercel.json`.)

## 5. Custom Domain DNS & Health Checks
After adding a custom domain in Vercel Project Settings → Domains:
- Apex domain (`yourdomain.com`): `A` record → `76.76.21.21` (confirm exact value shown in Vercel UI)
- `www.yourdomain.com`: `CNAME` record → `cname.vercel-dns.com`
- Update `NEXT_PUBLIC_SITE_URL` to `https://yourdomain.com` and redeploy so canonical URLs, `sitemap.xml`, `robots.txt`, and OG metadata match.

Monitor live status with:
```bash
curl -sS "https://<domain>/api/health" | jq
```
Expected live response after contract deployment:
- `status`: `"live"`
- `rpcReachable`: `true`
- `contractsDeployed`: `true`
- `seedDataEnabled`: `false`
- `faucetEnabled`: `false`
- `databaseConfigured`: `true`
