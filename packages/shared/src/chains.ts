import { defineChain } from "viem";

/**
 * Robinhood Chain Testnet (Arbitrum Orbit L2).
 * Chain ID: 46630. Gas token: ETH (18 decimals).
 */
export const robinhoodTestnet = defineChain({
  id: 46630,
  name: "Robinhood Chain Testnet",
  nativeCurrency: {
    name: "Ether",
    symbol: "ETH",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: ["https://rpc.testnet.chain.robinhood.com/rpc"],
    },
    public: {
      http: ["https://rpc.testnet.chain.robinhood.com/rpc"],
    },
  },
  blockExplorers: {
    default: {
      name: "Robinhood Chain Testnet Explorer",
      url: "https://explorer.testnet.chain.robinhood.com",
    },
  },
  testnet: true,
});

/**
 * Robinhood Chain Mainnet (Arbitrum Orbit L2).
 * Chain ID: 4663. Gas token: ETH (18 decimals).
 */
export const robinhoodMainnet = defineChain({
  id: 4663,
  name: "Robinhood Chain",
  nativeCurrency: {
    name: "Ether",
    symbol: "ETH",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: ["https://rpc.mainnet.chain.robinhood.com"],
    },
    public: {
      http: ["https://rpc.mainnet.chain.robinhood.com"],
    },
  },
  blockExplorers: {
    default: {
      name: "Robinhood Chain Blockscout",
      url: "https://robinhoodchain.blockscout.com",
    },
  },
  testnet: false,
});

/**
 * Local Foundry Anvil development node.
 * Chain ID: 31337. Gas token: ETH (18 decimals).
 */
export const localAnvil = defineChain({
  id: 31337,
  name: "Local Anvil",
  nativeCurrency: {
    name: "Ether",
    symbol: "ETH",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: ["http://127.0.0.1:8545"],
    },
    public: {
      http: ["http://127.0.0.1:8545"],
    },
  },
  testnet: true,
});

export const SUPPORTED_CHAINS = [
  robinhoodTestnet,
  robinhoodMainnet,
  localAnvil,
] as const;

export type SupportedChain = (typeof SUPPORTED_CHAINS)[number];
export type SupportedChainId = SupportedChain["id"];

export const DEFAULT_CHAIN_ID: SupportedChainId = robinhoodTestnet.id;

/**
 * Looks up a supported chain definition by numeric chain ID.
 */
export function getChainById(id: number): SupportedChain | undefined {
  return SUPPORTED_CHAINS.find((chain) => chain.id === id);
}

/**
 * Returns the block explorer transaction URL for a chain when available.
 */
export function getExplorerTxUrl(
  chainId: number,
  txHash: string
): string | null {
  const chain = getChainById(chainId);
  const baseUrl = chain?.blockExplorers?.default?.url;
  if (!baseUrl) return null;
  return `${baseUrl}/tx/${txHash}`;
}

/**
 * Returns the block explorer address URL for a chain when available.
 */
export function getExplorerAddressUrl(
  chainId: number,
  address: string
): string | null {
  const chain = getChainById(chainId);
  const baseUrl = chain?.blockExplorers?.default?.url;
  if (!baseUrl) return null;
  return `${baseUrl}/address/${address}`;
}
