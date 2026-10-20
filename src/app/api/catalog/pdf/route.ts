import { cookies } from "next/headers";
import { isLocale } from "@/lib/shared/i18n";
import { getRequestContext } from "@/server/auth/request-context";
import { SESSION_COOKIE } from "@/server/auth/tokens";
import { logger } from "@/server/logger";
import { catalogPdf } from "@/server/usecases/catalog-pdf";

// "Download PDF" of the catalog document: the same print page, rendered on the server (ADR-033).
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ctx = await getRequestContext();
  const q = new URL(req.url).searchParams;
  const raw = q.get("locale") ?? "";
  const locale = isLocale(raw) ? raw : "sq";
  const picked = q.getAll("p");
  const prices = q.get("prices") === "0" ? "0" : "1";
  const back = new URLSearchParams([...picked.map((p) => ["p", p]), ["prices", prices]]);
  try {
    const session = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
    const { pdf, fileName } = await catalogPdf(ctx, { locale, picked, prices, session });
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    });
  } catch (e) {
    logger.error("catalog pdf failed", { requestId: ctx.requestId, error: (e as Error).message });
    back.set("error", "pdf");
    // Relative: behind Caddy, req.url carries the internal address, not the LAN hostname.
    return new Response(null, {
      status: 303,
      headers: { Location: `/${locale}/catalog-print?${back}` },
    });
  }
}
