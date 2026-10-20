import { authorize } from "../auth/permissions";
import { SESSION_COOKIE } from "../auth/tokens";
import type { Context } from "../context";
import { renderPdf } from "../pdf/render";

const ITEM = /^[a-z]+\/[a-z0-9-]+$/;

/** The catalog document as a PDF file (ADR-033). The print page itself authorizes every product. */
export async function catalogPdf(
  ctx: Context,
  input: { locale: string; picked: string[]; prices: "0" | "1"; session: string },
) {
  authorize(ctx, "products.view");
  const picked = input.picked.filter((p) => ITEM.test(p)).slice(0, 120);
  const query = new URLSearchParams([...picked.map((p) => ["p", p]), ["prices", input.prices]]);
  const path = `/${input.locale}/catalog-print`;
  const pdf = await renderPdf({
    url: `${ctx.config.pdf.renderUrl}${path}?${query}`,
    cookie: `${SESSION_COOKIE}=${input.session}`,
    channel: ctx.config.pdf.browserChannel,
    expectPath: path,
  });
  const day = new Date().toISOString().slice(0, 10);
  return { pdf, fileName: `Katalogu-${day}.pdf` };
}
