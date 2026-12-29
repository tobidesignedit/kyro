"use client";

import type {
  FaucetResponseDTO,
  TierProfileDTO,
  UserDashboardDTO,
} from "@kyro/shared";
import { getChainById } from "@kyro/shared";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createWalletClient, custom, http } from "viem";
import {
  clearStoredSession,
  getEmbeddedAccount,
  loadStoredSession,
  saveStoredSession,
  type StoredAuthSession,
} from "./embedded-wallet";
import {
  ANVIL_ACCOUNTS,
  APP_CHAIN_ID,
  APP_RPC_URL,
  LOCAL_EMBEDDED_AUTH_ENABLED,
  WALLETCONNECT_ENABLED,
  getActiveDeployment,
  getAddChainParams,
  getAdminAddress,
  getRpcUrlForChain,
  wagmiConfig,
} from "./wagmi-config";

import type { PublicAuthUser } from "@/lib/auth/db";

export interface KyroToast {
  id: string;
  message: string;
  tone: "success" | "error" | "info";
}

export interface KyroAuthContextValue {
  address: `0x${string}` | null;
  isConnected: boolean;
  authMethod: "wallet" | "google" | "email" | "demo" | null;
  email: string | null;
  accountUser: PublicAuthUser | null;
  emailAuthConfigured: boolean;
  googleAuthConfigured: boolean;
  loadingAccount: boolean;
  chainId: number;
  targetChainId: number;
  isWrongNetwork: boolean;
  mode: "live" | "preview";
  tierProfile: TierProfileDTO | null;
  userDashboard: UserDashboardDTO | null;
  isAdmin: boolean;
  loadingUser: boolean;
  walletConnectEnabled: boolean;
  connectInjected: () => Promise<void>;
  connectWalletConnect: () => Promise<void>;
  switchToAppChain: () => Promise<void>;
  signInWithGoogle: (email?: string) => Promise<void>;
  signInWithEmail: (email: string) => Promise<void>;
  refreshAccount: () => Promise<void>;
  signOutAccount: () => Promise<void>;
  disconnect: () => void;
  refreshUser: () => Promise<void>;
  openAuthModal: () => void;
  getWalletClient: () => Promise<any | null>;
  notify: (message: string, tone?: "success" | "error" | "info") => void;
  contractsReady: boolean;
}

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

function getInjectedProvider(): Eip1193Provider | null {
  if (typeof window === "undefined") return null;
  const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
  return eth && typeof eth.request === "function" ? eth : null;
}

const AuthContext = createContext<KyroAuthContextValue | null>(null);

interface AuthProviderProps {
  children: React.ReactNode;
  onOpenAuthModalRef?: React.MutableRefObject<(() => void) | null>;
}

export function AuthProvider({ children, onOpenAuthModalRef }: AuthProviderProps) {
  const [session, setSession] = useState<StoredAuthSession | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [userDashboard, setUserDashboard] = useState<UserDashboardDTO | null>(null);
  const [loadingUser, setLoadingUser] = useState(false);
  const [accountUser, setAccountUser] = useState<PublicAuthUser | null>(null);
  const [emailAuthConfigured, setEmailAuthConfigured] = useState(true);
  const [googleAuthConfigured, setGoogleAuthConfigured] = useState(false);
  const [loadingAccount, setLoadingAccount] = useState(false);
  const [toasts, setToasts] = useState<KyroToast[]>([]);
  const localModalListeners = useRef<Set<() => void>>(new Set());
  const wcProviderRef = useRef<Eip1193Provider | null>(null);

  const notify = useCallback(
    (message: string, tone: "success" | "error" | "info" = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshAccount = useCallback(async () => {
    setLoadingAccount(true);
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        authenticated?: boolean;
        user?: PublicAuthUser | null;
        emailAuthConfigured?: boolean;
        googleConfigured?: boolean;
      };
      setAccountUser(data.authenticated && data.user ? data.user : null);
      setEmailAuthConfigured(Boolean(data.emailAuthConfigured));
      setGoogleAuthConfigured(Boolean(data.googleConfigured));
    } catch {
      // Leave previous state untouched on transient network failure
    } finally {
      setLoadingAccount(false);
    }
  }, []);

  const signOutAccount = useCallback(async () => {
    try {
      await fetch("/api/auth/signout", { method: "POST" });
    } catch {
      // Always clear local state
    }
    setAccountUser(null);
    notify("Signed out of account.", "info");
  }, [notify]);

  useEffect(() => {
    const stored = loadStoredSession();
    if (stored) {
      // Drop any legacy demo session left in localStorage from earlier builds
      if (stored.method === "demo") {
        clearStoredSession();
      } else if (
        (stored.method === "google" || stored.method === "email") &&
        !LOCAL_EMBEDDED_AUTH_ENABLED
      ) {
        clearStoredSession();
      } else {
        setSession(stored);
      }
    }
    setHydrated(true);
    void refreshAccount();
  }, [refreshAccount]);

  const chainId = session?.chainId ?? APP_CHAIN_ID;
  const address = session?.address ?? null;
  const contractsReady = useMemo(
    () => Boolean(getActiveDeployment(APP_CHAIN_ID)),
    []
  );

  const isWrongNetwork = Boolean(
    address && session?.method === "wallet" && chainId !== APP_CHAIN_ID
  );

  const mode: "live" | "preview" = useMemo(() => {
    return APP_RPC_URL && contractsReady ? "live" : "preview";
  }, [contractsReady]);

  const isAdmin = useMemo(() => {
    if (!address) return false;
    const normalized = address.toLowerCase();
    const envAdmin = process.env.NEXT_PUBLIC_ADMIN_ADDRESS?.trim().toLowerCase();
    if (envAdmin && normalized === envAdmin) return true;
    if (APP_CHAIN_ID === 31337 && normalized === getAdminAddress()) return true;
    if (APP_CHAIN_ID === 31337 && normalized === ANVIL_ACCOUNTS.admin.toLowerCase()) {
      return true;
    }
    return false;
  }, [address]);

  const fetchUserDashboard = useCallback(async (targetAddress: `0x${string}`) => {
    setLoadingUser(true);
    try {
      const res = await fetch(`/api/user/${targetAddress}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`Failed to fetch profile (${res.status})`);
      }
      const data = (await res.json()) as UserDashboardDTO;
      setUserDashboard(data);
    } catch {
      setUserDashboard(null);
    } finally {
      setLoadingUser(false);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!address) {
      setUserDashboard(null);
      return;
    }
    void fetchUserDashboard(address);
  }, [address, hydrated, fetchUserDashboard]);

  const getActiveProvider = useCallback((): Eip1193Provider | null => {
    if (session?.connector === "walletconnect") {
      return wcProviderRef.current;
    }
    return getInjectedProvider();
  }, [session?.connector]);

  // Listen to EIP-1193 account / chain changes when connected via wallet
  useEffect(() => {
    if (session?.method !== "wallet") return;
    const provider = getActiveProvider();
    if (!provider?.on) return;

    const handleAccountsChanged = (accounts: unknown) => {
      const list = Array.isArray(accounts) ? accounts : [];
      const first = typeof list[0] === "string" ? list[0] : null;
      if (!first || !/^0x[0-9a-fA-F]{40}$/.test(first)) {
        clearStoredSession();
        setSession(null);
        return;
      }
      setSession((prev) => {
        if (!prev) return prev;
        const next: StoredAuthSession = {
          ...prev,
          address: first as `0x${string}`,
        };
        saveStoredSession(next);
        return next;
      });
    };

    const handleChainChanged = (hexChainId: unknown) => {
      if (typeof hexChainId !== "string") return;
      const numeric = Number.parseInt(hexChainId, 16);
      if (!Number.isFinite(numeric)) return;
      setSession((prev) => {
        if (!prev) return prev;
        const next: StoredAuthSession = { ...prev, chainId: numeric };
        saveStoredSession(next);
        return next;
      });
    };

    provider.on("accountsChanged", handleAccountsChanged);
    provider.on("chainChanged", handleChainChanged);
    return () => {
      provider.removeListener?.("accountsChanged", handleAccountsChanged);
      provider.removeListener?.("chainChanged", handleChainChanged);
    };
  }, [session?.method, session?.connector, getActiveProvider]);

  const switchToAppChain = useCallback(async () => {
    const provider = getActiveProvider();
    if (!provider) {
      notify("No active wallet provider detected.", "error");
      return;
    }
    const targetHex = `0x${APP_CHAIN_ID.toString(16)}`;
    try {
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: targetHex }],
      });
    } catch (switchErr) {
      const errCode = (switchErr as { code?: number })?.code;
      if (errCode === 4902) {
        try {
          await provider.request({
            method: "wallet_addEthereumChain",
            params: [getAddChainParams(APP_CHAIN_ID)],
          });
        } catch (addErr) {
          notify(
            addErr instanceof Error
              ? addErr.message.slice(0, 120)
              : "Failed to add Robinhood Chain to your wallet.",
            "error"
          );
          return;
        }
      } else {
        notify(
          switchErr instanceof Error
            ? switchErr.message.slice(0, 120)
            : "Network switch rejected.",
          "error"
        );
        return;
      }
    }
    setSession((prev) => {
      if (!prev) return prev;
      const next: StoredAuthSession = { ...prev, chainId: APP_CHAIN_ID };
      saveStoredSession(next);
      return next;
    });
    const chainName = getChainById(APP_CHAIN_ID)?.name ?? `Chain ${APP_CHAIN_ID}`;
    notify(`Switched wallet to ${chainName}.`, "success");
  }, [getActiveProvider, notify]);

  const requestFaucetIfLocal = useCallback(
    async (targetAddress: `0x${string}`, silent = false) => {
      if (APP_CHAIN_ID !== 31337) return;
      try {
        const res = await fetch("/api/faucet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ address: targetAddress }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as FaucetResponseDTO;
        if (data.ok && data.mode === "live" && !silent) {
          notify(
            `Funded with ${data.credited.usdc.toLocaleString()} USDC, ${data.credited.kyro.toLocaleString()} KYRO, and ${data.credited.eth} ETH.`,
            "success"
          );
        }
      } catch {
        // Non-blocking on local dev
      }
    },
    [notify]
  );

  const connectInjected = useCallback(async () => {
    const provider = getInjectedProvider();
    if (!provider) {
      notify(
        "No browser wallet detected. Install MetaMask, Rabby, or another EIP-1193 wallet.",
        "error"
      );
      return;
    }

    try {
      const accounts = (await provider.request({
        method: "eth_requestAccounts",
      })) as string[];
      const account = accounts?.[0];
      if (!account || !/^0x[0-9a-fA-F]{40}$/.test(account)) {
        notify("Wallet connection cancelled.", "error");
        return;
      }

      const targetHex = `0x${APP_CHAIN_ID.toString(16)}`;
      let activeChainId = APP_CHAIN_ID;
      try {
        const currentHex = (await provider.request({
          method: "eth_chainId",
        })) as string;
        activeChainId = Number.parseInt(currentHex, 16) || APP_CHAIN_ID;
        if (activeChainId !== APP_CHAIN_ID) {
          try {
            await provider.request({
              method: "wallet_switchEthereumChain",
              params: [{ chainId: targetHex }],
            });
            activeChainId = APP_CHAIN_ID;
          } catch (switchErr) {
            const errCode = (switchErr as { code?: number })?.code;
            if (errCode === 4902) {
              await provider.request({
                method: "wallet_addEthereumChain",
                params: [getAddChainParams(APP_CHAIN_ID)],
              });
              activeChainId = APP_CHAIN_ID;
            }
          }
        }
      } catch {
        // Keep reported chain ID so wrong-network banner can prompt the user
      }

      wcProviderRef.current = null;
      const next: StoredAuthSession = {
        version: 1,
        method: "wallet",
        connector: "injected",
        address: account as `0x${string}`,
        email: null,
        chainId: activeChainId,
        createdAt: Date.now(),
      };
      saveStoredSession(next);
      setSession(next);
      notify("Wallet connected.", "success");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to connect wallet.";
      notify(message.slice(0, 120), "error");
    }
  }, [notify]);

  const connectWalletConnect = useCallback(async () => {
    if (!WALLETCONNECT_ENABLED) {
      notify(
        "WalletConnect is disabled until NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is configured.",
        "error"
      );
      return;
    }
    const connector = wagmiConfig.connectors.find(
      (c) => c.id === "walletConnect"
    );
    if (!connector) {
      notify("WalletConnect connector is unavailable.", "error");
      return;
    }
    try {
      const result = await connector.connect({ chainId: APP_CHAIN_ID });
      const account = result.accounts?.[0];
      if (!account || !/^0x[0-9a-fA-F]{40}$/.test(account)) {
        notify("WalletConnect session cancelled.", "error");
        return;
      }
      const provider = (await connector.getProvider()) as Eip1193Provider;
      wcProviderRef.current = provider;
      const next: StoredAuthSession = {
        version: 1,
        method: "wallet",
        connector: "walletconnect",
        address: account,
        email: null,
        chainId: result.chainId ?? APP_CHAIN_ID,
        createdAt: Date.now(),
      };
      saveStoredSession(next);
      setSession(next);
      notify("WalletConnect connected.", "success");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "WalletConnect failed.";
      notify(message.slice(0, 120), "error");
    }
  }, [notify]);

  const signInWithGoogle = useCallback(
    async (email?: string) => {
      if (!LOCAL_EMBEDDED_AUTH_ENABLED) {
        notify(
          "Google embedded wallet sign-in requires a production auth provider. Connect a browser wallet instead.",
          "error"
        );
        return;
      }
      const cleanEmail = email?.trim().toLowerCase() || "trader@gmail.com";
      const account = getEmbeddedAccount("google", cleanEmail);
      const existing = loadStoredSession();
      const shouldFund =
        !existing || existing.address.toLowerCase() !== account.address.toLowerCase();

      const next: StoredAuthSession = {
        version: 1,
        method: "google",
        address: account.address,
        email: cleanEmail,
        chainId: APP_CHAIN_ID,
        funded: false,
        createdAt: Date.now(),
      };
      saveStoredSession(next);
      setSession(next);
      if (shouldFund) {
        await requestFaucetIfLocal(account.address, true);
      }
      notify(`Signed in with local embedded wallet (${cleanEmail}).`, "success");
    },
    [notify, requestFaucetIfLocal]
  );

  const signInWithEmail = useCallback(
    async (email: string) => {
      if (!LOCAL_EMBEDDED_AUTH_ENABLED) {
        notify(
          "Email embedded wallet sign-in requires a production auth provider. Connect a browser wallet instead.",
          "error"
        );
        return;
      }
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        notify("Enter a valid email address.", "error");
        return;
      }
      const account = getEmbeddedAccount("email", cleanEmail);
      const existing = loadStoredSession();
      const shouldFund =
        !existing || existing.address.toLowerCase() !== account.address.toLowerCase();

      const next: StoredAuthSession = {
        version: 1,
        method: "email",
        address: account.address,
        email: cleanEmail,
        chainId: APP_CHAIN_ID,
        funded: false,
        createdAt: Date.now(),
      };
      saveStoredSession(next);
      setSession(next);
      if (shouldFund) {
        await requestFaucetIfLocal(account.address, true);
      }
      notify(`Signed in with local embedded wallet (${cleanEmail}).`, "success");
    },
    [notify, requestFaucetIfLocal]
  );

  const disconnect = useCallback(() => {
    if (session?.connector === "walletconnect") {
      const connector = wagmiConfig.connectors.find(
        (c) => c.id === "walletConnect"
      );
      void connector?.disconnect().catch(() => {});
      wcProviderRef.current = null;
    }
    clearStoredSession();
    setSession(null);
    setUserDashboard(null);
    notify("Wallet disconnected.", "info");
  }, [session?.connector, notify]);

  const refreshUser = useCallback(async () => {
    if (!address) return;
    await fetchUserDashboard(address);
  }, [address, fetchUserDashboard]);

  const openAuthModal = useCallback(() => {
    if (onOpenAuthModalRef?.current) {
      onOpenAuthModalRef.current();
      return;
    }
    for (const listener of localModalListeners.current) {
      listener();
    }
  }, [onOpenAuthModalRef]);

  const getWalletClient = useCallback(async () => {
    if (!session) return null;
    const chain = getChainById(session.chainId) ?? getChainById(APP_CHAIN_ID);
    if (!chain) return null;

    if (session.method === "wallet") {
      const provider = getActiveProvider();
      if (!provider) return null;
      return createWalletClient({
        account: session.address,
        chain,
        transport: custom(provider),
      });
    }

    if (
      LOCAL_EMBEDDED_AUTH_ENABLED &&
      (session.method === "google" || session.method === "email")
    ) {
      const rpcUrl = getRpcUrlForChain(chain.id);
      if (!rpcUrl) return null;
      const account = getEmbeddedAccount(
        session.method,
        session.email ?? `${session.method}@kyro.local`
      );
      return createWalletClient({
        account,
        chain,
        transport: http(rpcUrl),
      });
    }

    return null;
  }, [session, getActiveProvider]);

  const value = useMemo<KyroAuthContextValue>(
    () => ({
      address,
      isConnected: Boolean(address),
      authMethod: session?.method ?? null,
      email: session?.email ?? accountUser?.email ?? null,
      accountUser,
      emailAuthConfigured,
      googleAuthConfigured,
      loadingAccount,
      chainId,
      targetChainId: APP_CHAIN_ID,
      isWrongNetwork,
      mode,
      tierProfile: userDashboard?.tierProfile ?? null,
      userDashboard,
      isAdmin,
      loadingUser,
      walletConnectEnabled: WALLETCONNECT_ENABLED,
      connectInjected,
      connectWalletConnect,
      switchToAppChain,
      signInWithGoogle,
      signInWithEmail,
      refreshAccount,
      signOutAccount,
      disconnect,
      refreshUser,
      openAuthModal,
      getWalletClient,
      notify,
      contractsReady,
    }),
    [
      address,
      session?.method,
      session?.email,
      accountUser,
      emailAuthConfigured,
      googleAuthConfigured,
      loadingAccount,
      chainId,
      isWrongNetwork,
      mode,
      userDashboard,
      isAdmin,
      loadingUser,
      connectInjected,
      connectWalletConnect,
      switchToAppChain,
      signInWithGoogle,
      signInWithEmail,
      refreshAccount,
      signOutAccount,
      disconnect,
      refreshUser,
      openAuthModal,
      getWalletClient,
      notify,
      contractsReady,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      {/* Accessible toast notification region */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed bottom-20 right-4 z-50 flex w-[min(360px,calc(100vw-32px))] flex-col gap-2 md:bottom-4"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.tone === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex items-start justify-between gap-3 rounded-[10px] border px-4 py-3 text-sm font-medium ${
              toast.tone === "success"
                ? "border-[rgba(34,181,91,0.40)] bg-[#0F1318] text-[#F3F6F9]"
                : toast.tone === "error"
                  ? "border-[rgba(220,38,38,0.42)] bg-[#0F1318] text-[#F3F6F9]"
                  : "border-[rgba(255,255,255,0.14)] bg-[#151B22] text-[#F3F6F9]"
            }`}
          >
            <div className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className={`mt-1.5 inline-block h-2 w-2 shrink-0 rounded-full ${
                  toast.tone === "success"
                    ? "bg-[#22B55B]"
                    : toast.tone === "error"
                      ? "bg-[#DC2626]"
                      : "bg-[#38BDF8]"
                }`}
              />
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="shrink-0 rounded-md px-1 text-xs text-[#A5B4C8] hover:text-[#F3F6F9] focus-visible:outline-2 focus-visible:outline-[#E2E8F0]"
            >
              Close
            </button>
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
}

export function useKyroAuth(): KyroAuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useKyroAuth must be used inside <AuthProvider>.");
  }
  return ctx;
}
