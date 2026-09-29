import { getDb } from "@/server/db";
import { EXPECTED_TRIGGERS } from "@/server/db/invariants";
import { jsonError } from "@/server/http";

// Liveness/readiness for the local machine (Caddy only exposes the app on the LAN).
// Reveals no data: only whether the database answers and all invariant triggers exist.
export const dynamic = "force-dynamic";

export function GET() {
  try {
    const sqlite = getDb().$client;
    sqlite.prepare("SELECT 1").get();
    const present = new Set(
      (
        sqlite.prepare("SELECT name FROM sqlite_master WHERE type='trigger'").all() as {
          name: string;
        }[]
      ).map((r) => r.name),
    );
    const invariantsOk = EXPECTED_TRIGGERS.every((t) => present.has(t));
    return Response.json(
      {
        status: invariantsOk ? "ok" : "degraded",
        database: "ok",
        invariants: invariantsOk ? "ok" : "missing",
      },
      { status: invariantsOk ? 200 : 503, headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return jsonError(e);
  }
}
