"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Mail, ShieldCheck, Wallet } from "lucide-react";
import { KyroLogo } from "@/components/brand/KyroLogo";
import { TierBadgeIcon } from "@/components/brand/TierBadgeIcon";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { DEMO_SWITCHER_ENABLED } from "@/lib/web3/wagmi-config";

const STEPS = [
  {
    num: "1",
    title: "Pick an earnings pool",
    body: "Browse upcoming tokenized stock earnings with fixed consensus EPS and verified SEC/Finnhub rules.",
  },
  {
    num: "2",
    title: "Bet Beat or Miss",
    body: "Enter using USDC, USDT, ETH (auto-swapped), or $KYRO in boosted pools. Preview your estimated return before signing.",
  },
  {
    num: "3",
    title: "Claim payout + $KYRO bonus",
    body: "Collect parimutuel winnings in one click after the 24-hour dispute window, plus 5–12% $KYRO bonus back on profit.",
  },
];

export default function SignInPage() {
  const router = useRouter();
  const {
    isConnected,
    connectInjected,
    signInWithGoogle,
    signInWithEmail,
    switchDemoAccount,
  } = useKyroAuth();

  const [email, setEmail] = useState("");
  const [googleEmail, setGoogleEmail] = useState("trader@gmail.com");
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
      <div className="kyro-card p-6 sm:p-8 lg:col-span-6">
        <KyroLogo variant="full" size="md" />
        <h1 className="mt-5 text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9]">
          Sign in to start trading
        </h1>
        <p className="mt-1.5 text-sm text-[#94A3B8]">
          Use a browser wallet or create an instant embedded Robinhood Chain account with Google or email.
        </p>

        {isConnected ? (
          <div className="mt-6 rounded-[12px] border border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.08)] p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#00C805]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              You are signed in
            </div>
            <p className="mt-1 text-[13px] text-[#94A3B8]">
              Jump straight to your dashboard or switch accounts below.
            </p>
            <div className="mt-3 flex gap-2">
              <Link href="/dashboard" className="kyro-btn-primary">
                Go to Dashboard
              </Link>
              <Link href="/pools" className="kyro-btn-secondary">
                Open Pools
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
              <span>{busy === "wallet" ? "Connecting wallet..." : "Connect Wallet"}</span>
            </span>
            <span className="rounded-full bg-[rgba(4,20,5,0.18)] px-2 py-0.5 text-[11px] font-semibold">
              Primary
            </span>
          </button>

          {!showGoogle ? (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => setShowGoogle(true)}
              className="kyro-btn-secondary w-full justify-between"
            >
              <span className="inline-flex items-center gap-2.5">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M21.8 12.23c0-.72-.06-1.41-.19-2.08H12v3.94h5.49a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.5Z"
                    fill="#4285F4"
                  />
                  <path
                    d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10 10 0 0 0 12 22Z"
                    fill="#34A853"
                  />
                  <path
                    d="M6.28 13.74A6 6 0 0 1 5.96 12c0-.6.11-1.19.32-1.74V7.62H2.87A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.38l3.21-2.64Z"
                    fill="#FBBC05"
                  />
                  <path
                    d="M12 6.05c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.06 2.99 14.75 2 12 2a10 10 0 0 0-9.13 5.62l3.41 2.64c.81-2.41 3.06-4.21 5.72-4.21Z"
                    fill="#EA4335"
                  />
                </svg>
                <span>Continue with Google</span>
              </span>
              <span className="text-xs text-[#7A899E]">Embedded wallet</span>
            </button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAuth("google", () => signInWithGoogle(googleEmail));
              }}
              className="space-y-2.5 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3.5"
            >
              <label
                htmlFor="signin-google-email"
                className="block text-xs font-semibold text-[#94A3B8]"
              >
                Enter Google email for local embedded wallet
              </label>
              <input
                id="signin-google-email"
                type="email"
                required
                value={googleEmail}
                onChange={(e) => setGoogleEmail(e.target.value)}
                className="min-h-[44px] w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#0F1318] px-3 text-sm text-[#F3F6F9] focus:border-[#00C805] focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="kyro-btn-primary flex-1"
                >
                  {busy === "google" ? "Creating..." : "Continue"}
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

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[rgba(255,255,255,0.08)]" />
            <span className="mx-3 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#7A899E]">
              Or email
            </span>
            <div className="flex-grow border-t border-[rgba(255,255,255,0.08)]" />
          </div>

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
                className="min-h-[44px] flex-1 rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3.5 text-sm text-[#F3F6F9] placeholder-[#7A899E] focus:border-[#00C805] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy !== null}
                className="kyro-btn-secondary shrink-0"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>{busy === "email" ? "Signing in..." : "Continue with Email"}</span>
              </button>
            </div>
            <p className="text-[12px] text-[#7A899E]">
              Google and email sign-in derive a local embedded wallet persisted in your browser and request starter faucet credits automatically.
            </p>
          </form>

          {DEMO_SWITCHER_ENABLED ? (
            <div className="mt-4 rounded-[12px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.04em] text-[#94A3B8]">
                <ShieldCheck className="h-4 w-4 text-[#00C805]" aria-hidden="true" />
                <span>Local Demo Quick-Switch</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleAuth("demo-user", () => switchDemoAccount("user"))}
                  className="flex min-h-[52px] flex-col items-start justify-center rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#0F1318] px-3 py-2 text-left hover:border-[rgba(0,200,5,0.4)] hover:bg-[#1B222C]"
                >
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#F3F6F9]">
                    <TierBadgeIcon tier={3} size={24} className="h-4 w-4" />
                    User
                  </span>
                  <span className="text-[11px] text-[#7A899E]">Operator tier</span>
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleAuth("demo-whale", () => switchDemoAccount("whale"))}
                  className="flex min-h-[52px] flex-col items-start justify-center rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#0F1318] px-3 py-2 text-left hover:border-[rgba(0,200,5,0.4)] hover:bg-[#1B222C]"
                >
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#F3F6F9]">
                    <TierBadgeIcon tier={2} size={24} className="h-4 w-4" />
                    Whale
                  </span>
                  <span className="text-[11px] text-[#7A899E]">Runner tier</span>
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleAuth("demo-admin", () => switchDemoAccount("admin"))}
                  className="flex min-h-[52px] flex-col items-start justify-center rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#0F1318] px-3 py-2 text-left hover:border-[rgba(0,200,5,0.4)] hover:bg-[#1B222C]"
                >
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#F3F6F9]">
                    <TierBadgeIcon tier={4} size={24} className="h-4 w-4" />
                    Team Admin
                  </span>
                  <span className="text-[11px] text-[#7A899E]">All team roles</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Right 3-step explainer */}
      <div className="flex flex-col justify-center space-y-5 lg:col-span-6">
        <div>
          <span className="kyro-chip border-[rgba(0,200,5,0.32)] text-[#00C805]">
            3-Step Overview
          </span>
          <h2 className="mt-3 text-2xl font-bold tracking-[-0.02em] text-[#F3F6F9]">
            Simple parimutuel earnings markets
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#94A3B8]">
            No order books, no hidden spreads. Every side pools together and winning traders share the losing side minus a discounted protocol fee.
          </p>
        </div>

        <ol className="space-y-3">
          {STEPS.map((step) => (
            <li key={step.num} className="kyro-card flex items-start gap-4 p-5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[rgba(0,200,5,0.32)] bg-[rgba(0,200,5,0.12)] font-mono text-sm font-semibold text-[#00C805]">
                {step.num}
              </span>
              <div>
                <h3 className="text-base font-semibold text-[#F3F6F9]">
                  {step.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-[#94A3B8]">
                  {step.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
