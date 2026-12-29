import { NextResponse } from "next/server";
import { destroyCurrentSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function POST() {
  await destroyCurrentSession();
  return NextResponse.json({ ok: true }, { status: 200 });
}
