# Kyro Robinhood Chain Testnet (`46630`) Deploy Checklist

> **Status:** Pre-deployment. Contracts are **unaudited**. Never paste private keys or seed phrases into chat, Git, or Vercel env vars. Deploy locally using Foundry's encrypted keystore (`--account`) or a hardware wallet (`--ledger`).

## Funded Testnet Deployer Status (Chain `46630`)

- **Public Deployer Address (testnet only — no secrets):** `0x13b75f4119daaa4c86d319244053373c8b1cb399` (checksum: `0x13B75f4119Daaa4c86d319244053373C8B1cB399`)
- **Verified RPC Snapshot (`https://rpc.testnet.chain.robinhood.com/rpc`, chain `46630`, block `169,926,695`, `2026-12-28`):**
  - **Balance:** `0.010000000000000000` testnet ETH (`10000000000000000 wei`)
  - **Nonce:** `0`
  - **Gas Price:** `0.01 gwei` (`10000000 wei`) · `maxPriorityFeePerGas`: `0`
- **Buffer Verdict:** **`0.01 ETH` is sufficient (~12× buffer)** over Foundry's simulated max-fee deploy cost (`~0.000829 ETH` at `0.020000001 gwei` across `36` transactions / `41,453,713` gas). No additional faucet claim is needed before deploying.

## 1. Verified Official Network & Faucet Details

| Item | Value | Source |
| --- | --- | --- |
| Network Name | `Robinhood Chain Testnet` | [Official Add-Chain Helper](https://faucet.testnet.chain.robinhood.com/add-chain) |
| Chain ID | `46630` (`0xb626`) | Verified via `eth_chainId` RPC call |
| Public RPC URL | `https://rpc.testnet.chain.robinhood.com/rpc` | Also `https://rpc.testnet.chain.robinhood.com` |
| Native Gas Token | `ETH` (testnet, zero real value) | Official docs |
| Block Explorer | `https://explorer.testnet.chain.robinhood.com` | Blockscout |
| Explorer Verify API | `https://explorer.testnet.chain.robinhood.com/api/` | Foundry `--verifier blockscout` |
| **Official Faucet** | **`https://faucet.testnet.chain.robinhood.com/`** | Verified directly from Robinhood Chain Testnet Faucet |
| Faucet Amount | **`0.01` testnet ETH** + 5 each of TSLA, AMZN, PLTR, NFLX, AMD testnet stock tokens | Verified from faucet page |
| Faucet Cooldown | **Once every 24 hours** per request | Verified from faucet page |
| Official Deploy Docs | `https://docs.robinhood.com/chain/deploy-smart-contracts/` | Official docs |

## 2. Simulated Gas & Cost Estimate (Live `46630` Fork Dry-Run)

Simulated with `SKIP_WRITE_DEPLOYMENT=true forge script script/DeployKyro.s.sol:DeployKyro --fork-url https://rpc.testnet.chain.robinhood.com/rpc` (no broadcast, no key):

- **Total gas simulated:** `41,453,713` gas across **`36` transactions** (`23` `CREATE`, `13` `CALL`) deploying mocks + all 12 core contracts + `KyroTimelock` + role wiring
- **At live base fee (`0.01 gwei`):** `~0.000415 ETH`
- **At live max fee (`0.020000001 gwei`):** **`~0.000829 ETH`** (`0.000829074301453713 ETH` reported by Foundry)
- **At `0.1 gwei` buffer (5×):** `~0.004145 ETH`
- **At `1.0 gwei` buffer (50×):** `~0.041454 ETH`

> **One single faucet claim (`0.01 ETH`) covers ~12 full testnet deployments** at current gas (`0.02 gwei`).

## 3. Environment Variables for Testnet (`46630`) Deploy

| Variable | Status | Testnet (`46630`) Value / Behavior |
| --- | --- | --- |
| RPC URL | **Known / set** | `https://rpc.testnet.chain.robinhood.com/rpc` (alias `robinhood_testnet` in `foundry.toml`) |
| Chain ID | **Known / set** | `46630` |
| Deployer Signer | **You supply locally** | Use `--account kyro-testnet` (recommended) or `--ledger`; do NOT put `PRIVATE_KEY` in chat or git |
| `USDC_ADDRESS` | Optional on `46630` | Unset → deploys 6-decimal `MockERC20("USD Coin", "USDC")` and mints `1M` to deployer + `250k` to Treasury |
| `USDT_ADDRESS` | Optional on `46630` | Unset → deploys 6-decimal `MockERC20("Tether USD", "USDT")` and mints `500k` to deployer |
| `SWAP_ROUTER_ADDRESS` | Optional on `46630` | Unset → deploys `MockSwapRouter` |
| `TIMELOCK_DELAY` | Optional on `46630` | Defaults to `172800` (48h). Testnet-only: can set lower (e.g., `60`) for faster governance tests — mainnet enforces `>= 172800` |
| `RESOLVER_ADDRESS` | Optional on `46630` | **Testnet-only default:** deployer holds `RESOLVER_ROLE`. Override with a second address to grant it on `ResolutionModule` |
| `PAUSER_ADDRESS` | Optional on `46630` | **Testnet-only default:** deployer holds `PAUSER_ROLE`. Override with a second address to grant it on `PoolFactory` |
| `TIER_GRANTER_ADDRESS` | Optional on `46630` | **Testnet-only default:** deployer holds `TIER_GRANTER_ROLE`. Override with a second address to grant it on `TierRegistry` |
| `BLOCKSCOUT_API_KEY` | Not required on `46630` | `foundry.toml` sets `key = "empty"` for `robinhood_testnet` |
| `SKIP_WRITE_DEPLOYMENT` | Optional | Set `true` for dry-run simulations so `deployments/46630.json` is not written |

> **Mainnet note:** None of the testnet-only defaults above apply to chain `4663`. Mainnet (`4663`) requires `USDC_ADDRESS`, `USDT_ADDRESS`, `SWAP_ROUTER_ADDRESS`, `OPS_MULTISIG_ADDRESS`, and `TIMELOCK_DELAY >= 172800`.

---

## 4. Copy-Paste Testnet Deploy Checklist

### Step A — Create or import a fresh testnet-only deployer wallet (locally)
```bash
# Option 1: Generate a fresh encrypted keystore (prompts for a password; never prints key to chat)
cast wallet new ~/.foundry/keystores kyro-testnet

# Option 2: Import an existing testnet-only key into an encrypted keystore (interactive prompt)
cast wallet import kyro-testnet --interactive

# Print ONLY the public address to share back / fund:
cast wallet address --account kyro-testnet
```
*(Or connect a hardware wallet and pass `--ledger` instead of `--account kyro-testnet`.)*

### Step B — Confirm balance for funded deployer wallet
1. Official faucet (if you ever need more): **`https://faucet.testnet.chain.robinhood.com/`** (`0.01` testnet ETH + 5 each of TSLA, AMZN, PLTR, NFLX, AMD testnet stock tokens per 24h cooldown).
2. Confirm balance and nonce locally:
   ```bash
   export DEPLOYER_ADDRESS="0x13b75f4119daaa4c86d319244053373c8b1cb399"
   cast balance "$DEPLOYER_ADDRESS" --rpc-url https://rpc.testnet.chain.robinhood.com/rpc --ether
   cast nonce "$DEPLOYER_ADDRESS" --rpc-url https://rpc.testnet.chain.robinhood.com/rpc
   ```

### Option A (Recommended) — Browser-Wallet Signing Console (No CLI Needed)
1. Open **`https://kyro-one-bice.vercel.app/deploy-testnet`** (strictly gated to `0x13B75f4119Daaa4c86d319244053373C8B1cB399` on chain `46630`).
2. Connect MetaMask or Rabby on **Robinhood Chain Testnet (46630)** as `0x13B75f4119Daaa4c86d319244053373C8B1cB399`.
3. Every transaction is backed by the exact 36-tx unsigned manifest at `/deploy/testnet-46630-plan.json` (generated via live-fork Foundry dry-run, starting nonce `0`, `41,453,999` simulated gas, `~0.000829 ETH` at `0.02 gwei`).
4. Click **Simulate & Sign Next** (1 tx at a time) or **Run Guided Sequence (36)** — the page runs live `estimateGas` (+ `eth_call` for calls) before every wallet prompt, verifies each `CREATE` address against the expected deterministic address, and resumes automatically from the live on-chain nonce if paused/refreshed.
5. After step 36/36 confirms and **16 / 16 contracts** show verified bytecode, click **Copy Summary for Chat** and paste it back so `deployments/46630.json` and Vercel env vars can be wired.

### Option B — Local Foundry Keystore CLI

### Step C — Dry-run simulate first (no gas spent)
```bash
cd packages/contracts
SKIP_WRITE_DEPLOYMENT=true forge script script/DeployKyro.s.sol:DeployKyro \
  --fork-url robinhood_testnet \
  --sender "$DEPLOYER_ADDRESS"
```

### Step D — Broadcast & verify on Blockscout
```bash
cd packages/contracts
forge script script/DeployKyro.s.sol:DeployKyro \
  --rpc-url robinhood_testnet \
  --account <my-keystore> \
  --sender "$DEPLOYER_ADDRESS" \
  --broadcast \
  --verify \
  --verifier blockscout \
  --verifier-url https://explorer.testnet.chain.robinhood.com/api/
```
*(Replace `--account <my-keystore>` with `--ledger` if signing with a Ledger hardware wallet.)*

If verification hits a transient rate limit, re-run verification separately:
```bash
forge verify-contract <CONTRACT_ADDRESS> <CONTRACT_NAME> \
  --chain-id 46630 \
  --verifier blockscout \
  --verifier-url https://explorer.testnet.chain.robinhood.com/api/
```

### Step E — Record `deployments/46630.json` & configure Vercel
1. Confirm `packages/contracts/deployments/46630.json` was written (public addresses only — safe to commit):
   ```bash
   cat packages/contracts/deployments/46630.json
   ```
2. Set these environment variables in Vercel Project Settings (`kyro` → Environment Variables) using the exact values from `deployments/46630.json`:
   - `NEXT_PUBLIC_USDC_ADDRESS`
   - `NEXT_PUBLIC_USDT_ADDRESS`
   - `NEXT_PUBLIC_SWAP_ROUTER_ADDRESS`
   - `NEXT_PUBLIC_KYRO_TOKEN_ADDRESS`
   - `NEXT_PUBLIC_TIMELOCK_ADDRESS`
   - `NEXT_PUBLIC_GOVERNOR_ADDRESS`
   - `NEXT_PUBLIC_TREASURY_ADDRESS`
   - `NEXT_PUBLIC_TIER_BADGE_ADDRESS`
   - `NEXT_PUBLIC_TIER_REGISTRY_ADDRESS`
   - `NEXT_PUBLIC_CONVICTION_LOCK_ADDRESS`
   - `NEXT_PUBLIC_REWARDS_MANAGER_ADDRESS`
   - `NEXT_PUBLIC_EARNINGS_POOL_IMPL_ADDRESS`
   - `NEXT_PUBLIC_TOKEN_POOL_IMPL_ADDRESS`
   - `NEXT_PUBLIC_POOL_FACTORY_ADDRESS`
   - `NEXT_PUBLIC_RESOLUTION_MODULE_ADDRESS`
   - `NEXT_PUBLIC_ENTRY_ROUTER_ADDRESS`
   - Optional (testnet Team Console UI visibility): `NEXT_PUBLIC_ADMIN_ADDRESS=<DEPLOYER_ADDRESS>`
3. Redeploy Vercel production (push `deployments/46630.json` to `main` or click Redeploy in Vercel).

### Step F — Smoke test the live testnet deployment
1. Health endpoint flips from `"pre-deployment"` to `"live"`:
   ```bash
   curl -sS https://kyro-one-bice.vercel.app/api/health | jq
   ```
   Verify: `"status": "live"`, `"contractsDeployed": true`, `"chainId": 46630`, `"rpcReachable": true`, `"seedDataEnabled": false`, `"faucetEnabled": false`.
2. **Create pool** on `/create` (or `/admin` as deployer) using testnet `$KYRO` bond (or 0-bond team pool).
3. **Sync indexer:**
   ```bash
   curl -fsS -X POST https://kyro-one-bice.vercel.app/api/sync \
     -H "Authorization: Bearer $CRON_SECRET"
   ```
4. **Place Beat & Miss bets** on `/pools/[address]` using minted testnet USDC (`EntryRouter`).
5. **Resolve & claim:** propose outcome on `/admin` (`RESOLVER_ROLE`), wait dispute window (or resolve a test dispute), finalize, and claim payout on `/closed`.

---

## 5. Rollback & Abort Notes

- **Abort before broadcast:** Stop at Step C (`SKIP_WRITE_DEPLOYMENT=true`). Nothing is written on-chain or to `deployments/46630.json`.
- **Pause new betting immediately (post-deploy):** As `PAUSER_ROLE`, call `PoolFactory.setBettingPaused(true)` (or toggle in `/admin`). Pausing stops **only** new bets — claims, refunds, and token unlocks remain permanently open.
- **Roll back the web UI to pre-deployment:** Remove (or unset) any of the 5 core `NEXT_PUBLIC_*_ADDRESS` env vars (`USDC`, `KYRO_TOKEN`, `POOL_FACTORY`, `RESOLUTION_MODULE`, `ENTRY_ROUTER`) in Vercel and redeploy. `/api/health` immediately returns `"status": "pre-deployment"` and trading buttons disable honestly.
- **Clean testnet redeploy:** Re-run `DeployKyro.s.sol` to deploy a fresh set of addresses, overwrite `packages/contracts/deployments/46630.json`, update Vercel env vars, and reset the indexer cursor/DB tables if `DATABASE_URL` is attached.
