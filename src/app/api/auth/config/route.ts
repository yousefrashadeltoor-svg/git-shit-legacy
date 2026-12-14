import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Tells the browser which OAuth apps are pre-configured on the server (if any). */
export async function GET() {
  return NextResponse.json({
    oauthClientId: process.env.GITHUB_OAUTH_CLIENT_ID ?? "",
    deviceClientId: process.env.GITHUB_DEVICE_CLIENT_ID ?? process.env.GITHUB_OAUTH_CLIENT_ID ?? "",
    hasSecret: Boolean(process.env.GITHUB_OAUTH_CLIENT_SECRET),
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  });
}
