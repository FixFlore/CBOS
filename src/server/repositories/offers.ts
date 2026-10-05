import { and, asc, desc, eq, isNull, max, sql } from "drizzle-orm";
import type { Db } from "../db/client";
import { clients, offerEvents, offerLines, offerRevisions, offers, users } from "../db/schema";

// Query-only data access for clients & offers (bertoos-database rule 2). Imported only by use cases.
type Tx = Pick<Db, "select" | "insert" | "update" | "delete">;

// ---- clients ----------------------------------------------------------------------------

export type ClientValues = {
  type: "individual" | "company";
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  building: string | null;
  floor: string | null;
  vatNumber: string | null;
  showroomId: number | null;
};

export function listClientRows(db: Tx) {
  return db
    .select()
    .from(clients)
    .where(isNull(clients.anonymizedAt))
    .orderBy(asc(clients.name), asc(clients.id))
    .all();
}

export function findClient(db: Tx, id: number) {
  return db.select().from(clients).where(eq(clients.id, id)).get();
}

export function insertClient(db: Tx, v: ClientValues & { createdBy: number; now: string }) {
  return db
    .insert(clients)
    .values({ ...v, createdAt: v.now, updatedAt: v.now })
    .returning()
    .get();
}

export function updateClient(db: Tx, id: number, version: number, v: ClientValues, now: string) {
  return db
    .update(clients)
    .set({ ...v, version: version + 1, updatedAt: now })
    .where(and(eq(clients.id, id), eq(clients.version, version)))
    .returning()
    .get();
}

// ---- offers -----------------------------------------------------------------------------

export function insertOffer(db: Tx, v: typeof offers.$inferInsert) {
  return db.insert(offers).values(v).returning().get();
}

export function insertRevision(db: Tx, v: typeof offerRevisions.$inferInsert) {
  return db.insert(offerRevisions).values(v).returning().get();
}

export function findOffer(db: Tx, id: number) {
  return db.select().from(offers).where(eq(offers.id, id)).get();
}

/** The newest revision of an offer (the draft while one exists). */
export function latestRevision(db: Tx, offerId: number) {
  return db
    .select()
    .from(offerRevisions)
    .where(eq(offerRevisions.offerId, offerId))
    .orderBy(desc(offerRevisions.revisionNo))
    .limit(1)
    .get();
}

/** Bumps the revision version if it still matches (optimistic concurrency); undefined if not. */
export function touchRevision(
  db: Tx,
  id: number,
  version: number,
  set: Partial<typeof offerRevisions.$inferInsert>,
  now: string,
) {
  return db
    .update(offerRevisions)
    .set({ ...set, version: version + 1, updatedAt: now })
    .where(
      and(
        eq(offerRevisions.id, id),
        eq(offerRevisions.version, version),
        eq(offerRevisions.status, "draft"),
      ),
    )
    .returning()
    .get();
}

export function listLines(db: Tx, revisionId: number) {
  return db
    .select()
    .from(offerLines)
    .where(eq(offerLines.revisionId, revisionId))
    .orderBy(asc(offerLines.position), asc(offerLines.id))
    .all();
}

export function nextLinePosition(db: Tx, revisionId: number) {
  const r = db
    .select({ p: max(offerLines.position) })
    .from(offerLines)
    .where(eq(offerLines.revisionId, revisionId))
    .get();
  return (r?.p ?? 0) + 1;
}

export function insertLine(db: Tx, v: typeof offerLines.$inferInsert) {
  return db.insert(offerLines).values(v).returning().get();
}

export function updateLine(
  db: Tx,
  id: number,
  revisionId: number,
  set: Partial<typeof offerLines.$inferInsert>,
) {
  return db
    .update(offerLines)
    .set(set)
    .where(and(eq(offerLines.id, id), eq(offerLines.revisionId, revisionId)))
    .returning()
    .get();
}

export function deleteLine(db: Tx, id: number, revisionId: number) {
  return db
    .delete(offerLines)
    .where(and(eq(offerLines.id, id), eq(offerLines.revisionId, revisionId)))
    .returning()
    .get();
}

export function insertOfferEvent(db: Tx, v: typeof offerEvents.$inferInsert) {
  db.insert(offerEvents).values(v).run();
}

/** Offer list rows: latest revision, client, salesperson and the sum of line nets. */
export function listOfferRows(db: Pick<Db, "all">) {
  return db.all<{
    id: number;
    number: string | null;
    kind: "domestic" | "export";
    currency: string;
    clientName: string;
    salespersonId: number;
    salespersonName: string;
    showroomId: number | null;
    status: "draft" | "discarded";
    revisionNo: number;
    extraDiscountMinor: number;
    subtotalMinor: number;
    updatedAt: string;
  }>(sql`
    SELECT o.id, o.number, o.kind, o.currency, c.name AS clientName,
           o.salesperson_id AS salespersonId, u.name AS salespersonName,
           o.showroom_id AS showroomId,
           r.status, r.revision_no AS revisionNo, r.extra_discount_minor AS extraDiscountMinor,
           coalesce((SELECT sum(l.net_minor) FROM offer_lines l WHERE l.revision_id = r.id), 0)
             AS subtotalMinor,
           r.updated_at AS updatedAt
    FROM ${offers} o
    JOIN ${clients} c ON c.id = o.client_id
    JOIN ${users} u ON u.id = o.salesperson_id
    JOIN ${offerRevisions} r ON r.id = (
      SELECT r2.id FROM offer_revisions r2 WHERE r2.offer_id = o.id
      ORDER BY r2.revision_no DESC LIMIT 1)
    ORDER BY r.updated_at DESC, o.id DESC`);
}

export function findUserName(db: Tx, id: number) {
  return db.select({ name: users.name }).from(users).where(eq(users.id, id)).get()?.name ?? "?";
}
