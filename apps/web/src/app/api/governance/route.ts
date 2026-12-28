import { NextRequest, NextResponse } from "next/server";
import { verifyMessage, type Address } from "viem";
import { z } from "zod";
import { getKyroStore } from "@/lib/db";
import { buildSuggestionMessage } from "@/lib/web3/governance-message";

export const dynamic = "force-dynamic";

const MAX_SIGNATURE_AGE_SEC = 10 * 60;

const suggestionSchema = z.object({
  ticker: z
    .string()
    .trim()
    .min(1)
    .max(8)
    .regex(/^[A-Za-z.]+$/, "Ticker must contain only letters"),
  company: z.string().trim().min(2).max(80),
  sector: z.string().trim().min(2).max(40),
  expectedReportDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format"),
  rationale: z.string().trim().min(10).max(400),
  submittedBy: z.string().regex(/^0x[0-9a-fA-F]{40}$/, "Invalid wallet address"),
  timestamp: z.number().int().positive(),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/, "Invalid signature"),
});

export async function GET() {
  try {
    const store = await getKyroStore();
    const [proposals, suggestions] = await Promise.all([
      store.getProposals(),
      store.getTickerSuggestions(),
    ]);

    return NextResponse.json({
      proposals,
      suggestions,
      storageMode: store.getStorageMode(),
      updatedAt: Math.floor(Date.now() / 1000),
    });
  } catch (error) {
    console.error("[api/governance GET]", error);
    return NextResponse.json(
      { error: "Failed to load governance data" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = suggestionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid ticker suggestion", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - parsed.data.timestamp) > MAX_SIGNATURE_AGE_SEC) {
      return NextResponse.json(
        { error: "Signature timestamp expired. Please sign again." },
        { status: 401 }
      );
    }

    const message = buildSuggestionMessage(parsed.data);
    let validSig = false;
    try {
      validSig = await verifyMessage({
        address: parsed.data.submittedBy as Address,
        message,
        signature: parsed.data.signature as `0x${string}`,
      });
    } catch {
      validSig = false;
    }

    if (!validSig) {
      return NextResponse.json(
        { error: "Invalid wallet signature for submitted address." },
        { status: 401 }
      );
    }

    const store = await getKyroStore();
    const profile = await store.getTierProfile(parsed.data.submittedBy);

    // Operator (Tier 3) or Apex (Tier 4) required to submit ticker suggestions
    if (profile.effectiveTier < 3) {
      return NextResponse.json(
        {
          error:
            "Operator (Tier 3) or Apex (Tier 4) required to submit ticker suggestions.",
          currentTier: profile.tierName,
          requiredTier: "Operator",
        },
        { status: 403 }
      );
    }

    const suggestion = await store.addTickerSuggestion({
      ticker: parsed.data.ticker.toUpperCase(),
      company: parsed.data.company,
      sector: parsed.data.sector,
      expectedReportDate: parsed.data.expectedReportDate,
      rationale: parsed.data.rationale,
      submittedBy: parsed.data.submittedBy,
      submitterTier: profile.effectiveTier,
      isGranted: profile.isGranted,
    });

    return NextResponse.json({ suggestion }, { status: 201 });
  } catch (error) {
    console.error("[api/governance POST]", error);
    return NextResponse.json(
      { error: "Failed to submit ticker suggestion" },
      { status: 500 }
    );
  }
}
