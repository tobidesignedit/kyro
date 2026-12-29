import { NextResponse } from "next/server";
import { isAuthDatabaseConfigured } from "@/lib/auth/db";
import {
  getGoogleOAuthConfig,
  getSessionUser,
  isAuthSecretConfigured,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const emailAuthConfigured = isAuthDatabaseConfigured();
  const google = getGoogleOAuthConfig(request.url);
  const user = await getSessionUser();

  return NextResponse.json(
    {
      authenticated: Boolean(user),
      user,
      emailAuthConfigured,
      googleConfigured: google.configured && emailAuthConfigured && isAuthSecretConfigured(),
      googleRedirectUri: google.redirectUri,
    },
    { status: 200 }
  );
}
