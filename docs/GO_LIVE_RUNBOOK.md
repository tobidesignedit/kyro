# Kyro Go-Live Runbook

> **Status:** Robinhood Chain **Testnet (`46630`) contracts are LIVE** (unaudited, test funds only — no real money). Mainnet (`4663`) remains **pre-deployment**. Demo/simulated fallbacks are disabled in production.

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

### Testnet (`46630`) — Live
See deployed addresses, Blockscout verification status (`22 / 23`), and rollback steps in **[`docs/TESTNET_DEPLOY.md`](./TESTNET_DEPLOY.md)**.
See the prepared pool batch, NVDA resolution/claim checklist, and short-lock rehearsal guide in **[`docs/TESTNET_RESOLUTION_AND_POOLS_RUNBOOK.md`](./TESTNET_RESOLUTION_AND_POOLS_RUNBOOK.md)**.

### Mainnet (`4663`) — Pre-deployment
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

## 3. Secrets & Vercel Environment Configuration

Set all secrets strictly in **Vercel Dashboard → `kyro` → Settings → Environment Variables** (never paste secrets into chat or commit them to Git). Mark server-only keys as **Sensitive** in Vercel.

| Env Var | Scope | Where to Obtain (Free Tier) | Rotation Guidance |
| --- | --- | --- | --- |
| `DATABASE_URL` | Server-only | Neon (`https://console.neon.tech` Free) or Supabase (`https://supabase.com/dashboard` Free) — copy pooled `postgres://...?sslmode=require` URI | Rotate DB role password in provider dashboard → update Vercel → redeploy. Run `pnpm --filter @kyro/web db:migrate` (DDL also auto-applies on startup). |
| `FINNHUB_API_KEY` | Server-only | Finnhub (`https://finnhub.io/register` Free tier) | Regenerate API key in Finnhub dashboard every 90 days or on suspected exposure → update Vercel → redeploy. |
| `FMP_API_KEY` | Server-only *(optional fallback)* | Financial Modeling Prep (`https://site.financialmodelingprep.com/register` Free tier) | Regenerate in FMP dashboard → update Vercel → redeploy. |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | Public (browser) | Reown Cloud (`https://cloud.reown.com` Free tier) — allowlist `kyro-one-bice.vercel.app` (and your custom domain later) | Create new Project ID or update allowed domains in Reown dashboard → update Vercel → redeploy. |
| `CRON_SECRET` | Server-only | Generate locally: `openssl rand -hex 32` | Rotate secret in Vercel (and any external cron caller header) together → redeploy. |

Already configured (non-secret) in Vercel production:
- `NEXT_PUBLIC_CHAIN_ID=46630`, `NEXT_PUBLIC_RPC_URL=https://rpc.testnet.chain.robinhood.com/rpc`, `NEXT_PUBLIC_SITE_URL=https://kyro-one-bice.vercel.app`
- `NEXT_PUBLIC_ENABLE_DEMO_SWITCHER=false`, `NEXT_PUBLIC_ENABLE_LOCAL_EMBEDDED_AUTH=false`, `KYRO_ENABLE_SEED_DATA=false`
- All 16 `NEXT_PUBLIC_*_ADDRESS` vars + `NEXT_PUBLIC_ADMIN_ADDRESS=0x13B75f4119Daaa4c86d319244053373C8B1cB399`

## 4. Settlement, Dispute & Keeper Operations
1. **Pool creation** — Community (with `$KYRO` bond) or Team (`PoolFactory.createEarningsPool` / `createTokenPool`). Standard USDC pools enforce **`MIN_SIDE_TOTAL = 50 USDC` per side** at lock time. Pools lock 30 min before `reportTime`.
2. **Oracle proposal** — After earnings release on a `Locked` pool, an address holding `RESOLVER_ROLE` calls `ResolutionModule.proposeOutcome(pool, isBeat, evidenceUri)` with an SEC EDGAR / Company IR link.
3. **24h dispute window** — Any user can post the **`250 USDC`** dispute bond via `ResolutionModule.disputeOutcome(pool, reason)`. Disputed pools require `DEFAULT_ADMIN_ROLE` to execute `ResolutionModule.resolveDispute(pool, finalBeat, upholdChallenger)`.
4. **Finalization** — After the 24h window with no dispute, anyone (or a keeper) can call `ResolutionModule.finalizeOutcome(pool)`.
5. **Claims / refunds** — Winners claim pro-rata payouts on `/closed` or `/pools/[address]` (`claimPayout()` / `EntryRouter.claimAll()`); cancelled/underfunded/stale (`reportTime + 7 days`) pools allow full 0%-fee refunds (`claimRefund()`).
6. **Indexer sync** — Auto-sync runs on read routes (`ensureIndexerSynced()`, 30s TTL, enumerates `PoolFactory.getAllPools()` so cold starts never lose pools). `apps/web/vercel.json` configures a Hobby-compatible daily Vercel Cron (`0 0 * * *` → `GET /api/sync` with `CRON_SECRET`). For tighter background cadence, add an external cron (GitHub Actions / QStash):
   ```bash
   curl -fsS -X GET "https://<domain>/api/sync" \
     -H "Authorization: Bearer $CRON_SECRET"
   ```

## 5. Custom Domain DNS & Health Checks
After adding a custom domain in Vercel Project Settings → Domains (do **not** buy or attach until ready):
- Apex domain (`yourdomain.com`): `A` record → `76.76.21.21` (confirm exact IP shown in Vercel UI)
- `www.yourdomain.com`: `CNAME` record → `cname.vercel-dns.com`
- Update `NEXT_PUBLIC_SITE_URL` to `https://yourdomain.com`, add the domain to Reown Cloud Allowed Domains, and redeploy so canonical URLs, `sitemap.xml`, `robots.txt`, and OG metadata match.

Monitor live status with:
```bash
curl -sS "https://<domain>/api/health" | jq
```
Expected fields once Postgres, EPS, WalletConnect, and Cron secrets are configured:
- `status`: `"live"`
- `rpcReachable`: `true`
- `contractsDeployed`: `true`
- `databaseConfigured`: `true` · `databaseStatus`: `"connected"` · `storageMode`: `"postgres"`
- `earningsConfigured`: `true` · `earningsSource`: `"finnhub"` (or `"fmp"`)
- `walletConnectConfigured`: `true`
- `cronSecretConfigured`: `true`
- `seedDataEnabled`: `false` · `faucetEnabled`: `false`
