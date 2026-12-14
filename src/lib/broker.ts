/** Copy-paste Cloudflare Worker that brokers the two GitHub endpoints which
 *  refuse browser CORS calls (device flow + OAuth code exchange). */
export const BROKER_WORKER_CODE = `// Git Shit broker — deploy as a Cloudflare Worker.
// Variables to add in the Worker settings:
//   GITHUB_CLIENT_ID      = your OAuth App client id
//   GITHUB_CLIENT_SECRET  = your OAuth App client secret (only used by /oauth/token)
// Optional: ALLOWED_ORIGIN = https://your-name.github.io

const FORM = { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" };

export default {
  async fetch(request, env) {
    const origin = env.ALLOWED_ORIGIN || "*";
    const cors = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "content-type",
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const json = (body, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

    const { pathname } = new URL(request.url);
    try {
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
      const body = await request.json();

      if (pathname === "/device/code") {
        const res = await fetch("https://github.com/login/device/code", {
          method: "POST",
          headers: FORM,
          body: new URLSearchParams({
            client_id: body.client_id || env.GITHUB_CLIENT_ID,
            scope: body.scope || "repo notifications read:user",
          }),
        });
        return json(await res.json(), res.status);
      }

      if (pathname === "/device/token") {
        const res = await fetch("https://github.com/login/oauth/access_token", {
          method: "POST",
          headers: FORM,
          body: new URLSearchParams({
            client_id: body.client_id || env.GITHUB_CLIENT_ID,
            device_code: body.device_code,
            grant_type: "urn:ietf:params:oauth:grant-type:device_code",
          }),
        });
        return json(await res.json(), res.status);
      }

      if (pathname === "/oauth/token") {
        const params = new URLSearchParams({
          client_id: body.client_id || env.GITHUB_CLIENT_ID,
          code: body.code,
          redirect_uri: body.redirect_uri,
        });
        if (env.GITHUB_CLIENT_SECRET) params.set("client_secret", env.GITHUB_CLIENT_SECRET);
        if (body.code_verifier) params.set("code_verifier", body.code_verifier);
        const res = await fetch("https://github.com/login/oauth/access_token", {
          method: "POST",
          headers: FORM,
          body: params,
        });
        return json(await res.json(), res.status);
      }

      return json({ error: "not_found" }, 404);
    } catch (error) {
      return json({ error: "broker_error", error_description: String(error) }, 500);
    }
  },
};
`;
