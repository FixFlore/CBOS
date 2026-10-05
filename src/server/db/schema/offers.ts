import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { showrooms } from "./access";
import { users } from "./auth";
import { priceListItems, sellables } from "./catalog";

// Clients & offers, Phase 3 step 1 (ADR-029; docs/database.md § Clients & offers).
// Step 1 = drafts with totals. Send, numbering, approvals and the frozen document come in step 2/3.

export const CLIENT_TYPES = ["individual", "company"] as const;
export const OFFER_KINDS = ["domestic", "export"] as const;
// Lifecycle (product-model.md § 6, ADR-013): draft → sent → accepted | rejected | superseded;
// never-sent drafts may be discarded. "expired" is derived (sent and valid_until passed).
export const REVISION_STATUSES = [
  "draft",
  "discarded",
  "sent",
  "accepted",
  "rejected",
  "superseded",
] as const;
export const APPROVAL_DECISIONS = ["approved", "rejected"] as const;
export const LINE_KINDS = ["variant", "bundle", "custom"] as const;
export const MATERIALS = ["fabric", "leather"] as const;

export const clients = sqliteTable(
  "clients",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type", { enum: CLIENT_TYPES }).notNull(),
    // Person's full name or company name — as on the real offer ("Klienti").
    name: text("name").notNull(),
    phone: text("phone"),
    email: text("email"),
    address: text("address"),
    building: text("building"), // "Objekti", e.g. Banesë
    floor: text("floor"), // "Kati", e.g. 10 / ka lift
    vatNumber: text("vat_number"), // "Nr. TVSH" (companies)
    // ADR-031: the showroom the client belongs to (scopes who sees the client and its offers).
    showroomId: integer("showroom_id").references(() => showrooms.id, { onDelete: "restrict" }),
    anonymizedAt: text("anonymized_at"),
    createdBy: integer("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [check("clients_type_check", sql`${t.type} IN ('individual','company')`)],
);

export const offers = sqliteTable(
  "offers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // OF-YYYY-NNNN, given on send (ADR-029); NULL while never sent.
    number: text("number").unique(),
    clientId: integer("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    salespersonId: integer("salesperson_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    kind: text("kind", { enum: OFFER_KINDS }).notNull(),
    currency: text("currency").notNull(),
    // ADR-031: the client's showroom when the offer was created.
    showroomId: integer("showroom_id").references(() => showrooms.id, { onDelete: "restrict" }),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    check("offers_kind_check", sql`${t.kind} IN ('domestic','export')`),
    index("offers_salesperson_idx").on(t.salespersonId),
  ],
);

export const offerRevisions = sqliteTable(
  "offer_revisions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    offerId: integer("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "restrict" }),
    revisionNo: integer("revision_no").notNull(),
    status: text("status", { enum: REVISION_STATUSES }).notNull().default("draft"),
    locale: text("locale").notNull().default("sq"),
    designer: text("designer"), // "Dizajneri" (free text)
    deliveryText: text("delivery_text"), // "Data e liferimit": a date or "4-5 javë"
    notes: text("notes"), // "Sqarime"
    // Fixed amount in minor units (ADR-029), ≤ subtotal — checked in the use case.
    extraDiscountMinor: integer("extra_discount_minor").notNull().default(0),
    // Rules snapshotted per revision (domain/offers/rules.ts), so later changes never alter it.
    vatRateBp: integer("vat_rate_bp").notNull(),
    advanceBp: integer("advance_bp").notNull(),
    validDays: integer("valid_days").notNull(),
    // Frozen when sent (ADR-013): hash of the client-visible content, validity end, the complete
    // render input of the document, and who sent / decided it.
    contentHash: text("content_hash"),
    validUntil: text("valid_until"), // YYYY-MM-DD (Kosovo local date)
    sentAt: text("sent_at"),
    sentBy: integer("sent_by").references(() => users.id, { onDelete: "restrict" }),
    documentJson: text("document_json"),
    decidedAt: text("decided_at"), // client accepted / rejected
    decidedBy: integer("decided_by").references(() => users.id, { onDelete: "restrict" }),
    createdBy: integer("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    check(
      "offer_revisions_status_check",
      sql`${t.status} IN ('draft','discarded','sent','accepted','rejected','superseded')`,
    ),
    check("offer_revisions_extra_check", sql`${t.extraDiscountMinor} >= 0`),
    uniqueIndex("offer_revisions_no_unique").on(t.offerId, t.revisionNo),
    // At most one draft per offer (database.md invariant 7).
    uniqueIndex("offer_revisions_one_draft")
      .on(t.offerId)
      .where(sql`${t.status} = 'draft'`),
  ],
);

export const offerLines = sqliteTable(
  "offer_lines",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    revisionId: integer("revision_id")
      .notNull()
      .references(() => offerRevisions.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
    kind: text("kind", { enum: LINE_KINDS }).notNull(),
    sellableId: integer("sellable_id").references(() => sellables.id, { onDelete: "restrict" }),
    // The list row the price came from (NULL for custom lines).
    priceSourceId: integer("price_source_id").references(() => priceListItems.id, {
      onDelete: "restrict",
    }),
    groupLabel: text("group_label"), // subtotal group, e.g. "Dhoma e ndenjes"
    // Snapshot (ADR-013): what the document shows, never re-read from the catalog.
    displayCode: text("display_code"),
    name: text("name").notNull(),
    description: text("description"), // one "*…" line per row on the document
    material: text("material", { enum: MATERIALS }),
    materialText: text("material_text"), // e.g. "Monaco 14"
    dimensionsText: text("dimensions_text"),
    componentsJson: text("components_json"), // sets: [{ code, name, qty }]
    // Doors: chosen size and options with their prices, as added (ADR-030):
    // [{ group: "size" | "handle" | "hinge", code, label, priceMinor, standard }]
    optionsJson: text("options_json"),
    unitCode: text("unit_code").notNull(),
    qtyMilli: integer("qty_milli").notNull(),
    unitPriceMinor: integer("unit_price_minor").notNull(),
    discountBp: integer("discount_bp").notNull().default(0),
    grossMinor: integer("gross_minor").notNull(),
    discountMinor: integer("discount_minor").notNull(),
    netMinor: integer("net_minor").notNull(),
  },
  (t) => [
    check("offer_lines_kind_check", sql`${t.kind} IN ('variant','bundle','custom')`),
    // Custom lines are the only free-price path (database.md invariant 8).
    check("offer_lines_custom_check", sql`(${t.kind} = 'custom') = (${t.sellableId} IS NULL)`),
    // ponytail: pieces and sets are whole units; add unit precision when m/m² lines exist.
    check(
      "offer_lines_qty_check",
      sql`${t.qtyMilli} > 0 AND ${t.qtyMilli} <= 1000000000 AND ${t.qtyMilli} % 1000 = 0`,
    ),
    check(
      "offer_lines_money_check",
      sql`${t.unitPriceMinor} >= 0 AND ${t.discountBp} BETWEEN 0 AND 10000
        AND ${t.netMinor} = ${t.grossMinor} - ${t.discountMinor} AND ${t.netMinor} >= 0`,
    ),
    index("offer_lines_revision_idx").on(t.revisionId, t.position),
  ],
);

export const offerEvents = sqliteTable(
  "offer_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    offerId: integer("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "restrict" }),
    revisionId: integer("revision_id").references(() => offerRevisions.id, {
      onDelete: "restrict",
    }),
    event: text("event").notNull(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    dataJson: text("data_json"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("offer_events_offer_idx").on(t.offerId)],
);

/** The only place an approval exists (database.md invariant 6): append-only, bound to a hash. */
export const offerApprovals = sqliteTable(
  "offer_approvals",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    revisionId: integer("revision_id")
      .notNull()
      .references(() => offerRevisions.id, { onDelete: "restrict" }),
    contentHash: text("content_hash").notNull(),
    decision: text("decision", { enum: APPROVAL_DECISIONS }).notNull(),
    note: text("note"),
    decidedBy: integer("decided_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    check("offer_approvals_decision_check", sql`${t.decision} IN ('approved','rejected')`),
    index("offer_approvals_revision_idx").on(t.revisionId),
  ],
);

/** OF-YYYY-NNNN: one counter per calendar year (Kosovo local time), allocated on send. */
export const offerNumberCounters = sqliteTable("offer_number_counters", {
  year: integer("year").primaryKey(),
  last: integer("last").notNull(),
});
