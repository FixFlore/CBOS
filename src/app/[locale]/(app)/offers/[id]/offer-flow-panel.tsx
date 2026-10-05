import { Button, inputClass } from "@/components/ui/primitives";
import { t, type Dictionary, type Locale, type MessageKey } from "@/lib/shared/i18n";
import {
  decideApprovalAction,
  decideOfferAction,
  reviseOfferAction,
  sendOfferAction,
  submitForApprovalAction,
} from "@/server/actions/offers";
import type { getOffer } from "@/server/usecases/offers";

type Offer = ReturnType<typeof getOffer>;

/** Badge text key for the offer's state (expired and pending approval are derived). */
export function statusKey(o: Offer): MessageKey {
  if (o.revision.status === "draft" && o.approval.state === "pending")
    return "offers.status_pending";
  if (o.expired) return "offers.status_expired";
  return `offers.status_${o.revision.status}` as MessageKey;
}

/** Approval, send, client's answer and new version (Phase 3 step 2, ADR-013/023). */
export function OfferFlowPanel({
  o,
  dict,
  locale,
  pct,
}: {
  o: Offer;
  dict: Dictionary;
  locale: Locale;
  pct: (bp: number) => string;
}) {
  const r = o.revision;
  const base = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="offerId" value={o.id} />
    </>
  );
  const date = (iso: string | null) =>
    iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "";
  const state = o.approval.state;

  return (
    <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 text-sm">
      <p className="text-xs text-stone">
        {t(dict, "offers.effective_discount", { pct: pct(o.totals.effectiveDiscountBp) })}
      </p>

      {r.status === "draft" && (
        <>
          {state === "not_required" ? (
            <p className="text-xs text-moss">{t(dict, "offers.no_approval")}</p>
          ) : (
            <div
              className={
                state === "approved"
                  ? "rounded-[var(--radius-card)] bg-moss/10 px-3 py-2 text-moss"
                  : state === "rejected"
                    ? "rounded-[var(--radius-card)] bg-rust/10 px-3 py-2 text-rust"
                    : "rounded-[var(--radius-card)] bg-amber/10 px-3 py-2 text-amber"
              }
            >
              <p className="font-medium">{t(dict, `offers.approval_${state}` as MessageKey)}</p>
              <ul className="list-disc pl-5 text-xs">
                {o.approvalReasons.map((x) => (
                  <li key={x}>
                    {t(dict, `offers.reason_${x}`, { limit: pct(o.discountLimitBp) })}
                  </li>
                ))}
              </ul>
              {o.approval.note && <p className="mt-1 text-xs">“{o.approval.note}”</p>}
            </div>
          )}
          {o.can.submit && (
            <form action={submitForApprovalAction}>
              {base}
              <Button type="submit" variant="secondary" className="w-full">
                {t(dict, "offers.submit_approval")}
              </Button>
            </form>
          )}
          {o.can.approve && (
            <div className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-line p-3">
              <p className="eyebrow">{t(dict, "offers.owner_decision")}</p>
              <form action={decideApprovalAction}>
                {base}
                <input type="hidden" name="hash" value={o.approval.hash} />
                <input type="hidden" name="decision" value="approved" />
                <Button type="submit" className="w-full">
                  {t(dict, "offers.approve")}
                </Button>
              </form>
              <form action={decideApprovalAction} className="flex gap-2">
                {base}
                <input type="hidden" name="hash" value={o.approval.hash} />
                <input type="hidden" name="decision" value="rejected" />
                <input
                  name="note"
                  placeholder={t(dict, "offers.reject_note")}
                  aria-label={t(dict, "offers.reject_note")}
                  className={`${inputClass} min-w-0 flex-1`}
                />
                <Button type="submit" variant="danger">
                  {t(dict, "offers.reject")}
                </Button>
              </form>
            </div>
          )}
          {o.can.send && (
            <form action={sendOfferAction}>
              {base}
              <Button type="submit" className="w-full">
                {t(dict, "offers.send")}
              </Button>
              <p className="mt-1 text-xs text-stone">{t(dict, "offers.send_hint")}</p>
            </form>
          )}
        </>
      )}

      {r.status !== "draft" && r.status !== "discarded" && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <dt className="text-stone">{t(dict, "offers.sent_on")}</dt>
          <dd>{date(r.sentAt)}</dd>
          <dt className="text-stone">{t(dict, "offers.valid_until")}</dt>
          <dd className={o.expired ? "text-rust" : undefined}>
            {date(r.validUntil)}
            {o.expired ? ` · ${t(dict, "offers.status_expired")}` : ""}
          </dd>
          {r.decidedAt && (
            <>
              <dt className="text-stone">{t(dict, `offers.status_${r.status}` as MessageKey)}</dt>
              <dd>{date(r.decidedAt)}</dd>
            </>
          )}
        </dl>
      )}
      {o.can.decide && (
        <div className="grid grid-cols-2 gap-2">
          <form action={decideOfferAction}>
            {base}
            <input type="hidden" name="decision" value="accepted" />
            <Button type="submit" className="w-full">
              {t(dict, "offers.client_accepted")}
            </Button>
          </form>
          <form action={decideOfferAction}>
            {base}
            <input type="hidden" name="decision" value="rejected" />
            <Button type="submit" variant="secondary" className="w-full">
              {t(dict, "offers.client_rejected")}
            </Button>
          </form>
        </div>
      )}
      {o.can.revise && (
        <form action={reviseOfferAction}>
          {base}
          <Button type="submit" variant="secondary" className="w-full">
            {t(dict, "offers.revise")}
          </Button>
          <p className="mt-1 text-xs text-stone">{t(dict, "offers.revise_hint")}</p>
        </form>
      )}

      {o.revisions.length > 1 && (
        <div>
          <p className="eyebrow mb-1">{t(dict, "offers.versions")}</p>
          <ul className="text-xs text-stone">
            {o.revisions.map((v) => (
              <li key={v.id}>
                {t(dict, "offers.version_n", { n: v.revisionNo })} ·{" "}
                {t(dict, `offers.status_${v.status}` as MessageKey)}
                {v.sentAt ? ` · ${date(v.sentAt)}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
