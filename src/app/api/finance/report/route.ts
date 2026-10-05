import { getDictionary, isLocale, t } from "@/lib/shared/i18n";
import { getRequestContext } from "@/server/auth/request-context";
import { NotFoundError } from "@/server/errors";
import { jsonError } from "@/server/http";
import { financeReport } from "@/server/usecases/finance";

// CSV export of the finance report (ADR-032). Authorization and scope are enforced by the use
// case. Excel-friendly for Kosovo: UTF-8 BOM, ";" separator, decimal comma.
export const dynamic = "force-dynamic";

const amount = (minor: number) => {
  const a = Math.abs(minor);
  return `${minor < 0 ? "-" : ""}${Math.floor(a / 100)},${String(a % 100).padStart(2, "0")}`;
};
const cell = (v: string | number | null) => {
  let s = String(v ?? "");
  if (/^[=+@\t\r]|^-(?!\d)/.test(s)) s = `'${s}`; // no formulas from client names (CSV injection)
  return /[;"\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export async function GET(req: Request) {
  const ctx = await getRequestContext();
  try {
    const q = new URL(req.url).searchParams;
    const dict = getDictionary(isLocale(q.get("locale") ?? "") ? (q.get("locale") as "sq") : "sq");
    const r = financeReport(ctx, { from: q.get("from") ?? "", to: q.get("to") ?? "" });
    const kind = q.get("kind");
    let rows: (string | number | null)[][];
    if (kind === "sales")
      rows = [
        ["month", "showroom", "offers", "total_eur"],
        ...r.sales.map((s) => [s.month, s.showroom, s.count, amount(s.totalMinor)]),
      ];
    else if (kind === "payments")
      rows = [
        ["month", "method", "amount_eur"],
        ...r.payments.map((p) => [
          p.month,
          t(dict, `finance.method_${p.method}`),
          amount(p.amountMinor),
        ]),
      ];
    else if (kind === "open")
      rows = [
        [
          "offer",
          "client",
          "showroom",
          "salesperson",
          "accepted_on",
          "total_eur",
          "paid_eur",
          "balance_eur",
        ],
        ...r.open.map((o) => [
          o.number,
          o.clientName,
          o.showroomName,
          o.salespersonName,
          o.acceptedOn,
          amount(o.totalMinor),
          amount(o.paidMinor),
          amount(o.balanceMinor),
        ]),
      ];
    else throw new NotFoundError();
    const body = "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `attachment; filename="bertoos-${kind}-${r.from}-${r.to}.csv"`,
      },
    });
  } catch (e) {
    return jsonError(e, ctx.requestId);
  }
}
