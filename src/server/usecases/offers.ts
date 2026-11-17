import { z } from "zod";
import { money } from "@/lib/shared/money";
import {
  assertInScope,
  authorize,
  can,
  inScope,
  scopeOf,
  type Permission,
} from "../auth/permissions";
import { contentHash, localDate } from "../domain/offers/content-hash";
import type { Context } from "../context";
import { nowIso } from "../db/client";
import { leatherPrice } from "../domain/catalog/pricing";
import type { CompanyDocumentDetails } from "../domain/company";
import { companyDocumentDetails } from "./company";
import {
  ADVANCE_BP,
  SALES_DISCOUNT_LIMIT_BP,
  VALID_DAYS,
  VAT_RATE_BP,
  approvalReasons,
  exportPrice,
  lineAmounts,
  offerTotals,
} from "../domain/offers/totals";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors";
import {
  currentPrices,
  findPriceList,
  findProduct,
  findSellable,
  listActiveProducts,
  listBundleComponents,
  listSellables,
} from "../repositories/catalog";
import {
  deleteLine,
  findClient,
  findOffer,
  findUserName,
  insertClient,
  insertLine,
  insertOffer,
  insertOfferEvent,
  insertRevision,
  latestRevision,
  listApprovals,
  listRevisionEvents,
  listRevisions,
  listClientRows,
  listLines,
  listOfferRows,
  nextLinePosition,
  touchRevision,
  updateClient as updateClientRow,
  updateLine as updateLineRow,
} from "../repositories/offers";
import { listShowrooms } from "../repositories/access";
import { recordAudit } from "./audit";
import { doorChoice, priceDoorLine, type LineOption } from "./doors";

// Clients & draft offers — Phase 3 step 1 (ADR-029, docs/product-model.md § 4, § 6).
// Catalog lines snapshot name, code, dimensions and price when added (ADR-013); only custom
// lines have a free price. Send, numbering and approval arrive in step 2.

const CURRENCY = "EUR";
const LIST = "retail_local";

function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const r = schema.safeParse(raw);
  if (!r.success)
    throw new ValidationError(
      "Invalid input",
      r.error.issues.map((i) => ({ path: i.path, message: i.message })),
    );
  return r.data;
}

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s === "" ? null : s))
    .nullable()
    .default(null);

// ---- clients ----------------------------------------------------------------------------

const clientInput = z.object({
  type: z.enum(["individual", "company"]),
  name: z.string().trim().min(1).max(160),
  phone: text(60),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .transform((s) => (s === "" ? null : s))
    .pipe(z.email().nullable())
    .nullable()
    .default(null),
  address: text(240),
  building: text(120),
  floor: text(60),
  vatNumber: text(40),
});

export type ClientDto = z.output<typeof clientInput> & {
  id: number;
  version: number;
  showroomId: number | null;
  canEdit: boolean;
};

type ClientRow = ReturnType<typeof listClientRows>[number];
const clientScope = (c: ClientRow) => ({ showroomId: c.showroomId, ownerId: c.createdBy });

const clientDto = (ctx: Context, c: ClientRow): ClientDto => ({
  id: c.id,
  version: c.version,
  type: c.type,
  name: c.name,
  phone: c.phone,
  email: c.email,
  address: c.address,
  building: c.building,
  floor: c.floor,
  vatNumber: c.vatNumber,
  showroomId: c.showroomId,
  canEdit: can(ctx, "customers.edit") && inScope(ctx, "customers.edit", clientScope(c)),
});

/** Clients in scope: all, those of my showrooms, or those I created (ADR-031). */
export function listClients(ctx: Context): ClientDto[] {
  authorize(ctx, "customers.view");
  return listClientRows(ctx.db)
    .filter((c) => inScope(ctx, "customers.view", clientScope(c)))
    .map((c) => clientDto(ctx, c));
}

export function getClient(ctx: Context, id: number): ClientDto {
  authorize(ctx, "customers.view");
  const c = findClient(ctx.db, id);
  if (!c || c.anonymizedAt || !inScope(ctx, "customers.view", clientScope(c)))
    throw new NotFoundError();
  return clientDto(ctx, c);
}

/**
 * The showroom a new / moved client goes to: the chosen one if the actor may use it, else the
 * actor's only showroom. Scope "all" may use every active showroom.
 */
function clientShowroom(ctx: Context, chosen: number | null): number {
  const s = scopeOf(ctx, "customers.create");
  const allowed = listShowrooms(ctx.db)
    .filter((r) => r.active && (s.kind === "all" || s.showroomIds.includes(r.id)))
    .map((r) => r.id);
  if (chosen !== null) {
    if (!allowed.includes(chosen)) throw new ForbiddenError();
    return chosen;
  }
  if (allowed.length === 1) return allowed[0]!;
  throw new ValidationError("choose a showroom", { reason: "showroom_required" });
}

const showroomChoice = z.number().int().positive().nullable().default(null);

export function createClient(ctx: Context, raw: unknown): ClientDto {
  const p = authorize(ctx, "customers.create");
  const { showroomId, ...input } = parse(clientInput.extend({ showroomId: showroomChoice }), raw);
  const room = clientShowroom(ctx, showroomId);
  return ctx.db.transaction((tx) => {
    const c = insertClient(tx, { ...input, showroomId: room, createdBy: p.userId, now: nowIso() });
    recordAudit(tx, {
      userId: p.userId,
      action: "client.created",
      entity: "client",
      entityId: c.id,
      changes: { type: c.type, showroom: room, name: true },
    });
    return clientDto(ctx, c);
  });
}

export function updateClient(ctx: Context, raw: unknown): ClientDto {
  const p = authorize(ctx, "customers.edit");
  const { id, version, showroomId, ...input } = parse(
    clientInput.extend({
      id: z.number().int().positive(),
      version: z.number().int().positive(),
      showroomId: showroomChoice,
    }),
    raw,
  );
  return ctx.db.transaction((tx) => {
    const c = findClient(tx, id);
    if (!c || c.anonymizedAt || !inScope(ctx, "customers.view", clientScope(c)))
      throw new NotFoundError();
    if (!inScope(ctx, "customers.edit", clientScope(c))) throw new ForbiddenError();
    const room =
      showroomId === null || showroomId === c.showroomId
        ? c.showroomId
        : clientShowroom(ctx, showroomId);
    const u = updateClientRow(tx, id, version, { ...input, showroomId: room }, nowIso());
    if (!u) throw new ConflictError();
    recordAudit(tx, {
      userId: p.userId,
      action: "client.updated",
      entity: "client",
      entityId: id,
      changes: {
        name: true,
        phone: true,
        email: true,
        address: true,
        ...(room !== c.showroomId ? { showroom: { from: c.showroomId, to: room } } : {}),
      },
    });
    return clientDto(ctx, u);
  });
}

// ---- catalog for the line picker ---------------------------------------------------------

export type OfferCatalogItem = {
  sellableId: number;
  label: { sq: string; en: string };
  kind: "variant" | "bundle";
  code: string | null;
  fabricMinor: number | null; // null for leather-only models
  leatherMinor: number;
};

/** Sofa models with every priced piece and set, for adding lines (local prices, VAT incl.). */
export function listOfferCatalog(ctx: Context) {
  authorize(ctx, "offers.edit");
  const list = findPriceList(ctx.db, LIST);
  if (!list) throw new NotFoundError("price list missing");
  const products = listActiveProducts(ctx.db, "sofa");
  const sells = listSellables(
    ctx.db,
    products.map((p) => p.id),
  );
  const prices = currentPrices(
    ctx.db,
    list.id,
    sells.map((s) => s.id),
    nowIso(),
  );
  return products
    .map((p) => ({
      productId: p.id,
      name: p.name,
      kind: p.kind,
      leatherOnly: p.leatherOnly,
      items: sells
        .filter((s) => s.productId === p.id && prices.has(s.id))
        .map((s): OfferCatalogItem => {
          const minor = prices.get(s.id)!.amountMinor;
          const price = unitPrices(minor, p.leatherOnly);
          return {
            sellableId: s.id,
            label: { sq: s.labelSq, en: s.labelEn },
            kind: s.kind,
            code: s.sourceCode,
            ...price,
          };
        }),
    }))
    .filter((p) => p.items.length > 0);
}

function unitPrices(storedMinor: number, leatherOnly: boolean) {
  return leatherOnly
    ? { fabricMinor: null, leatherMinor: storedMinor }
    : {
        fabricMinor: storedMinor,
        leatherMinor: leatherPrice(money(storedMinor, CURRENCY)).amountMinor,
      };
}

// ---- offers -------------------------------------------------------------------------------

const offerId = z.number().int().positive();
const version = z.number().int().positive();
const qty = z.number().int().min(1).max(1_000_000);
const discountBp = z.number().int().min(0).max(10_000).default(0);

export function createOffer(ctx: Context, raw: unknown) {
  const p = authorize(ctx, "offers.create");
  const input = parse(
    z.object({ clientId: z.number().int().positive(), kind: z.enum(["domestic", "export"]) }),
    raw,
  );
  return ctx.db.transaction((tx) => {
    const client = findClient(tx, input.clientId);
    if (
      !client ||
      client.anonymizedAt ||
      !inScope(ctx, "customers.view", { showroomId: client.showroomId, ownerId: client.createdBy })
    )
      throw new NotFoundError();
    // The offer belongs to the client's showroom (ADR-031); the actor must work there.
    if (!inScope(ctx, "offers.create", { showroomId: client.showroomId, ownerId: p.userId }))
      throw new ForbiddenError();
    const now = nowIso();
    const o = insertOffer(tx, {
      clientId: client.id,
      salespersonId: p.userId,
      kind: input.kind,
      currency: CURRENCY,
      showroomId: client.showroomId,
      createdAt: now,
    });
    const r = insertRevision(tx, {
      offerId: o.id,
      revisionNo: 1,
      vatRateBp: VAT_RATE_BP,
      advanceBp: ADVANCE_BP,
      validDays: VALID_DAYS,
      createdBy: p.userId,
      createdAt: now,
      updatedAt: now,
    });
    insertOfferEvent(tx, {
      offerId: o.id,
      revisionId: r.id,
      event: "created",
      userId: p.userId,
      dataJson: JSON.stringify({ kind: o.kind }),
      createdAt: now,
    });
    return { offerId: o.id };
  });
}

type Tx = Parameters<Parameters<Context["db"]["transaction"]>[0]>[0];
type OfferRow = NonNullable<ReturnType<typeof findOffer>>;
type RevisionRow = NonNullable<ReturnType<typeof latestRevision>>;

export type ApprovalState = "not_required" | "required" | "pending" | "approved" | "rejected";

/**
 * Approval state of a revision, derived from the evidence (database.md: never a stored flag):
 * reasons (discount above the limit, custom lines, export), the current content hash, owner
 * decisions bound to a hash (offer_approvals) and submissions for that hash (offer_events).
 */
export function approvalOf(db: Context["db"] | Tx, offer: OfferRow, rev: RevisionRow) {
  const lines = listLines(db, rev.id);
  const isExport = offer.kind === "export";
  const totals = offerTotals(lines, { ...rev, export: isExport });
  const reasons = approvalReasons(lines, totals.effectiveDiscountBp, isExport);
  const hash = rev.contentHash ?? contentHash(offer, rev, lines);
  if (!reasons.length) return { reasons, hash, state: "not_required" as ApprovalState, note: null };
  const decided = listApprovals(db, rev.id)
    .filter((a) => a.contentHash === hash)
    .at(-1);
  if (decided)
    return {
      reasons,
      hash,
      state: (decided.decision === "approved" ? "approved" : "rejected") as ApprovalState,
      note: decided.note,
    };
  const submitted = listRevisionEvents(db, rev.id).some(
    (e) =>
      e.event === "submitted_for_approval" &&
      (JSON.parse(e.dataJson ?? "{}") as { hash?: string }).hash === hash,
  );
  return {
    reasons,
    hash,
    state: (submitted ? "pending" : "required") as ApprovalState,
    note: null,
  };
}

/**
 * Loads the offer's draft for a change by an allowed user (owner, or the offer's own salesperson),
 * bumps its version (optimistic concurrency), runs the change and records one event.
 */
function editDraft<T>(
  ctx: Context,
  input: { offerId: number; version: number },
  event: string,
  change: (
    tx: Tx,
    rev: NonNullable<ReturnType<typeof latestRevision>>,
    offer: NonNullable<ReturnType<typeof findOffer>>,
  ) => T,
  permission: "offers.edit" | "offers.discard" = "offers.edit",
): T {
  const p = authorize(ctx, permission);
  return ctx.db.transaction((tx) => {
    const offer = findOffer(tx, input.offerId);
    if (!offer) throw new NotFoundError();
    const row = { showroomId: offer.showroomId, ownerId: offer.salespersonId };
    assertInScope(ctx, "offers.view", row);
    if (!inScope(ctx, permission, row)) throw new ForbiddenError();
    const rev = latestRevision(tx, offer.id);
    if (!rev || rev.status !== "draft") throw new ConflictError("not_draft");
    const now = nowIso();
    const before = approvalOf(tx, offer, rev);
    const touched = touchRevision(tx, rev.id, input.version, {}, now);
    if (!touched) throw new ConflictError();
    const result = change(tx, touched, offer);
    // Any content change voids an approval or a pending submission (ADR-013, ADR-023).
    const afterRev = latestRevision(tx, offer.id)!;
    if (
      afterRev.status === "draft" &&
      (before.state === "approved" || before.state === "pending") &&
      approvalOf(tx, offer, afterRev).hash !== before.hash
    )
      insertOfferEvent(tx, {
        offerId: offer.id,
        revisionId: rev.id,
        event: "approval_invalidated",
        userId: p.userId,
        dataJson: JSON.stringify({ hash: before.hash }),
        createdAt: now,
      });
    // The extra discount can never exceed what is left to discount.
    const after = latestRevision(tx, offer.id)!;
    const subtotal = listLines(tx, after.id).reduce((s, l) => s + l.netMinor, 0);
    if (after.status === "draft" && after.extraDiscountMinor > subtotal)
      throw new ValidationError("extra discount above subtotal", { reason: "extra_too_big" });
    insertOfferEvent(tx, {
      offerId: offer.id,
      revisionId: rev.id,
      event,
      userId: p.userId,
      dataJson: null,
      createdAt: now,
    });
    return result;
  });
}

const detailsInput = z.object({
  offerId,
  version,
  designer: text(120),
  deliveryText: text(120),
  notes: text(2000),
  extraDiscountMinor: z.number().int().min(0).max(100_000_000).default(0),
});

export function updateOfferDetails(ctx: Context, raw: unknown) {
  const input = parse(detailsInput, raw);
  return editDraft(ctx, input, "edited", (tx, rev) =>
    touchRevision(
      tx,
      rev.id,
      rev.version,
      {
        designer: input.designer,
        deliveryText: input.deliveryText,
        notes: input.notes,
        extraDiscountMinor: input.extraDiscountMinor,
      },
      nowIso(),
    ),
  );
}

const catalogLineInput = z.object({
  offerId,
  version,
  sellableId: z.number().int().positive(),
  // Sofas: fabric or leather (required). Doors: size and options instead (ADR-030).
  material: z.enum(["fabric", "leather"]).nullable().default(null),
  materialText: text(120),
  door: doorChoice.nullable().default(null),
  description: text(1000),
  groupLabel: text(80),
  qty,
  discountBp,
});

const cmText = (mm: number | null) => (mm === null ? "?" : String(mm / 10));

/**
 * Adds a catalog item at today's list price: a sofa piece or set (fabric, or leather = 2 × fabric),
 * or a door with its size and handle/hinges (ADR-030).
 */
export function addCatalogLine(ctx: Context, raw: unknown) {
  const input = parse(catalogLineInput, raw);
  return editDraft(ctx, input, "line_added", (tx, rev, offer) => {
    const s = findSellable(tx, input.sellableId);
    const product = s && findProduct(tx, s.productId);
    if (!s || s.status !== "active" || !product || product.status !== "active")
      throw new NotFoundError();
    const list = findPriceList(tx, LIST);
    const row = list && currentPrices(tx, list.id, [s.id], nowIso()).get(s.id);
    if (!row) throw new ValidationError("no price", { reason: "no_price" });
    let local: number;
    let door: ReturnType<typeof priceDoorLine> | null = null;
    if (product.kind === "handle") {
      local = row.amountMinor; // a door handle, sold as its own line (2026-10-30)
    } else if (product.category === "door") {
      door = priceDoorLine(tx, product, s, row.amountMinor, input.door ?? doorChoice.parse({}));
      local = door.unitPriceMinor;
    } else {
      if (!input.material) throw new ValidationError("material required");
      const unit = unitPrices(row.amountMinor, product.leatherOnly);
      const price = input.material === "leather" ? unit.leatherMinor : unit.fabricMinor;
      if (price === null) throw new ValidationError("leather only", { reason: "leather_only" });
      local = price;
    }
    const unitPriceMinor = offer.kind === "export" ? exportPrice(local, rev.vatRateBp) : local;
    const components =
      s.kind === "bundle"
        ? listBundleComponents(tx, [s.id]).map((c) => {
            const piece = findSellable(tx, c.componentId);
            return {
              code: piece?.sourceCode ?? null,
              name: piece?.labelSq ?? "?",
              qty: c.qtyMilli / 1000,
            };
          })
        : null;
    const qtyMilli = input.qty * 1000;
    return insertLine(tx, {
      revisionId: rev.id,
      position: nextLinePosition(tx, rev.id),
      kind: s.kind,
      sellableId: s.id,
      priceSourceId: row.id,
      groupLabel: input.groupLabel,
      displayCode: s.sourceCode,
      name: door ? `${s.labelSq} ${product.name}` : `${product.name} — ${s.labelSq}`,
      description: input.description,
      material: door ? null : input.material,
      materialText: door ? null : input.materialText,
      dimensionsText: door
        ? door.dimensionsText
        : s.widthMm !== null
          ? `${cmText(s.widthMm)} × ${cmText(s.depthMm)} × ${cmText(s.heightMm)} cm`
          : s.dimensionsText,
      componentsJson: components && JSON.stringify(components),
      optionsJson: door && JSON.stringify(door.options),
      unitCode: s.unitCode,
      qtyMilli,
      unitPriceMinor,
      discountBp: input.discountBp,
      ...lineAmounts(unitPriceMinor, qtyMilli, input.discountBp),
    });
  });
}

const customLineInput = z.object({
  offerId,
  version,
  name: z.string().trim().min(1).max(200),
  description: text(1000),
  groupLabel: text(80),
  unitPriceMinor: z.number().int().min(0).max(100_000_000),
  qty,
  discountBp,
});

/** A product not (yet) in the catalog: free text and price — always needs owner approval. */
export function addCustomLine(ctx: Context, raw: unknown) {
  const input = parse(customLineInput, raw);
  return editDraft(ctx, input, "line_added", (tx, rev) => {
    const qtyMilli = input.qty * 1000;
    return insertLine(tx, {
      revisionId: rev.id,
      position: nextLinePosition(tx, rev.id),
      kind: "custom",
      groupLabel: input.groupLabel,
      name: input.name,
      description: input.description,
      unitCode: "piece",
      qtyMilli,
      unitPriceMinor: input.unitPriceMinor,
      discountBp: input.discountBp,
      ...lineAmounts(input.unitPriceMinor, qtyMilli, input.discountBp),
    });
  });
}

const lineEditInput = z.object({
  offerId,
  version,
  lineId: z.number().int().positive(),
  qty,
  discountBp,
  groupLabel: text(80),
  description: text(1000),
  materialText: text(120),
});

/** Quantity, discount, group and texts; the price snapshot stays as it was. */
export function updateLine(ctx: Context, raw: unknown) {
  const input = parse(lineEditInput, raw);
  return editDraft(ctx, input, "line_edited", (tx, rev) => {
    const line = listLines(tx, rev.id).find((l) => l.id === input.lineId);
    if (!line) throw new NotFoundError();
    const qtyMilli = input.qty * 1000;
    return updateLineRow(tx, line.id, rev.id, {
      qtyMilli,
      discountBp: input.discountBp,
      groupLabel: input.groupLabel,
      description: input.description,
      materialText: line.kind === "custom" ? null : input.materialText,
      ...lineAmounts(line.unitPriceMinor, qtyMilli, input.discountBp),
    });
  });
}

export function removeLine(ctx: Context, raw: unknown) {
  const input = parse(z.object({ offerId, version, lineId: z.number().int().positive() }), raw);
  return editDraft(ctx, input, "line_removed", (tx, rev) => {
    if (!deleteLine(tx, input.lineId, rev.id)) throw new NotFoundError();
  });
}

/** A never-sent draft is discarded (kept for the record, never deleted). */
export function discardDraft(ctx: Context, raw: unknown) {
  const input = parse(z.object({ offerId, version }), raw);
  return editDraft(
    ctx,
    input,
    "discarded",
    (tx, rev) => touchRevision(tx, rev.id, rev.version, { status: "discarded" }, nowIso()),
    "offers.discard",
  );
}

/** What a sent revision froze for its document (ADR-013). */
export type FrozenDocument = {
  number: string;
  client: ClientDto;
  // Revisions sent before ADR-035 have no signatureName (the label was not frozen then).
  company: Omit<CompanyDocumentDetails, "signatureName"> & { signatureName?: string };
  salesperson: string;
  sentAt: string;
  validUntil: string;
};

function companyFor(
  ctx: Context,
  frozen: FrozenDocument | null | undefined,
): CompanyDocumentDetails {
  const current = companyDocumentDetails(ctx.db);
  if (!frozen) return current;
  return {
    ...frozen.company,
    signatureName: frozen.company.signatureName ?? current.signatureName,
  };
}

// ---- reading ------------------------------------------------------------------------------

/** Offers in scope: all, those of my showrooms (sales see their whole showroom), or my own. */
export function listOffers(ctx: Context) {
  const p = authorize(ctx, "offers.view");
  return listOfferRows(ctx.db)
    .filter((r) =>
      inScope(ctx, "offers.view", { showroomId: r.showroomId, ownerId: r.salespersonId }),
    )
    .map((r) => ({
      ...r,
      totalMinor: r.subtotalMinor - r.extraDiscountMinor,
      expired: r.status === "sent" && !!r.validUntil && r.validUntil < localDate(),
      // Waiting for the owner (derived from the evidence, like on the offer page).
      pending:
        r.status === "draft" &&
        approvalOf(ctx.db, findOffer(ctx.db, r.id)!, latestRevision(ctx.db, r.id)!).state ===
          "pending",
      mine: r.salespersonId === p.userId,
      canEdit:
        r.status === "draft" &&
        can(ctx, "offers.edit") &&
        inScope(ctx, "offers.edit", { showroomId: r.showroomId, ownerId: r.salespersonId }),
    }));
}

export function getOffer(ctx: Context, id: number) {
  authorize(ctx, "offers.view");
  const offer = findOffer(ctx.db, id);
  if (!offer) throw new NotFoundError();
  const scopeRow = { showroomId: offer.showroomId, ownerId: offer.salespersonId };
  assertInScope(ctx, "offers.view", scopeRow);
  const rev = latestRevision(ctx.db, offer.id)!;
  const client = findClient(ctx.db, offer.clientId)!;
  const lines = listLines(ctx.db, rev.id).map((l) => ({
    ...l,
    qty: l.qtyMilli / 1000,
    components: l.componentsJson
      ? (JSON.parse(l.componentsJson) as { code: string | null; name: string; qty: number }[])
      : [],
    options: l.optionsJson ? (JSON.parse(l.optionsJson) as LineOption[]) : [],
  }));
  const isExport = offer.kind === "export";
  const totals = offerTotals(lines, { ...rev, export: isExport });
  const approval = approvalOf(ctx.db, offer, rev);
  // A sent revision shows exactly what was sent: client, company and salesperson are frozen.
  const frozen = rev.documentJson ? (JSON.parse(rev.documentJson) as FrozenDocument) : null;
  const allowed = (perm: Permission) => can(ctx, perm) && inScope(ctx, perm, scopeRow);
  const draft = rev.status === "draft";
  return {
    id: offer.id,
    number: offer.number,
    kind: offer.kind,
    currency: offer.currency,
    createdAt: offer.createdAt,
    salesperson: frozen?.salesperson ?? findUserName(ctx.db, offer.salespersonId),
    client: frozen?.client ?? clientDto(ctx, client),
    revision: rev,
    revisions: listRevisions(ctx.db, offer.id).map((r) => ({
      id: r.id,
      revisionNo: r.revisionNo,
      status: r.status,
      sentAt: r.sentAt,
      decidedAt: r.decidedAt,
    })),
    expired: rev.status === "sent" && !!rev.validUntil && rev.validUntil < localDate(),
    lines,
    totals,
    approvalReasons: approval.reasons,
    approval: { state: approval.state, note: approval.note, hash: approval.hash },
    discountLimitBp: SALES_DISCOUNT_LIMIT_BP,
    company: companyFor(ctx, frozen),
    canEdit: draft && allowed("offers.edit"),
    can: {
      submit: draft && approval.state === "required" && allowed("offers.edit"),
      approve:
        draft &&
        (approval.state === "required" || approval.state === "pending") &&
        allowed("offers.approve"),
      send:
        draft &&
        lines.length > 0 &&
        (approval.state === "not_required" || approval.state === "approved") &&
        allowed("offers.send"),
      decide: rev.status === "sent" && allowed("offers.decide"),
      revise: (rev.status === "sent" || rev.status === "rejected") && allowed("offers.edit"),
    },
  };
}

// ---- cart → offer ----------------------------------------------------------------------------

const cartInput = z.object({
  kind: z.enum(["domestic", "export"]),
  clientId: z.number().int().positive().nullable(),
  client: z.unknown(), // new client fields, used when clientId is null
  items: z
    .array(
      z.object({
        sellableId: z.number().int().positive(),
        material: z.enum(["fabric", "leather"]).nullable().default(null),
        materialText: z.string().max(120).default(""),
        door: doorChoice.nullable().default(null),
        qty,
      }),
    )
    .max(100), // empty: a blank draft, e.g. for products not in the catalog
});

/**
 * The door configurator's "Shto në ofertë": the door line plus, when one was picked, the handle as
 * its own line (handles are sold separately, 2026-10-30). Both or neither.
 */
export function addDoorWithHandle(ctx: Context, raw: unknown, handleSellableId: number | null) {
  return ctx.db.transaction(() => {
    const result = addCatalogLine(ctx, raw);
    if (handleSellableId !== null) {
      const { offerId, qty } = raw as { offerId: number; qty: unknown };
      addCatalogLine(ctx, {
        offerId,
        version: latestRevision(ctx.db, offerId)!.version,
        sellableId: handleSellableId,
        qty,
      });
    }
    return result;
  });
}

/**
 * "Bëj ofertën": a new offer (with a new or existing client) holding every cart item, each priced
 * by the server now. Built from the same use cases as the editor, so the same rules apply.
 */
export function createOfferFromCart(ctx: Context, raw: unknown) {
  const input = parse(cartInput, raw);
  // All or nothing: the inner use-case transactions become savepoints (better-sqlite3).
  return ctx.db.transaction(() => {
    const clientId = input.clientId ?? createClient(ctx, input.client).id;
    const { offerId } = createOffer(ctx, { clientId, kind: input.kind });
    for (const item of input.items)
      addCatalogLine(ctx, {
        ...item,
        offerId,
        version: latestRevision(ctx.db, offerId)!.version,
      });
    return { offerId };
  });
}
