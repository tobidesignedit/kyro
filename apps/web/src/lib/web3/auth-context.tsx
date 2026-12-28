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
  DEMO_USER_ADDRESS,
  getActiveDeployment,
  getAddChainParams,
  getAdminAddress,
  getRpcUrlForChain,
  isLoopbackRpcUrl,
} from "./wagmi-config";

export interface DemoBalancesState {
  eth: number;
  usdc: number;
  usdt: number;
  kyro: number;
}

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
  chainId: number;
  mode: "live" | "preview";
  tierProfile: TierProfileDTO | null;
  userDashboard: UserDashboardDTO | null;
  isAdmin: boolean;
  loadingUser: boolean;
  connectInjected: () => Promise<void>;
  signInWithGoogle: (email?: string) => Promise<void>;
  signInWithEmail: (email: string) => Promise<void>;
  switchDemoAccount: (role: "user" | "whale" | "admin") => Promise<void>;
  disconnect: () => void;
  refreshUser: () => Promise<void>;
  openAuthModal: () => void;
  getWalletClient: () => Promise<any | null>;
  notify: (message: string, tone?: "success" | "error" | "info") => void;
  demoBalancesOverride: DemoBalancesState | null;
  updateDemoBalances: (delta: Partial<DemoBalancesState>) => void;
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
  const [demoBalancesOverride, setDemoBalancesOverride] =
    useState<DemoBalancesState | null>(null);
  const [toasts, setToasts] = useState<KyroToast[]>([]);
  const localModalListeners = useRef<Set<() => void>>(new Set());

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

  useEffect(() => {
    const stored = loadStoredSession();
    if (stored) {
      setSession(stored);
    }
    setHydrated(true);
  }, []);

  const chainId = session?.chainId ?? APP_CHAIN_ID;
  const address = session?.address ?? null;
  const contractsReady = useMemo(
    () => Boolean(getActiveDeployment(chainId) || getActiveDeployment(APP_CHAIN_ID)),
    [chainId]
  );

  const mode: "live" | "preview" = useMemo(() => {
    if (userDashboard?.mode === "live" && contractsReady && APP_RPC_URL) {
      return "live";
    }
    if (APP_RPC_URL && contractsReady) return "live";
    return "preview";
  }, [contractsReady, userDashboard?.mode]);

  const isAdmin = useMemo(() => {
    if (!address) return false;
    if (session?.method === "demo" && session.demoRole === "admin") return true;
    const normalized = address.toLowerCase();
    return (
      normalized === getAdminAddress() ||
      normalized === ANVIL_ACCOUNTS.admin.toLowerCase()
    );
  }, [address, session?.demoRole, session?.method]);

  const fetchUserDashboard = useCallback(
    async (targetAddress: `0x${string}`) => {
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
        setDemoBalancesOverride((prev) =>
          prev
            ? prev
            : {
                eth: data.balances.eth,
                usdc: data.balances.usdc,
                usdt: data.balances.usdt,
                kyro: data.balances.kyro,
              }
        );
      } catch {
        setUserDashboard(null);
      } finally {
        setLoadingUser(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!hydrated) return;
    if (!address) {
      setUserDashboard(null);
      setDemoBalancesOverride(null);
      return;
    }
    void fetchUserDashboard(address);
  }, [address, hydrated, fetchUserDashboard]);

  // Listen to EIP-1193 account / chain changes when connected via injected wallet
  useEffect(() => {
    if (session?.method !== "wallet") return;
    const provider = getInjectedProvider();
    if (!provider?.on) return;

    const handleAccountsChanged = (accounts: unknown) => {
      const list = Array.isArray(accounts) ? accounts : [];
      const first = typeof list[0] === "string" ? list[0] : null;
      if (!first || !/^0x[0-9a-fA-F]{40}$/.test(first)) {
        clearStoredSession();
        setSession(null);
        setDemoBalancesOverride(null);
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
  }, [session?.method]);

  const requestFaucetIfNew = useCallback(
    async (targetAddress: `0x${string}`, silent = false) => {
      try {
        const res = await fetch("/api/faucet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ address: targetAddress }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as FaucetResponseDTO;
        if (data.ok && !silent) {
          notify(
            data.mode === "live"
              ? `Funded with ${data.credited.usdc.toLocaleString()} USDC, ${data.credited.kyro.toLocaleString()} KYRO, and ${data.credited.eth} ETH.`
              : `Demo wallet ready with ${data.credited.usdc.toLocaleString()} USDC and ${data.credited.kyro.toLocaleString()} KYRO.`,
            "success"
          );
        }
      } catch {
        // Non-blocking
      }
    },
    [notify]
  );

  const connectInjected = useCallback(async () => {
    const provider = getInjectedProvider();
    if (!provider) {
      notify(
        "No browser wallet detected. Install MetaMask or Rabby, or continue with Google/Email.",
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
        // Proceed with reported chain ID
      }

      const next: StoredAuthSession = {
        version: 1,
        method: "wallet",
        address: account as `0x${string}`,
        email: null,
        chainId: activeChainId,
        createdAt: Date.now(),
      };
      saveStoredSession(next);
      setDemoBalancesOverride(null);
      setSession(next);
      notify("Wallet connected.", "success");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to connect wallet.";
      notify(message.slice(0, 120), "error");
    }
  }, [notify]);

  const signInWithGoogle = useCallback(
    async (email?: string) => {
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
        funded: true,
        createdAt: Date.now(),
      };
      saveStoredSession(next);
      setDemoBalancesOverride(null);
      setSession(next);
      if (shouldFund) {
        await requestFaucetIfNew(account.address, true);
      }
      notify(`Signed in with Google as ${cleanEmail}.`, "success");
    },
    [notify, requestFaucetIfNew]
  );

  const signInWithEmail = useCallback(
    async (email: string) => {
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
        funded: true,
        createdAt: Date.now(),
      };
      saveStoredSession(next);
      setDemoBalancesOverride(null);
      setSession(next);
      if (shouldFund) {
        await requestFaucetIfNew(account.address, true);
      }
      notify(`Signed in as ${cleanEmail}.`, "success");
    },
    [notify, requestFaucetIfNew]
  );

  const switchDemoAccount = useCallback(
    async (role: "user" | "whale" | "admin") => {
      const isLocalLive = Boolean(APP_RPC_URL) && APP_CHAIN_ID === 31337;
      let targetAddress: `0x${string}`;
      if (role === "admin") {
        targetAddress = ANVIL_ACCOUNTS.admin;
      } else if (role === "whale") {
        targetAddress = ANVIL_ACCOUNTS.whale;
      } else {
        targetAddress = isLocalLive ? ANVIL_ACCOUNTS.user : DEMO_USER_ADDRESS;
      }

      const next: StoredAuthSession = {
        version: 1,
        method: "demo",
        address: targetAddress,
        email:
          role === "admin"
            ? "admin@kyro.local"
            : role === "whale"
              ? "whale@kyro.local"
              : "operator@kyro.local",
        demoRole: role,
        chainId: APP_CHAIN_ID,
        funded: true,
        createdAt: Date.now(),
      };
      saveStoredSession(next);
      setDemoBalancesOverride(null);
      setSession(next);
      const roleLabel =
        role === "admin"
          ? "Team Admin"
          : role === "whale"
            ? "Whale · Runner"
            : "Demo User · Operator";
      notify(`Switched to ${roleLabel}.`, "info");
    },
    [notify]
  );

  const disconnect = useCallback(() => {
    clearStoredSession();
    setSession(null);
    setUserDashboard(null);
    setDemoBalancesOverride(null);
    notify("Signed out.", "info");
  }, [notify]);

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
      const provider = getInjectedProvider();
      if (!provider) return null;
      return createWalletClient({
        account: session.address,
        chain,
        transport: custom(provider),
      });
    }

    const rpcUrl = getRpcUrlForChain(chain.id);
    if (!rpcUrl) return null;

    if (session.method === "google" || session.method === "email") {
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

    // Demo account on local Anvil uses unlocked Anvil RPC accounts
    if (session.method === "demo" && isLoopbackRpcUrl(rpcUrl)) {
      return createWalletClient({
        account: session.address,
        chain,
        transport: http(rpcUrl),
      });
    }

    return null;
  }, [session]);

  const updateDemoBalances = useCallback(
    (delta: Partial<DemoBalancesState>) => {
      setDemoBalancesOverride((prev) => {
        const base: DemoBalancesState = prev ?? {
          eth: userDashboard?.balances.eth ?? 1,
          usdc: userDashboard?.balances.usdc ?? 5000,
          usdt: userDashboard?.balances.usdt ?? 2500,
          kyro: userDashboard?.balances.kyro ?? 25000,
        };
        return {
          eth: Math.max(0, +(base.eth + (delta.eth ?? 0)).toFixed(6)),
          usdc: Math.max(0, +(base.usdc + (delta.usdc ?? 0)).toFixed(2)),
          usdt: Math.max(0, +(base.usdt + (delta.usdt ?? 0)).toFixed(2)),
          kyro: Math.max(0, +(base.kyro + (delta.kyro ?? 0)).toFixed(2)),
        };
      });
    },
    [userDashboard?.balances]
  );

  const value = useMemo<KyroAuthContextValue>(
    () => ({
      address,
      isConnected: Boolean(address),
      authMethod: session?.method ?? null,
      email: session?.email ?? null,
      chainId,
      mode,
      tierProfile: userDashboard?.tierProfile ?? null,
      userDashboard,
      isAdmin,
      loadingUser,
      connectInjected,
      signInWithGoogle,
      signInWithEmail,
      switchDemoAccount,
      disconnect,
      refreshUser,
      openAuthModal,
      getWalletClient,
      notify,
      demoBalancesOverride,
      updateDemoBalances,
      contractsReady,
    }),
    [
      address,
      session?.method,
      session?.email,
      chainId,
      mode,
      userDashboard,
      isAdmin,
      loadingUser,
      connectInjected,
      signInWithGoogle,
      signInWithEmail,
      switchDemoAccount,
      disconnect,
      refreshUser,
      openAuthModal,
      getWalletClient,
      notify,
      demoBalancesOverride,
      updateDemoBalances,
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
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[min(360px,calc(100vw-32px))] flex-col gap-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.tone === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex items-start justify-between gap-3 rounded-[10px] border px-4 py-3 text-sm font-medium ${
              toast.tone === "success"
                ? "border-[rgba(34,181,91,0.40)] bg-[#0F1318] text-[#F3F6F9]"
                : toast.tone === "error"
                  ? "border-[rgba(224,82,133,0.42)] bg-[#0F1318] text-[#F3F6F9]"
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
                      ? "bg-[#E05285]"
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
