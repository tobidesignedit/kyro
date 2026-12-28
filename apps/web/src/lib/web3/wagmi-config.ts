import {
  DEFAULT_CHAIN_ID,
  getChainById,
  localAnvil,
  robinhoodMainnet,
  robinhoodTestnet,
  type KyroDeploymentAddresses,
  type SupportedChain,
} from "@kyro/shared";
import { createPublicClient, http } from "viem";
import { createConfig, http as wagmiHttp, injected } from "wagmi";
import { walletConnect } from "wagmi/connectors";
import { resolveDeploymentAddresses } from "./deployments";

export const ANVIL_ACCOUNTS = {
  admin: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266" as `0x${string}`,
  user: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" as `0x${string}`,
  whale: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" as `0x${string}`,
} as const;

export const APP_CHAIN_ID: number = (() => {
  const parsed = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? "");
  if (Number.isFinite(parsed) && getChainById(parsed)) return parsed;
  if (process.env.NEXT_PUBLIC_RPC_URL?.includes("127.0.0.1")) return 31337;
  if (process.env.NEXT_PUBLIC_RPC_URL?.includes("localhost")) return 31337;
  return DEFAULT_CHAIN_ID;
})();

export const APP_RPC_URL: string =
  process.env.NEXT_PUBLIC_RPC_URL?.trim() ||
  getChainById(APP_CHAIN_ID)?.rpcUrls.default.http[0] ||
  "";

export const SITE_URL: string =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://kyro-one-bice.vercel.app";

export const WALLETCONNECT_PROJECT_ID: string =
  process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim() || "";
export const WALLETCONNECT_ENABLED: boolean = Boolean(WALLETCONNECT_PROJECT_ID);

export const DEMO_SWITCHER_ENABLED: boolean = false;
export const LOCAL_EMBEDDED_AUTH_ENABLED: boolean =
  process.env.NEXT_PUBLIC_ENABLE_LOCAL_EMBEDDED_AUTH === "true";

export const APP_CHAIN: SupportedChain =
  getChainById(APP_CHAIN_ID) ?? robinhoodTestnet;

export function getActiveDeployment(
  chainId: number = APP_CHAIN_ID
): KyroDeploymentAddresses | undefined {
  return resolveDeploymentAddresses(chainId);
}

export function isLoopbackRpcUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  } catch {
    return false;
  }
}

export function getRpcUrlForChain(chainId: number): string {
  const raw =
    chainId === APP_CHAIN_ID && APP_RPC_URL
      ? APP_RPC_URL
      : (getChainById(chainId)?.rpcUrls.default.http[0] ?? "http://127.0.0.1:8545");
  if (typeof window !== "undefined" && isLoopbackRpcUrl(raw)) {
    return `${window.location.origin}/api/rpc`;
  }
  return raw;
}

export function createKyroPublicClient(chainId: number = APP_CHAIN_ID) {
  const chain = getChainById(chainId) ?? APP_CHAIN;
  const rpcUrl = getRpcUrlForChain(chain.id);
  return createPublicClient({
    chain,
    transport: http(rpcUrl, { timeout: 6_000 }),
  });
}

const wagmiConnectors = [injected()];
if (typeof window !== "undefined" && WALLETCONNECT_ENABLED) {
  wagmiConnectors.push(
    walletConnect({
      projectId: WALLETCONNECT_PROJECT_ID,
      showQrModal: true,
      metadata: {
        name: "kyro",
        description:
          "On-chain parimutuel earnings prediction market on Robinhood Chain",
        url: SITE_URL,
        icons: [`${SITE_URL}/favicon.svg`],
      },
    }) as unknown as ReturnType<typeof injected>
  );
}

export const wagmiConfig = createConfig({
  chains: [robinhoodTestnet, robinhoodMainnet, localAnvil],
  connectors: wagmiConnectors,
  ssr: true,
  transports: {
    [robinhoodTestnet.id]: wagmiHttp(
      APP_CHAIN_ID === robinhoodTestnet.id && APP_RPC_URL
        ? APP_RPC_URL
        : robinhoodTestnet.rpcUrls.default.http[0]
    ),
    [robinhoodMainnet.id]: wagmiHttp(
      APP_CHAIN_ID === robinhoodMainnet.id && APP_RPC_URL
        ? APP_RPC_URL
        : robinhoodMainnet.rpcUrls.default.http[0]
    ),
    [localAnvil.id]: wagmiHttp(
      typeof window !== "undefined"
        ? `${window.location.origin}/api/rpc`
        : APP_CHAIN_ID === localAnvil.id && APP_RPC_URL
          ? APP_RPC_URL
          : localAnvil.rpcUrls.default.http[0]
    ),
  },
});

export function getAdminAddress(): `0x${string}` {
  const envAdmin = process.env.NEXT_PUBLIC_ADMIN_ADDRESS?.trim();
  if (envAdmin && /^0x[0-9a-fA-F]{40}$/.test(envAdmin)) {
    return envAdmin.toLowerCase() as `0x${string}`;
  }
  return ANVIL_ACCOUNTS.admin.toLowerCase() as `0x${string}`;
}

export function getAddChainParams(chainId: number = APP_CHAIN_ID) {
  const chain = getChainById(chainId) ?? robinhoodTestnet;
  return {
    chainId: `0x${chain.id.toString(16)}`,
    chainName: chain.name,
    nativeCurrency: chain.nativeCurrency,
    rpcUrls: [...chain.rpcUrls.default.http],
    blockExplorerUrls: chain.blockExplorers?.default?.url
      ? [chain.blockExplorers.default.url]
      : undefined,
  };
}
