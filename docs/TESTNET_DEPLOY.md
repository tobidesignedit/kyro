# Kyro Robinhood Chain Testnet (`46630`) Deploy Checklist

> **Status:** **Deployed on Robinhood Chain Testnet (`46630`)** — **unaudited testnet contracts, test funds only (no real money).** Never paste private keys or seed phrases into chat, Git, or Vercel env vars.

## Deployed Testnet Status (Chain `46630`)

- **Public Deployer Address (testnet only — no secrets):** `0x13b75f4119daaa4c86d319244053373c8b1cb399` (checksum: `0x13B75f4119Daaa4c86d319244053373C8B1cB399`)
- **Deployment Completed:** `2026-12-28`, blocks `169,942,147–169,943,852` (`36 / 36` transactions `ok`, nonces `0..35`)
- **Final Tx (nonce `35`, mint `250,000` test USDC to Treasury):** [`0xbec51ba1694a717d62984508a79b8ea1e2a56047b598e9b31ad9657b09e77ebbe`](https://explorer.testnet.chain.robinhood.com/tx/0xbec51ba1694a717d62984508a79b8ea1e2a56047b598e9b31ad9657b09e77ebbe) (block `169,943,852`)
- **Post-Deploy RPC Snapshot (`https://rpc.testnet.chain.robinhood.com/rpc`, chain `46630`, block `169,944,206`):**
  - **Remaining Balance:** `0.00967834` testnet ETH (`9678337640000000 wei`; total deploy gas spent: `~0.00032166 ETH`)
  - **Nonce:** `36`
  - **Post-Setup Balances & Roles Verified:** Deployer `1,000,000` test USDC, `500,000` test USDT, `20,000,000` test `$KYRO` (self-delegated); Treasury `250,000` test USDC, `80,000,000` test `$KYRO`; `PoolFactory.resolutionModule()` = `0xfe3C109d09ED3D6Fc04bD168eacFB0c9c4C8f69e`; `PoolFactory.poolCount()` = `0`.
- **Canonical Address Registry:** [`packages/contracts/deployments/46630.json`](../packages/contracts/deployments/46630.json)
- **Blockscout Verification:** **`22 / 23` verified** on Blockscout (all `16 / 16` canonical addresses + `6 / 7` UUPS implementation contracts; `ResolutionModule` implementation [`0x8fD7E3d5f59852150fBCAE2F58B1228Ea4be1068`](https://explorer.testnet.chain.robinhood.com/address/0x8fD7E3d5f59852150fBCAE2F58B1228Ea4be1068) returned `Fail - Unable to verify` via both standard and `--flatten`).

### Deployed Contracts (`46630`)

| Key | Address | Notes |
| --- | --- | --- |
| `usdc` | [`0x6D3Ed1E89586838bcf638c40DbEE1365B8E5F271`](https://explorer.testnet.chain.robinhood.com/address/0x6D3Ed1E89586838bcf638c40DbEE1365B8E5F271) | `MockERC20` (6 decimals, testnet only) |
| `usdt` | [`0xFDd8ef1aaE55012D59e090adabc8b28611115413`](https://explorer.testnet.chain.robinhood.com/address/0xFDd8ef1aaE55012D59e090adabc8b28611115413) | `MockERC20` (6 decimals, testnet only) |
| `swapRouter` | [`0x6FfE489A6f8D9BDB89419fabbB7f9F9d89792811`](https://explorer.testnet.chain.robinhood.com/address/0x6FfE489A6f8D9BDB89419fabbB7f9F9d89792811) | `MockSwapRouter` (testnet only) |
| `timelock` | [`0x25790BBC6fb6FD77Ab61b2BFfFD6c44B251c267B`](https://explorer.testnet.chain.robinhood.com/address/0x25790BBC6fb6FD77Ab61b2BFfFD6c44B251c267B) | `KyroTimelock` (48h delay) |
| `kyroToken` | [`0xB52F4cB8DaF740A078746902A9d2b52A7aCbB806`](https://explorer.testnet.chain.robinhood.com/address/0xB52F4cB8DaF740A078746902A9d2b52A7aCbB806) | `KyroToken` |
| `governor` | [`0x1cA687b3a1A79d01b5D7477Cd6076bcd3cbA3f5a`](https://explorer.testnet.chain.robinhood.com/address/0x1cA687b3a1A79d01b5D7477Cd6076bcd3cbA3f5a) | `KyroGovernor` |
| `treasury` | [`0x3BeD95078599a09D07ead9549E94Dfe55fD46fE6`](https://explorer.testnet.chain.robinhood.com/address/0x3BeD95078599a09D07ead9549E94Dfe55fD46fE6) | UUPS proxy (impl [`0xbDbc75c59c22c2345f067747bAA4aDe3414651C9`](https://explorer.testnet.chain.robinhood.com/address/0xbDbc75c59c22c2345f067747bAA4aDe3414651C9)) |
| `tierBadge` | [`0xD07183A1B258Fce797C998cf73194c5BE1eC4a4E`](https://explorer.testnet.chain.robinhood.com/address/0xD07183A1B258Fce797C998cf73194c5BE1eC4a4E) | `TierBadge` (immutable soulbound) |
| `tierRegistry` | [`0x8B93fD5175AB8D872C7Fb352f627c8a33D513d56`](https://explorer.testnet.chain.robinhood.com/address/0x8B93fD5175AB8D872C7Fb352f627c8a33D513d56) | UUPS proxy (impl [`0x86752344fE9d9111d69c963f2f9d1Fa0990a3782`](https://explorer.testnet.chain.robinhood.com/address/0x86752344fE9d9111d69c963f2f9d1Fa0990a3782)) |
| `convictionLock` | [`0x62fDD14755D01eDEe142CEEb833A715967b5bd24`](https://explorer.testnet.chain.robinhood.com/address/0x62fDD14755D01eDEe142CEEb833A715967b5bd24) | UUPS proxy (impl [`0xf00EaAf5e105ef5442DD7e5BbFC13BB1897F2A35`](https://explorer.testnet.chain.robinhood.com/address/0xf00EaAf5e105ef5442DD7e5BbFC13BB1897F2A35)) |
| `rewardsManager` | [`0x1E73A0C8F126dEAa6283eC99d03AB08188625961`](https://explorer.testnet.chain.robinhood.com/address/0x1E73A0C8F126dEAa6283eC99d03AB08188625961) | UUPS proxy (impl [`0x4e904CBcF81df1AD72f4fe82E91228021Bed6BCC`](https://explorer.testnet.chain.robinhood.com/address/0x4e904CBcF81df1AD72f4fe82E91228021Bed6BCC)) |
| `earningsPoolImpl` | [`0xD80B2cB4e03EFe9d23514F6D68fAF5f661aD1f5A`](https://explorer.testnet.chain.robinhood.com/address/0xD80B2cB4e03EFe9d23514F6D68fAF5f661aD1f5A) | `EarningsPool` clone impl |
| `tokenPoolImpl` | [`0xF1d30dC8B272AAF68d4F501d78C32e94740d3C12`](https://explorer.testnet.chain.robinhood.com/address/0xF1d30dC8B272AAF68d4F501d78C32e94740d3C12) | `TokenPool` clone impl |
| `poolFactory` | [`0xC84a3e95ff2624E083F9C5D7c026741B04f3c388`](https://explorer.testnet.chain.robinhood.com/address/0xC84a3e95ff2624E083F9C5D7c026741B04f3c388) | UUPS proxy (impl [`0x4EF8Bc9C309f89b177d55126A7b05C4b150E12Dd`](https://explorer.testnet.chain.robinhood.com/address/0x4EF8Bc9C309f89b177d55126A7b05C4b150E12Dd)) |
| `resolutionModule` | [`0xfe3C109d09ED3D6Fc04bD168eacFB0c9c4C8f69e`](https://explorer.testnet.chain.robinhood.com/address/0xfe3C109d09ED3D6Fc04bD168eacFB0c9c4C8f69e) | UUPS proxy (impl [`0x8fD7E3d5f59852150fBCAE2F58B1228Ea4be1068`](https://explorer.testnet.chain.robinhood.com/address/0x8fD7E3d5f59852150fBCAE2F58B1228Ea4be1068)) |
| `entryRouter` | [`0xa402083F705a09F1EB641E776d8B9BdC2478e014`](https://explorer.testnet.chain.robinhood.com/address/0xa402083F705a09F1EB641E776d8B9BdC2478e014) | UUPS proxy (impl [`0xccb790e9F5283a1d19c418c60efF13615713Da3F`](https://explorer.testnet.chain.robinhood.com/address/0xccb790e9F5283a1d19c418c60efF13615713Da3F)) |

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
