"use client";

import React, { useState } from "react";
import { LogOut, Mail, Wallet } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { useKyroAuth } from "@/lib/web3/auth-context";
import { APP_CHAIN, APP_CHAIN_ID } from "@/lib/web3/wagmi-config";

export interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

type EmailMode = "signin" | "signup";

export function AuthModal({ open, onClose }: AuthModalProps) {
  const {
    connectInjected,
    connectWalletConnect,
    walletConnectEnabled,
    accountUser,
    emailAuthConfigured,
    googleAuthConfigured,
    refreshAccount,
    signOutAccount,
    notify,
    contractsReady,
  } = useKyroAuth();

  const [mode, setMode] = useState<EmailMode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const runWalletAction = async (key: string, fn: () => Promise<void>) => {
    setError(null);
    setBusy(key);
    try {
      await fn();
      onClose();
    } finally {
      setBusy(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!emailAuthConfigured) {
      setError("Email authentication is unavailable because Postgres is not configured.");
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (mode === "signup" && password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!password) {
      setError("Password is required.");
      return;
    }

    setBusy("email");
    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/signin";
      const payload =
        mode === "signup"
          ? { email: cleanEmail, password, name: name.trim() || undefined }
          : { email: cleanEmail, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        user?: { email?: string };
      };

      if (!res.ok) {
        setError(data.error || "Authentication failed. Please try again.");
        return;
      }

      await refreshAccount();
      setPassword("");
      setName("");
      notify(
        mode === "signup"
          ? `Account created (${data.user?.email ?? cleanEmail}).`
          : `Signed in as ${data.user?.email ?? cleanEmail}.`,
        "success"
      );
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const handleSignOut = async () => {
    setError(null);
    setBusy("signout");
    try {
      await signOutAccount();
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
      title="Sign in or connect wallet"
      description={`Connect a browser wallet for ${APP_CHAIN.name} (chain ${APP_CHAIN_ID}) or sign in with your Kyro account.`}
      maxWidthClass="w-[min(460px,calc(100vw-24px))]"
    >
      <div className="kyro-auth-fields space-y-4">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => void runWalletAction("wallet", connectInjected)}
          className="kyro-btn-primary w-full justify-between"
        >
          <span className="inline-flex items-center gap-2.5">
            <Wallet className="h-4 w-4" aria-hidden="true" />
            <span>{busy === "wallet" ? "Connecting..." : "Connect Wallet"}</span>
          </span>
          <span className="text-xs font-semibold">MetaMask / Rabby</span>
        </button>

        {walletConnectEnabled ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void runWalletAction("walletconnect", connectWalletConnect)}
            className="kyro-btn-secondary w-full justify-between"
          >
            <span>
              {busy === "walletconnect"
                ? "Opening WalletConnect..."
                : "WalletConnect (QR / Mobile)"}
            </span>
            <span className="text-xs font-semibold text-[#A5B4C8]">
              Rabby / MetaMask Mobile
            </span>
          </button>
        ) : (
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="kyro-btn-secondary w-full cursor-not-allowed justify-between opacity-60"
          >
            <span>WalletConnect (QR / Mobile)</span>
            <span className="text-xs font-medium text-[#8A9AB0]">
              Unconfigured
            </span>
          </button>
        )}

        {!contractsReady ? (
          <p className="rounded-[10px] border border-[rgba(240,178,74,0.34)] bg-[rgba(240,178,74,0.08)] p-3 text-xs leading-relaxed text-[#F4C46B]">
            Note: Kyro smart contracts are not yet deployed on {APP_CHAIN.name}{" "}
            (chain {APP_CHAIN_ID}). You can connect your wallet and view real
            native ETH balances, while pool trading and claims unlock once
            contracts are deployed.
          </p>
        ) : null}

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-[rgba(255,255,255,0.08)]" />
          <span className="mx-3 text-xs font-semibold uppercase tracking-[0.05em] text-[#8A9AB0]">
            Account
          </span>
          <div className="flex-grow border-t border-[rgba(255,255,255,0.08)]" />
        </div>

        {accountUser ? (
          <div className="space-y-3 rounded-[10px] border border-[rgba(255,255,255,0.10)] bg-[#151B22] p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#F3F6F9]">
                  {accountUser.name || accountUser.email}
                </p>
                <p className="truncate text-xs text-[#A5B4C8]">
                  {accountUser.email}
                </p>
                <p className="mt-1 text-xs text-[#8A9AB0]">
                  Signed in with{" "}
                  {accountUser.provider === "google" ? "Google" : "Email"}
                </p>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleSignOut()}
                className="kyro-btn-secondary shrink-0 px-3 py-2 text-xs"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{busy === "signout" ? "Signing out..." : "Sign out"}</span>
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[#8A9AB0]">
              Connect a Web3 wallet above to place on-chain predictions, create
              pools, or claim payouts.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {googleAuthConfigured ? (
              <a
                href="/api/auth/google"
                className="kyro-btn-secondary flex w-full items-center justify-between"
              >
                <span className="inline-flex items-center gap-2.5">
                  <svg
                    className="h-4 w-4 shrink-0"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.27-.96 2.34-2.04 3.06v2.54h3.3c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.41-.18-2.08z"
                    />
                    <path
                      fill="currentColor"
                      d="M12.17 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.54c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H3.04v2.63A10.22 10.22 0 0 0 12.17 22z"
                    />
                    <path
                      fill="currentColor"
                      d="M6.45 13.76a6.12 6.12 0 0 1 0-3.92V7.21H3.04a10.22 10.22 0 0 0 0 9.18l3.41-2.63z"
                    />
                    <path
                      fill="currentColor"
                      d="M12.17 5.63c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.24 2.57 14.93 1.6 12.17 1.6A10.22 10.22 0 0 0 3.04 7.21l3.41 2.63c.81-2.41 3.06-4.21 5.72-4.21z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </span>
                <span className="text-xs font-medium text-[#A5B4C8]">OAuth</span>
              </a>
            ) : (
              <div className="space-y-1">
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="kyro-btn-secondary w-full cursor-not-allowed justify-between opacity-60"
                >
                  <span>Continue with Google</span>
                  <span className="text-xs font-medium text-[#8A9AB0]">
                    Not configured
                  </span>
                </button>
                <p className="text-xs leading-relaxed text-[#8A9AB0]">
                  Google sign-in activates once{" "}
                  <code className="text-[#A5B4C8]">GOOGLE_CLIENT_ID</code> and{" "}
                  <code className="text-[#A5B4C8]">GOOGLE_CLIENT_SECRET</code>{" "}
                  are set in Vercel.
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-[#0F1318] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                }}
                aria-pressed={mode === "signin"}
                className={`min-h-[38px] rounded-[8px] text-xs font-semibold transition-colors ${
                  mode === "signin"
                    ? "bg-[#1C2430] text-[#F3F6F9]"
                    : "text-[#A5B4C8] hover:text-[#F3F6F9]"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                }}
                aria-pressed={mode === "signup"}
                className={`min-h-[38px] rounded-[8px] text-xs font-semibold transition-colors ${
                  mode === "signup"
                    ? "bg-[#1C2430] text-[#F3F6F9]"
                    : "text-[#A5B4C8] hover:text-[#F3F6F9]"
                }`}
              >
                Create account
              </button>
            </div>

            {error ? (
              <p
                role="alert"
                className="rounded-[10px] border border-[rgba(220,38,38,0.42)] bg-[rgba(220,38,38,0.08)] px-3 py-2 text-xs text-[#FCA5A5]"
              >
                {error}
              </p>
            ) : null}

            <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-2.5">
              {mode === "signup" ? (
                <div>
                  <label
                    htmlFor="kyro-auth-name"
                    className="mb-1 block text-xs font-medium text-[#A5B4C8]"
                  >
                    Name (optional)
                  </label>
                  <input
                    id="kyro-auth-name"
                    type="text"
                    autoComplete="name"
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Trader"
                    className="min-h-[44px] w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9] placeholder-[#8A9AB0] focus:border-[#E2E8F0] focus:outline-none"
                  />
                </div>
              ) : null}

              <div>
                <label
                  htmlFor="kyro-auth-email"
                  className="mb-1 block text-xs font-medium text-[#A5B4C8]"
                >
                  Email
                </label>
                <input
                  id="kyro-auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="min-h-[44px] w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9] placeholder-[#8A9AB0] focus:border-[#E2E8F0] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="kyro-auth-password"
                  className="mb-1 block text-xs font-medium text-[#A5B4C8]"
                >
                  Password
                </label>
                <input
                  id="kyro-auth-password"
                  type="password"
                  required
                  minLength={mode === "signup" ? 8 : 1}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "signup" ? "Minimum 8 characters" : "Enter password"}
                  className="min-h-[44px] w-full rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9] placeholder-[#8A9AB0] focus:border-[#E2E8F0] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={busy !== null || !emailAuthConfigured}
                className="kyro-btn-secondary w-full justify-center"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                <span>
                  {busy === "email"
                    ? mode === "signup"
                      ? "Creating account..."
                      : "Signing in..."
                    : mode === "signup"
                      ? "Sign up with email"
                      : "Sign in with email"}
                </span>
              </button>
            </form>
          </div>
        )}
      </div>
    </Dialog>
  );
}
