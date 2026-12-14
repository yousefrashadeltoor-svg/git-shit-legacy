/**
 * Git Shit has no backend: every GitHub call happens directly in the browser
 * with the token the user owns, and nothing is stored on a server.
 *
 * This route exists only so the hosting platform has something to probe.
 * It is fully static (no database, no secrets, no per-request work).
 */
export const dynamic = "force-static";

export async function GET() {
  return Response.json({
    ok: true,
    app: "Git Shit",
    mode: "client-side",
  });
}
