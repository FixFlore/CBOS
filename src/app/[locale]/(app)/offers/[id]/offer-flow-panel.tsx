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

type Step = { key: MessageKey; state: "done" | "current" | "todo" | "bad" };
type Money = { status: "unpaid" | "partial" | "advance" | "paid" } | null;

/** Where the offer is: Draft → (Approval) → Sent → Accepted → (Paid). */
export function offerSteps(o: Offer, money: Money): Step[] {
  const s = o.revision.status;
  const a = o.approval.state;
  const out = s !== "draft";
  const raw: { key: MessageKey; done: boolean; bad?: boolean }[] = [
    { key: "offers.step_draft", done: out || a === "pending" || a === "approved" },
    ...(o.approvalReasons.length
      ? [
          {
            key: "offers.step_approval" as MessageKey,
            done: out || a === "approved",
            bad: !out && a === "rejected",
          },
        ]
      : []),
    { key: "offers.step_sent", done: out },
    {
      key: s === "rejected" ? "offers.client_rejected" : "offers.step_accepted",
      done: s === "accepted",
      bad: s === "rejected" || o.expired,
    },
    ...(money
      ? [
          {
            // Partly paid shows how far: "Pjesërisht" / "Paradhënia e paguar".
            key: (money.status === "partial" || money.status === "advance"
              ? `finance.status_${money.status}`
              : "offers.step_paid") as MessageKey,
            done: money.status === "paid",
          },
        ]
      : []),
  ];
  const current = raw.findIndex((x) => !x.done);
  return raw.map((x, i) => ({
    key: x.key,
    state: x.done ? "done" : x.bad ? "bad" : i === current ? "current" : "todo",
  }));
}

export function OfferSteps({ steps, dict }: { steps: Step[]; dict: Dictionary }) {
  return (
    <ol className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-2 text-sm">
      {steps.map((s, i) => (
        <li key={s.key} className="flex items-center gap-2">
          {i > 0 && <span aria-hidden className="h-px w-4 bg-line sm:w-8" />}
          <span
            aria-current={s.state === "current" ? "step" : undefined}
            className={
              s.state === "done"
                ? "rounded-full bg-moss/10 px-3 py-1 text-moss"
                : s.state === "current"
                  ? "rounded-full bg-ink px-3 py-1 text-ivory"
                  : s.state === "bad"
                    ? "rounded-full bg-rust/10 px-3 py-1 text-rust"
                    : "rounded-full border border-line px-3 py-1 text-stone"
            }
          >
            {s.state === "done" ? "✓ " : ""}
            {t(dict, s.key)}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The one thing to do now, with a link to where it is done (null when nothing is waiting). */
export function nextStep(
  o: Offer,
  f: {
    balanceMinor: number;
    uninvoicedMinor: number;
    can: { record: boolean; invoice: boolean };
  } | null,
): { key: MessageKey; href?: string } | null {
  const s = o.revision.status;
  const a = o.approval.state;
  if (s === "draft") {
    if (o.canEdit && o.lines.length === 0) return { key: "offers.next_add", href: "#add" };
    if (o.can.approve) return { key: "offers.next_approve", href: "#flow" };
    if (a === "rejected" && o.canEdit) return { key: "offers.next_fix", href: "#lines" };
    if (o.can.submit) return { key: "offers.next_submit", href: "#flow" };
    if (a === "pending") return { key: "offers.next_wait_owner" };
    if (o.can.send) return { key: "offers.next_send", href: "#flow" };
    return null;
  }
  if (s === "sent" && o.can.decide) return { key: "offers.next_answer", href: "#flow" };
  if (s === "accepted" && f) {
    if (f.balanceMinor > 0 && f.can.record)
      return { key: "offers.next_payment", href: "#payments" };
    if (f.uninvoicedMinor > 0 && f.can.invoice)
      return { key: "offers.next_invoice", href: "#invoices" };
  }
  return null;
}
