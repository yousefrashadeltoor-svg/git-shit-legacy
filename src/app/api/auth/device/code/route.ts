import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Starts the GitHub Device Flow (no client secret needed). */
export async function POST(request: Request) {
  let body: { clientId?: string; scope?: string };
  try {
    body = (await request.json()) as { clientId?: string; scope?: string };
  } catch {
    return NextResponse.json({ error: "invalid_request", error_description: "Invalid JSON body" }, { status: 400 });
  }

  const clientId = body.clientId || process.env.GITHUB_DEVICE_CLIENT_ID || process.env.GITHUB_OAUTH_CLIENT_ID || "";
  if (!clientId) {
    return NextResponse.json(
      {
        error: "missing_client_id",
        error_description:
          "A GitHub OAuth app client ID is required for the device flow. Create one at github.com/settings/developers, enable Device Flow, then paste the client ID here.",
      },
      { status: 400 },
    );
  }

  const form = new URLSearchParams({
    client_id: clientId,
    scope: body.scope ?? "repo read:user user notifications",
  });

  try {
    const response = await fetch("https://github.com/login/device/code", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      cache: "no-store",
    });
    const data: unknown = await response.json();
    return NextResponse.json(data, { status: response.ok ? 200 : 400 });
  } catch {
    return NextResponse.json({ error: "network_error", error_description: "Could not reach github.com" }, { status: 502 });
  }
}
