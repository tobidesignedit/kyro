import { DEFAULT_CHAIN_ID, getChainById } from "@kyro/shared";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function resolveUpstreamRpc(): string | null {
  const configured = process.env.NEXT_PUBLIC_RPC_URL?.trim();
  if (configured) return configured;
  const rawChainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? DEFAULT_CHAIN_ID);
  if (rawChainId === 31337) return "http://127.0.0.1:8545";
  return getChainById(rawChainId)?.rpcUrls.default.http[0] ?? null;
}

export async function POST(req: NextRequest) {
  const upstream = resolveUpstreamRpc();
  if (!upstream) {
    return NextResponse.json(
      { error: "No RPC upstream configured." },
      { status: 503 }
    );
  }

  let body: string;
  try {
    body = await req.text();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    const res = await fetch(upstream, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      cache: "no-store",
    });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { "content-type": "application/json" },
    });
  } catch {
    return NextResponse.json(
      { error: "Upstream RPC unreachable" },
      { status: 502 }
    );
  }
}
