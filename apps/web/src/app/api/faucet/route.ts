import { localAnvil, type FaucetResponseDTO } from "@kyro/shared";
import { NextRequest, NextResponse } from "next/server";
import {
  createPublicClient,
  createWalletClient,
  http,
  parseAbi,
  parseEther,
  parseUnits,
  type Address,
} from "viem";
import { z } from "zod";

export const dynamic = "force-dynamic";

const faucetSchema = z.object({
  address: z.string().regex(/^0x[0-9a-fA-F]{40}$/, "Invalid wallet address"),
});

const CREDIT = {
  eth: 1,
  usdc: 5_000,
  usdt: 2_500,
  kyro: 25_000,
} as const;

const MINT_ABI = parseAbi([
  "function faucet(address to, uint256 amount)",
  "function mint(address to, uint256 amount)",
  "function transfer(address to, uint256 amount) returns (bool)",
]);

function isLoopbackRpc(rpcUrl: string): boolean {
  try {
    const u = new URL(rpcUrl);
    return u.hostname === "127.0.0.1" || u.hostname === "localhost";
  } catch {
    return false;
  }
}

async function loadLocalTokenAddresses(): Promise<{
  usdc?: Address;
  usdt?: Address;
  kyro?: Address;
}> {
  try {
    const sharedMod = (await import("@kyro/shared")) as Record<string, unknown>;
    const raw = (sharedMod.kyroDeployments ??
      sharedMod.DEPLOYMENTS ??
      sharedMod.deployments ??
      {}) as Record<string, Record<string, string>>;
    const map = raw["31337"] ?? {};
    const pick = (...keys: string[]): Address | undefined => {
      for (const k of keys) {
        const val = map[k];
        if (typeof val === "string" && /^0x[0-9a-fA-F]{40}$/.test(val)) {
          return val as Address;
        }
      }
      return undefined;
    };
    return {
      usdc: pick("mockUsdc", "usdc", "USDC", "MockUSDC"),
      usdt: pick("mockUsdt", "usdt", "USDT", "MockUSDT"),
      kyro: pick("kyroToken", "kyro", "KYRO", "KyroToken"),
    };
  } catch {
    return {};
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = faucetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid wallet address", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const target = parsed.data.address as Address;
    const chainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 46630);
    const rpcUrl =
      process.env.NEXT_PUBLIC_RPC_URL?.trim() ||
      (chainId === 31337 ? "http://127.0.0.1:8545" : "");

    if (process.env.VERCEL || chainId !== 31337 || !rpcUrl || !isLoopbackRpc(rpcUrl)) {
      return NextResponse.json(
        {
          ok: false,
          mode: "disabled",
          error:
            "In-app faucet is disabled outside local Anvil (chain 31337). Use the official Robinhood Chain faucet or bridge.",
        },
        { status: 403 }
      );
    }

    const transport = http(rpcUrl, { timeout: 3_000 });
    const publicClient = createPublicClient({ chain: localAnvil, transport });
    const walletClient = createWalletClient({ chain: localAnvil, transport });

    let accounts: Address[] = [];
    try {
      await publicClient.getBlockNumber();
      accounts = await walletClient.getAddresses();
    } catch {
      return NextResponse.json(
        {
          ok: false,
          mode: "unavailable",
          error: "Local Anvil RPC is not reachable on chain 31337.",
        },
        { status: 503 }
      );
    }

    const sender = accounts[0];
    if (!sender) {
      return NextResponse.json(
        {
          ok: false,
          mode: "unavailable",
          error: "No unlocked Anvil faucet account available.",
        },
        { status: 503 }
      );
    }

    const txHashes: string[] = [];

    const ethTx = await walletClient.sendTransaction({
      account: sender,
      to: target,
      value: parseEther(String(CREDIT.eth)),
      chain: localAnvil,
    });
    txHashes.push(ethTx);

    const tokens = await loadLocalTokenAddresses();
    const mintSpecs: Array<{
      token?: Address;
      amount: bigint;
      fn: "faucet" | "mint" | "transfer";
    }> = [
      { token: tokens.usdc, amount: parseUnits(String(CREDIT.usdc), 6), fn: "faucet" },
      { token: tokens.usdt, amount: parseUnits(String(CREDIT.usdt), 6), fn: "faucet" },
      { token: tokens.kyro, amount: parseUnits(String(CREDIT.kyro), 18), fn: "transfer" },
    ];

    for (const spec of mintSpecs) {
      if (!spec.token) continue;
      const attempts: Array<"faucet" | "mint" | "transfer"> =
        spec.fn === "transfer"
          ? ["transfer", "faucet", "mint"]
          : [spec.fn, spec.fn === "faucet" ? "mint" : "faucet"];
      for (const fn of attempts) {
        try {
          const hash = await walletClient.writeContract({
            account: sender,
            address: spec.token,
            abi: MINT_ABI,
            functionName: fn,
            args: [target, spec.amount],
            chain: localAnvil,
          });
          txHashes.push(hash);
          break;
        } catch {
          // Try next compatible method on mock/fixed-supply token
        }
      }
    }

    const response: FaucetResponseDTO = {
      ok: true,
      mode: "live",
      address: target.toLowerCase(),
      credited: { ...CREDIT },
      txHashes,
      message:
        txHashes.length > 1
          ? `Sent 1 ETH and minted local mock USDC, USDT, and KYRO on Anvil (${txHashes.length} txs).`
          : "Sent 1 ETH on local Anvil (token contracts not yet exported).",
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error("[api/faucet]", error);
    return NextResponse.json(
      { ok: false, mode: "unavailable", error: "Faucet RPC error." },
      { status: 503 }
    );
  }
}
