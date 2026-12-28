"use client";

import React, { useState } from "react";
import { Mail, Wallet } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { useKyroAuth } from "@/lib/web3/auth-context";
import {
  APP_CHAIN,
  APP_CHAIN_ID,
  LOCAL_EMBEDDED_AUTH_ENABLED,
} from "@/lib/web3/wagmi-config";

export interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const {
    connectInjected,
    connectWalletConnect,
    walletConnectEnabled,
    signInWithGoogle,
    signInWithEmail,
    contractsReady,
  } = useKyroAuth();
  const [email, setEmail] = useState("");
  const [googleEmail, setGoogleEmail] = useState("");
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
      title="Connect wallet"
      description={`Connect a browser wallet for ${APP_CHAIN.name} (chain ${APP_CHAIN_ID}).`}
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
          <span className="text-xs font-semibold">MetaMask / Rabby</span>
        </button>

        {walletConnectEnabled ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void runAction("walletconnect", connectWalletConnect)}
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

        {LOCAL_EMBEDDED_AUTH_ENABLED ? (
          <>
            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-[rgba(255,255,255,0.08)]" />
              <span className="mx-3 text-xs font-semibold uppercase tracking-[0.05em] text-[#8A9AB0]">
                Local dev embedded wallet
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
                <span>Continue with Google (local dev)</span>
                <span className="text-xs text-[#8A9AB0]">Embedded</span>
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
                  className="block text-xs font-semibold text-[#A5B4C8]"
                >
                  Email (local dev embedded wallet)
                </label>
                <input
                  id="kyro-google-email"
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
              <label htmlFor="kyro-signin-email" className="sr-only">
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
                  className="min-h-[44px] flex-1 rounded-[10px] border border-[rgba(255,255,255,0.14)] bg-[#151B22] px-3 text-sm text-[#F3F6F9] placeholder-[#8A9AB0] focus:border-[#E2E8F0]"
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
            </form>
          </>
        ) : (
          <p className="text-xs leading-relaxed text-[#8A9AB0]">
            Connect with an injected Web3 wallet (MetaMask, Rabby, Coinbase
            Wallet browser extension).{" "}
            {!walletConnectEnabled
              ? "WalletConnect QR/mobile wallets activate once NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is set. "
              : ""}
            Social / email embedded wallets are disabled until a production auth
            provider is configured.
          </p>
        )}
      </div>
    </Dialog>
  );
}
