import { keccak256, toBytes } from "viem";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";

export type EmbeddedAuthMethod = "google" | "email";

export interface StoredAuthSession {
  version: 1;
  method: "wallet" | "google" | "email" | "demo";
  connector?: "injected" | "walletconnect";
  address: `0x${string}`;
  email: string | null;
  demoRole?: "user" | "whale" | "admin";
  chainId: number;
  funded?: boolean;
  createdAt: number;
}

const AUTH_STORAGE_KEY = "kyro.auth.v1";
const DEVICE_SALT_KEY = "kyro.device_salt.v1";

function getDeviceSalt(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    const existing = window.localStorage.getItem(DEVICE_SALT_KEY);
    if (existing && existing.length >= 16) return existing;
    const bytes = new Uint8Array(16);
    if (window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    const salt = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    window.localStorage.setItem(DEVICE_SALT_KEY, salt);
    return salt;
  } catch {
    return "fallback-local-salt-v1";
  }
}

export function deriveEmbeddedPrivateKey(
  method: EmbeddedAuthMethod,
  email: string
): `0x${string}` {
  const normalized = email.trim().toLowerCase() || `${method}-guest@kyro.local`;
  const salt = getDeviceSalt();
  return keccak256(toBytes(`kyro:embedded:v1:${method}:${normalized}:${salt}`));
}

export function getEmbeddedAccount(
  method: EmbeddedAuthMethod,
  email: string
): PrivateKeyAccount {
  const pk = deriveEmbeddedPrivateKey(method, email);
  return privateKeyToAccount(pk);
}

export function loadStoredSession(): StoredAuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (
      parsed.version !== 1 ||
      !parsed.address ||
      !/^0x[0-9a-fA-F]{40}$/.test(parsed.address) ||
      !parsed.method
    ) {
      return null;
    }
    return {
      version: 1,
      method: parsed.method,
      connector:
        parsed.connector === "walletconnect" || parsed.connector === "injected"
          ? parsed.connector
          : undefined,
      address: parsed.address as `0x${string}`,
      email: parsed.email ?? null,
      demoRole: parsed.demoRole,
      chainId: typeof parsed.chainId === "number" ? parsed.chainId : 46630,
      funded: Boolean(parsed.funded),
      createdAt: typeof parsed.createdAt === "number" ? parsed.createdAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StoredAuthSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage quota or privacy mode fallback — ignore silently
  }
}

export function clearStoredSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
