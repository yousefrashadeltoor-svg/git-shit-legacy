import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Polls GitHub's token endpoint for the device flow. Returns pending/error states as-is. */
export async function POST(request: Request) {
  let body: { clientId?: string; deviceCode?: string };
  try {
    body = (await request.json()) as { clientId?: string; deviceCode?: string };
  } catch {
    return NextResponse.json({ error: "invalid_request", error_description: "Invalid JSON body" }, { status: 400 });
  }

  const clientId = body.clientId || process.env.GITHUB_DEVICE_CLIENT_ID || process.env.GITHUB_OAUTH_CLIENT_ID || "";
  if (!clientId || !body.deviceCode) {
    return NextResponse.json({ error: "missing_parameters", error_description: "client_id and device_code are required" }, { status: 400 });
  }

  const form = new URLSearchParams({
    client_id: clientId,
    device_code: body.deviceCode,
    grant_type: "urn:ietf:params:oauth:grant-type:device_code",
  });

  try {
    const response = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      cache: "no-store",
    });
    const data: unknown = await response.json();
    // GitHub answers 200 even for "authorization_pending"; pass the payload through.
    return NextResponse.json(data, { status: 200 });
  } catch {
    return NextResponse.json({ error: "network_error", error_description: "Could not reach github.com" }, { status: 502 });
  }
}
