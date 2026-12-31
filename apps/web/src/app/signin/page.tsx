"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Mail, Wallet } from "lucide-react";
import { KyroLogo } from "@/components/brand/KyroLogo";
import { useKyroAuth } from "@/lib/web3/auth-context";
import {
  APP_CHAIN,
  APP_CHAIN_ID,
  LOCAL_EMBEDDED_AUTH_ENABLED,
} from "@/lib/web3/wagmi-config";

const STEPS = [
  {
    num: "1",
    title: "Pick an earnings pool",
    body: "Browse upcoming tokenized stock earnings with fixed consensus EPS and documented SEC/Finnhub rules.",
  },
  {
    num: "2",
    title: "Bet Beat or Miss",
    body: "Enter using USDC, USDT, ETH (auto-swapped), or $KYRO in boosted pools. Preview your estimated return before signing.",
  },
  {
    num: "3",
    title: "Claim payout + $KYRO bonus",
    body: "Collect parimutuel winnings after the 24-hour dispute window settles cleanly, plus 5–12% $KYRO bonus back on profit.",
  },
];

export default function SignInPage() {
  const router = useRouter();
  const {
    isConnected,
    connectInjected,
    connectWalletConnect,
    walletConnectEnabled,
    signInWithGoogle,
    signInWithEmail,
    contractsReady,
  } = useKyroAuth();

  const [email, setEmail] = useState("");
  const [googleEmail, setGoogleEmail] = useState("");
  const [showGoogle, setShowGoogle] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const handleAuth = async (key: string, action: () => Promise<void>) => {
    setBusy(key);
    try {
      await action();
      router.push("/dashboard");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto grid max-w-5xl grid-cols-1 gap-8 py-4 lg:grid-cols-12">
      {/* Left auth card */}
      <div className="kyro-card kyro-auth p-6 sm:p-8 lg:col-span-6">
        <KyroLogo variant="full" size="md" />
        <h1 className="mt-5 text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9]">
          Connect wallet
        </h1>
        <p className="mt-1.5 text-sm text-[#A5B4C8]">
          Connect a browser wallet for {APP_CHAIN.name} (chain {APP_CHAIN_ID}).
        </p>

        {!contractsReady ? (
          <div className="mt-5 rounded-[12px] border border-[rgba(240,178,74,0.34)] bg-[rgba(240,178,74,0.08)] p-4 text-xs leading-relaxed text-[#F4C46B]">
            Kyro smart contracts are not yet deployed on {APP_CHAIN.name} (chain{" "}
            {APP_CHAIN_ID}). Connecting reads your real wallet address and native
            ETH balance; trading and claims activate once contracts are deployed.
          </div>
        ) : null}

        {isConnected ? (
          <div className="mt-6 rounded-[12px] border border-[rgba(34,181,91,0.40)] bg-[rgba(34,181,91,0.10)] p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#5CE08B]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Wallet connected
            </div>
            <p className="mt-1 text-[13px] text-[#A5B4C8]">
              Go straight to your dashboard or browse markets.
            </p>
            <div className="mt-3 flex gap-2">
              <Link href="/dashboard" className="kyro-btn-primary">
                Go to Dashboard
              </Link>
              <Link href="/pools" className="kyro-btn-secondary">
                Open Markets
              </Link>
            </div>
          </div>
        ) : null}

        <div className="mt-6 space-y-3.5">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleAuth("wallet", connectInjected)}
            className="kyro-btn-primary w-full justify-between"
          >
            <span className="inline-flex items-center gap-2.5">
              <Wallet className="h-4 w-4" aria-hidden="true" />
              <span>
                {busy === "wallet" ? "Connecting wallet..." : "Connect Wallet"}
              </span>
            </span>
            <span className="text-xs font-semibold">MetaMask / Rabby</span>
          </button>

          {walletConnectEnabled ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleAuth("walletconnect", connectWalletConnect)}
              className="kyro-btn-secondary w-full justify-between"
            >
              <span>
                {busy === "walletconnect"
                  ? "Opening WalletConnect..."
                  : "WalletConnect"}
              </span>
              <span className="text-xs font-semibold text-[#A5B4C8]">
                QR / Mobile
              </span>
            </button>
          ) : null}

          {LOCAL_EMBEDDED_AUTH_ENABLED ? (
            <>
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[rgba(255,255,255,0.08)]" />
                <span className="mx-3 text-xs font-semibold uppercase tracking-[0.05em] text-[#8A9AB0]">
                  Local dev embedded wallet
                </span>
                <div className="flex-grow border-t border-[rgba(255,255,255,0.08)]" />
              </div>

              {!showGoogle ? (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setShowGoogle(true)}
                  className="kyro-btn-secondary w-full"
                >
                  Continue with Google (local dev)
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAuth("google", () => signInWithGoogle(googleEmail));
                  }}
                  className="space-y-2.5 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3"
                >
                  <label
                    htmlFor="signin-google-email"
                    className="block text-xs font-semibold text-[#A5B4C8]"
                  >
                    Email (local dev embedded wallet)
                  </label>
                  <input
                    id="signin-google-email"
                    type="email"
                    required
                    value={googleEmail}
                    onChange={(e) => setGoogleEmail(e.target.value)}
                    placeholder="name@gmail.com"
                    className="min-h-[44px] w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#0F1318] px-3 text-sm text-[#F3F6F9] placeholder-[#8595AA] focus:border-[#E2E8F0]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy !== null}
                      className="kyro-btn-primary flex-1"
                    >
                      Continue
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowGoogle(false)}
                      className="kyro-btn-secondary"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAuth("email", () => signInWithEmail(email));
                }}
                className="space-y-2.5"
              >
                <label htmlFor="signin-email" className="sr-only">
                  Email address
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="signin-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="trader@example.com"
                    className="min-h-[44px] flex-1 rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3.5 text-sm text-[#F3F6F9] placeholder-[#8A9AB0] focus:border-[#E2E8F0]"
                  />
                  <button
                    type="submit"
                    disabled={busy !== null}
                    className="kyro-btn-secondary shrink-0"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {busy === "email" ? "Signing in..." : "Email"}
                    </span>
                  </button>
                </div>
              </form>
            </>
          ) : (
            <p className="text-xs leading-relaxed text-[#8A9AB0]">
              Use an injected Web3 wallet extension (MetaMask, Rabby, or Coinbase
              Wallet).{" "}
              {!walletConnectEnabled
                ? "WalletConnect QR/mobile wallets activate once NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is set. "
                : ""}
              Social/email embedded custody is disabled until a production auth
              provider is integrated.
            </p>
          )}
        </div>
      </div>

      {/* Right 3-step explainer */}
      <div className="flex flex-col justify-center space-y-5 lg:col-span-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#5CE08B]">
            3-Step Overview
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9]">
            Simple parimutuel earnings markets
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#A5B4C8]">
            Transparent rules, no house edge, and soulbound tier rewards settled directly on Robinhood Chain.
          </p>
        </div>

        <div className="space-y-3">
          {STEPS.map((step) => (
            <div key={step.num} className="kyro-card flex items-start gap-4 p-4">
              <span className="font-mono text-sm font-semibold text-[#5CE08B]">
                0{step.num}
              </span>
              <div>
                <h3 className="text-sm font-semibold text-[#F3F6F9]">
                  {step.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-[#A5B4C8]">
                  {step.body}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
