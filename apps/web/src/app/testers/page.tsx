"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Copy,
  ExternalLink,
  RefreshCw,
  Square,
  Wallet,
} from "lucide-react";
import { createPublicClient, formatUnits, http, parseAbi, parseUnits } from "viem";
import { getChainById } from "@kyro/shared";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { APP_CHAIN, APP_CHAIN_ID, APP_RPC_URL } from "@/lib/web3/wagmi-config";

const MOCK_USDC_ADDRESS =
  (process.env.NEXT_PUBLIC_USDC_ADDRESS?.trim() as `0x${string}` | undefined) ||
  "0x6D3Ed1E89586838bcf638c40DbEE1365B8E5F271";

const EXPLORER_URL = "https://explorer.testnet.chain.robinhood.com";
const FAUCET_ETH_URL = "https://faucet.testnet.chain.robinhood.com/";
const TEST_USDC_MINT_AMOUNT = "1000";

const MOCK_USDC_ABI = parseAbi([
  "function faucet(address to, uint256 amount)",
  "function balanceOf(address account) view returns (uint256)",
]);

const TESTER_CHECKLIST = [
  "Sign up & sign in with Email or Google",
  "Connect wallet (MetaMask / Rabby) on wrong network and switch to Chain 46630",
  "Claim test ETH from the Robinhood Chain Testnet faucet",
  "Mint 1,000 test USDC using the button below",
  "Browse open markets on /pools and inspect filters",
  "Open the NVDA pool and place small Beat and Miss bets",
  "Create a new pool (or short-lock rehearsal pool) if enabled",
  "Test lock, resolve, claim, and refund paths",
  "Check portfolio & history on /dashboard and /profile",
  "Verify Auto / Light / Dark theme on mobile and desktop",
  "Test error states: rejected transaction & insufficient balance",
] as const;

const BUG_REPORT_TEMPLATE = `Kyro Testnet Bug Report
-----------------------
- Device / OS: 
- Browser / Wallet: 
- Page URL: 
- Wallet Address (public 0x... only): 
- Transaction Hash (if any): 
- Time (UTC): 

Steps to reproduce:
1. 
2. 
3. 

Expected result:

Actual result:

Screenshot / Video attached: Yes / No`;

const CHECKLIST_STORAGE_KEY = "kyro-tester-checklist-v1";

export default function TestersPage() {
  const {
    address,
    isConnected,
    isWrongNetwork,
    openAuthModal,
    switchToAppChain,
    getWalletClient,
    notify,
  } = useKyroAuth();

  const [usdcBalance, setUsdcBalance] = useState<string | null>(null);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [minting, setMinting] = useState(false);
  const [mintTxHash, setMintTxHash] = useState<string | null>(null);
  const [mintError, setMintError] = useState<string | null>(null);
  const [copiedTemplate, setCopiedTemplate] = useState(false);
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (raw) {
        setCheckedItems(JSON.parse(raw) as Record<number, boolean>);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleCheck = (index: number) => {
    setCheckedItems((prev) => {
      const next = { ...prev, [index]: !prev[index] };
      try {
        window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const fetchUsdcBalance = useCallback(async () => {
    if (!address || !APP_RPC_URL) {
      setUsdcBalance(null);
      return;
    }
    setLoadingBalance(true);
    try {
      const chain = getChainById(APP_CHAIN_ID);
      const client = createPublicClient({
        chain,
        transport: http(APP_RPC_URL),
      });
      const raw = await client.readContract({
        address: MOCK_USDC_ADDRESS,
        abi: MOCK_USDC_ABI,
        functionName: "balanceOf",
        args: [address],
      });
      setUsdcBalance(Number(formatUnits(raw, 6)).toLocaleString(undefined, {
        maximumFractionDigits: 2,
      }));
    } catch {
      setUsdcBalance(null);
    } finally {
      setLoadingBalance(false);
    }
  }, [address]);

  useEffect(() => {
    void fetchUsdcBalance();
  }, [fetchUsdcBalance]);

  const handleMintTestUsdc = async () => {
    setMintError(null);
    setMintTxHash(null);

    if (!isConnected || !address) {
      openAuthModal();
      return;
    }
    if (isWrongNetwork) {
      await switchToAppChain();
      return;
    }

    setMinting(true);
    try {
      const walletClient = await getWalletClient();
      if (!walletClient) {
        setMintError("No active wallet signer found. Reconnect your wallet and try again.");
        return;
      }

      const hash = await walletClient.writeContract({
        address: MOCK_USDC_ADDRESS,
        abi: MOCK_USDC_ABI,
        functionName: "faucet",
        args: [address, parseUnits(TEST_USDC_MINT_AMOUNT, 6)],
      });

      setMintTxHash(hash);
      notify(`Minted ${TEST_USDC_MINT_AMOUNT} test USDC.`, "success");

      const chain = getChainById(APP_CHAIN_ID);
      const publicClient = createPublicClient({
        chain,
        transport: http(APP_RPC_URL),
      });
      await publicClient.waitForTransactionReceipt({ hash });
      await fetchUsdcBalance();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Transaction failed or was rejected.";
      setMintError(message.slice(0, 180));
    } finally {
      setMinting(false);
    }
  };

  const handleCopyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(BUG_REPORT_TEMPLATE);
      setCopiedTemplate(true);
      window.setTimeout(() => setCopiedTemplate(false), 2000);
    } catch {
      notify("Could not copy to clipboard.", "error");
    }
  };

  const completedCount = Object.values(checkedItems).filter(Boolean).length;

  return (
    <div className="mx-auto max-w-4xl space-y-8 py-4 sm:py-6">
      {/* Warning banner */}
      <section
        role="note"
        className="rounded-[14px] border border-[rgba(240,178,74,0.38)] bg-[rgba(240,178,74,0.08)] p-4 sm:p-5"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-[#F4C46B]"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-[-0.02em] text-[#F3F6F9] sm:text-2xl">
              Kyro Testnet Guide
            </h1>
            <p className="text-sm leading-relaxed text-[#A5B4C8]">
              Robinhood Chain Testnet (Chain ID <span className="font-mono">46630</span>) only.
              No real money, no mainnet tokens, and unaudited preview contracts.
            </p>
          </div>
        </div>
      </section>

      {/* Step 1 & 2: Wallet Setup + Faucet ETH */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="kyro-card space-y-3 p-5">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-[#8A9AB0]">
            Step 01 · Wallet &amp; Network
          </p>
          <h2 className="text-base font-semibold text-[#F3F6F9]">
            Add {APP_CHAIN.name}
          </h2>
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[#8A9AB0]">Network</dt>
              <dd className="font-medium text-[#F3F6F9]">Robinhood Chain Testnet</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#8A9AB0]">Chain ID</dt>
              <dd className="font-mono text-[#F3F6F9]">46630</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#8A9AB0]">RPC URL</dt>
              <dd className="truncate font-mono text-[#F3F6F9]">
                https://rpc.testnet.chain.robinhood.com/rpc
              </dd>
            </div>
          </dl>
          <div className="pt-1">
            {!isConnected ? (
              <button
                type="button"
                onClick={openAuthModal}
                className="kyro-btn-primary w-full justify-center"
              >
                <Wallet className="h-4 w-4" aria-hidden="true" />
                <span>Connect MetaMask / Rabby</span>
              </button>
            ) : isWrongNetwork ? (
              <button
                type="button"
                onClick={() => void switchToAppChain()}
                className="kyro-btn-primary w-full justify-center"
              >
                Switch to Robinhood Testnet (46630)
              </button>
            ) : (
              <p className="text-xs font-medium text-[#5CE08B]">
                Connected on Chain 46630
              </p>
            )}
          </div>
        </div>

        <div className="kyro-card space-y-3 p-5">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-[#8A9AB0]">
            Step 02 · Gas Token
          </p>
          <h2 className="text-base font-semibold text-[#F3F6F9]">
            Claim Testnet ETH
          </h2>
          <p className="text-sm leading-relaxed text-[#A5B4C8]">
            You need a small amount of testnet ETH to pay gas for minting test USDC and placing predictions.
          </p>
          <a
            href={FAUCET_ETH_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="kyro-btn-secondary w-full justify-center"
          >
            <span>Open Robinhood ETH Faucet</span>
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* Step 3: Get Kyro Test USDC */}
      <section className="kyro-card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-[#8A9AB0]">
              Step 03 · Betting Token
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[#F3F6F9]">
              Get Kyro Test USDC
            </h2>
            <p className="mt-1 text-sm text-[#A5B4C8]">
              Calls the public <code className="font-mono text-xs">faucet(to, amount)</code> function on Mock USDC (
              <code className="font-mono text-xs">{MOCK_USDC_ADDRESS}</code>) on Chain 46630.
            </p>
          </div>
          {isConnected ? (
            <div className="text-right">
              <p className="text-xs text-[#8A9AB0]">Your Test USDC</p>
              <div className="mt-0.5 flex items-center justify-end gap-2">
                <span className="font-mono text-lg font-bold tabular-nums text-[#F3F6F9]">
                  {loadingBalance ? "..." : usdcBalance ?? "—"} USDC
                </span>
                <button
                  type="button"
                  onClick={() => void fetchUsdcBalance()}
                  aria-label="Refresh USDC balance"
                  className="rounded-md p-1 text-[#A5B4C8] hover:text-[#F3F6F9]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {mintError ? (
          <p
            role="alert"
            className="rounded-[10px] border border-[rgba(220,38,38,0.42)] bg-[rgba(220,38,38,0.08)] px-3 py-2 text-xs text-[#FCA5A5]"
          >
            {mintError}
          </p>
        ) : null}

        {mintTxHash ? (
          <p className="rounded-[10px] border border-[rgba(34,181,91,0.4)] bg-[rgba(34,181,91,0.08)] px-3 py-2 text-xs text-[#5CE08B]">
            Minted {TEST_USDC_MINT_AMOUNT} test USDC.{" "}
            <a
              href={`${EXPLORER_URL}/tx/${mintTxHash}`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2"
            >
              View transaction
            </a>
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={minting}
            onClick={() => void handleMintTestUsdc()}
            className="kyro-btn-primary"
          >
            {minting
              ? "Minting 1,000 test USDC..."
              : !isConnected
                ? "Connect wallet to get test USDC"
                : isWrongNetwork
                  ? "Switch to Chain 46630"
                  : `Get ${TEST_USDC_MINT_AMOUNT} test USDC`}
          </button>
          <Link href="/pools" className="kyro-btn-secondary">
            Explore open markets
          </Link>
        </div>
      </section>

      {/* Tester Checklist */}
      <section className="kyro-card space-y-4 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-[#F3F6F9]">
            Tester checklist
          </h2>
          <span className="font-mono text-xs text-[#8A9AB0]">
            {completedCount}/{TESTER_CHECKLIST.length} done
          </span>
        </div>
        <ul className="space-y-1.5">
          {TESTER_CHECKLIST.map((item, idx) => {
            const checked = Boolean(checkedItems[idx]);
            return (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => toggleCheck(idx)}
                  aria-pressed={checked}
                  className="flex min-h-[40px] w-full items-start gap-3 rounded-[10px] px-2.5 py-2 text-left text-sm transition-colors hover:bg-[#151B22]"
                >
                  {checked ? (
                    <CheckSquare
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#5CE08B]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Square
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#8A9AB0]"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={
                      checked
                        ? "text-[#8A9AB0] line-through"
                        : "text-[#F3F6F9]"
                    }
                  >
                    {item}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Bug Report Template */}
      <section className="kyro-card space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-[#F3F6F9]">
            Bug report template
          </h2>
          <button
            type="button"
            onClick={() => void handleCopyTemplate()}
            className="kyro-btn-secondary min-h-[38px] px-3 text-xs"
          >
            {copiedTemplate ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy template</span>
              </>
            )}
          </button>
        </div>
        <p className="text-xs font-medium text-[#FCA5A5]">
          Security reminder: Never share your seed phrase, recovery words, or private key in any bug report.
        </p>
        <pre className="overflow-x-auto rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#11161D] p-4 font-mono text-xs leading-relaxed text-[#A5B4C8]">
          {BUG_REPORT_TEMPLATE}
        </pre>
      </section>
    </div>
  );
}
