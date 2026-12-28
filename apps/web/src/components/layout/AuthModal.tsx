"use client";

import React, { useState } from "react";
import { Mail, ShieldCheck, Wallet } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { TierBadgeIcon } from "@/components/brand/TierBadgeIcon";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { DEMO_SWITCHER_ENABLED } from "@/lib/web3/wagmi-config";

export interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const {
    connectInjected,
    signInWithGoogle,
    signInWithEmail,
    switchDemoAccount,
  } = useKyroAuth();
  const [email, setEmail] = useState("");
  const [googleEmail, setGoogleEmail] = useState("trader@gmail.com");
  const [showGoogleInput, setShowGoogleInput] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
      onClose();
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      id="kyro-auth-dialog"
      title="Sign in to kyro"
      description="Connect a wallet or continue with Google or email to get an instant Robinhood Chain address."
      maxWidthClass="w-[min(460px,calc(100vw-24px))]"
    >
      <div className="space-y-4">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void runAction("wallet", connectInjected)}
          className="kyro-btn-primary w-full justify-between"
        >
          <span className="inline-flex items-center gap-2.5">
            <Wallet className="h-4 w-4" aria-hidden="true" />
            <span>{busy === "wallet" ? "Connecting..." : "Connect Wallet"}</span>
          </span>
          <span className="rounded-full bg-[rgba(4,20,5,0.18)] px-2 py-0.5 text-[11px] font-semibold">
            MetaMask / Rabby
          </span>
        </button>

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-[rgba(255,255,255,0.08)]" />
          <span className="mx-3 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#7A899E]">
            Or instant account
          </span>
          <div className="flex-grow border-t border-[rgba(255,255,255,0.08)]" />
        </div>

        {!showGoogleInput ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => setShowGoogleInput(true)}
            className="kyro-btn-secondary w-full justify-between"
          >
            <span className="inline-flex items-center gap-2.5">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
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
            <span className="text-xs text-[#7A899E]">Embedded</span>
          </button>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction("google", () => signInWithGoogle(googleEmail));
            }}
            className="space-y-2.5 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3"
          >
            <label
              htmlFor="kyro-google-email"
              className="block text-xs font-semibold text-[#94A3B8]"
            >
              Google account email (local embedded wallet)
            </label>
            <input
              id="kyro-google-email"
              type="email"
              required
              value={googleEmail}
              onChange={(e) => setGoogleEmail(e.target.value)}
              placeholder="name@gmail.com"
              className="min-h-[44px] w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#0F1318] px-3 text-sm text-[#F3F6F9] placeholder-[#64748B] focus:border-[#00C805] focus:outline-none"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy !== null}
                className="kyro-btn-primary flex-1"
              >
                {busy === "google" ? "Creating wallet..." : "Continue"}
              </button>
              <button
                type="button"
                onClick={() => setShowGoogleInput(false)}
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
            void runAction("email", () => signInWithEmail(email));
          }}
          className="space-y-2.5"
        >
          <label
            htmlFor="kyro-signin-email"
            className="sr-only"
          >
            Email address
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="kyro-signin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="min-h-[44px] flex-1 rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9] placeholder-[#7A899E] focus:border-[#00C805] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy !== null}
              className="kyro-btn-secondary shrink-0"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              <span>{busy === "email" ? "Signing in..." : "Email"}</span>
            </button>
          </div>
          <p className="text-[12px] leading-relaxed text-[#7A899E]">
            Google and email create a deterministic local embedded wallet stored only in this browser and auto-funded on local Anvil / preview.
          </p>
        </form>

        {DEMO_SWITCHER_ENABLED ? (
          <div className="rounded-[12px] border border-[rgba(255,255,255,0.08)] bg-[#151B22] p-3.5">
            <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.04em] text-[#94A3B8]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#00C805]" aria-hidden="true" />
              <span>Demo &amp; local dev accounts</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void runAction("demo-user", () => switchDemoAccount("user"))}
                className="flex min-h-[44px] flex-col items-start justify-center rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#0F1318] px-3 py-2 text-left transition-colors hover:border-[rgba(0,200,5,0.4)] hover:bg-[#1B222C]"
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#F3F6F9]">
                  <TierBadgeIcon tier={3} size={24} className="h-4 w-4" />
                  User
                </span>
                <span className="mt-0.5 text-[11px] text-[#7A899E]">Operator</span>
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void runAction("demo-whale", () => switchDemoAccount("whale"))}
                className="flex min-h-[44px] flex-col items-start justify-center rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#0F1318] px-3 py-2 text-left transition-colors hover:border-[rgba(0,200,5,0.4)] hover:bg-[#1B222C]"
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#F3F6F9]">
                  <TierBadgeIcon tier={2} size={24} className="h-4 w-4" />
                  Whale
                </span>
                <span className="mt-0.5 text-[11px] text-[#7A899E]">Runner</span>
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void runAction("demo-admin", () => switchDemoAccount("admin"))}
                className="flex min-h-[44px] flex-col items-start justify-center rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#0F1318] px-3 py-2 text-left transition-colors hover:border-[rgba(0,200,5,0.4)] hover:bg-[#1B222C]"
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#F3F6F9]">
                  <TierBadgeIcon tier={4} size={24} className="h-4 w-4" />
                  Admin
                </span>
                <span className="mt-0.5 text-[11px] text-[#7A899E]">Team roles</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
