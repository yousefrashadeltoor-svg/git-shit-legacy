import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface Payload {
  code?: string;
  clientId?: string;
  clientSecret?: string;
  redirectUri?: string;
}

/**
 * OAuth Web Flow token exchange. GitHub's token endpoint has no CORS headers, so the
 * browser posts the authorization code here and the request is forwarded server-side.
 * Nothing is persisted: the access token is returned straight to the browser.
 */
export async function POST(request: Request) {
  let body: Payload;
  try {
    body = (await request.json()) as Payload;
  } catch {
    return NextResponse.json({ error: "invalid_request", error_description: "Invalid JSON body" }, { status: 400 });
  }

  const clientId = body.clientId || process.env.GITHUB_OAUTH_CLIENT_ID || "";
  const clientSecret = body.clientSecret || process.env.GITHUB_OAUTH_CLIENT_SECRET || "";

  if (!body.code || !clientId || !clientSecret) {
    return NextResponse.json(
      {
        error: "missing_parameters",
        error_description:
          "code, client_id and client_secret are required. Add your GitHub OAuth app credentials in the form or configure GITHUB_OAUTH_CLIENT_ID / GITHUB_OAUTH_CLIENT_SECRET on the server.",
      },
      { status: 400 },
    );
  }

  const form = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code: body.code,
    ...(body.redirectUri ? { redirect_uri: body.redirectUri } : {}),
  });

  try {
    const response = await fetch("https://github.com/login/oauth/access_token", {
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
