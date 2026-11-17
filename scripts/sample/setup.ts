import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fail, loadEnv } from "../_cli";

// BOLD OS sample install (ADR-035): a fictional furniture company with generated data, used to
// show the product. No Ciao Berto data. Run on a NEW, separate data directory:
//   npm run sample:setup   (always uses ./data-sample; refuses if it already has users)
// Then start it with `npm run sample:dev` (port 3200). Logins: data-sample/SAMPLE-LOGINS.txt.
process.env.DATA_DIR = "./data-sample";
delete process.env.DATABASE_PATH;
loadEnv();
const { getConfig } = await import("@/server/config");
const { openDatabase } = await import("@/server/db/client");
const { runMigrations } = await import("@/server/db/migrate");
const { configureLogger } = await import("@/server/logger");
const { createFirstOwner, createUser } = await import("@/server/usecases/users");
const { listShowroomsFor, updateShowroomDetails } = await import("@/server/usecases/access");
const { setCompanyImage, updateCompanySettings } = await import("@/server/usecases/company");
const { ingestFolder } = await import("@/server/usecases/media/ingest");
const { importCatalog } = await import("@/server/usecases/catalog");
const { importDoors, syncDoorHandles } = await import("@/server/usecases/doors");
const { createClient } = await import("@/server/usecases/offers");
const { users } = await import("@/server/db/schema");
const sharp = (await import("sharp")).default;

const config = getConfig();
// Never touch a real install: the sample lives only in a directory named data-sample.
if (!/data-sample/.test(config.databasePath))
  fail(`DATA_DIR must point to ./data-sample (database would be ${config.databasePath})`);
const here = path.dirname(fileURLToPath(import.meta.url));
const photos = path.resolve("data-sample-photos");

try {
  configureLogger({ level: config.logLevel, dir: path.join(config.dataDir, "logs") });
  await runMigrations({
    databasePath: config.databasePath,
    backupDir: path.join(config.dataDir, "backups"),
    backupKey: config.backupKey,
  });
  const db = openDatabase(config.databasePath);
  if (db.select().from(users).all().length)
    fail("Sample already set up — delete data-sample to rebuild.");

  // ---- users and showrooms ----
  const pw = () => crypto.randomBytes(12).toString("base64url");
  const ownerPw = pw();
  const salesPw = pw();
  const o = await createFirstOwner(
    { db, config },
    { name: "Demo Owner", email: "owner@demo-living.example", password: ownerPw },
  );
  const ctx = {
    db,
    config,
    principal: {
      userId: o.id,
      role: "owner",
      name: o.name,
      email: o.email,
      sessionTokenHash: null,
    },
    requestId: `sample-${crypto.randomUUID()}`,
    ip: "local-cli",
  };
  const names = [
    ["Salloni Qendër", "Rr. Shembull 1, Prishtinë"],
    ["Salloni Lindje", "Rr. Shembull 20, Gjilan"],
  ];
  const rooms = listShowroomsFor(ctx);
  rooms.forEach((r, i) => {
    const [name, address] = names[i] ?? [`Salloni ${i + 1}`, ""];
    updateShowroomDetails(ctx, { id: r.id, name, address, active: true });
  });
  await createUser(ctx, {
    name: "Demo Sales",
    email: "sales@demo-living.example",
    password: salesPw,
    role: "sales",
    showroomIds: [rooms[0]!.id],
  });
  fs.writeFileSync(
    path.join(config.dataDir, "SAMPLE-LOGINS.txt"),
    `BOLD OS sample (fictional data)\nowner@demo-living.example  ${ownerPw}\nsales@demo-living.example  ${salesPw}\n`,
  );

  // ---- company ----
  const { images, ...company } = JSON.parse(
    fs.readFileSync(path.join(here, "company.json"), "utf8"),
  ) as { images: Record<string, string> };
  updateCompanySettings(ctx, company);
  for (const [field, file] of Object.entries(images))
    setCompanyImage(ctx, { field, bytes: new Uint8Array(fs.readFileSync(path.join(here, file))) });

  // ---- placeholder photos (generated), ingested like a real image library ----
  const placeholder = async (folder: string, file: string, w: number, h: number, shape: string) => {
    const label = folder.split("/").pop()!;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
      <rect width="100%" height="100%" fill="#f4efe6"/>${shape}
      <text x="50%" y="${h - 70}" text-anchor="middle" font-family="Georgia, serif" font-size="${Math.round(w / 18)}" fill="#2b2b2b">${label}</text>
      <text x="50%" y="${h - 30}" text-anchor="middle" font-family="Arial" font-size="${Math.round(w / 50)}" fill="#8a8a8a">SAMPLE PHOTO</text></svg>`;
    fs.mkdirSync(path.join(photos, folder), { recursive: true });
    await sharp(Buffer.from(svg))
      .jpeg({ quality: 85 })
      .toFile(path.join(photos, folder, file));
  };
  const sofaShape = (c: string) =>
    `<rect x="200" y="420" width="1200" height="300" rx="40" fill="${c}"/><rect x="260" y="300" width="1080" height="180" rx="40" fill="${c}" opacity=".85"/><rect x="150" y="380" width="120" height="340" rx="40" fill="${c}"/><rect x="1330" y="380" width="120" height="340" rx="40" fill="${c}"/><rect x="230" y="720" width="30" height="80" fill="#6b5b4b"/><rect x="1340" y="720" width="30" height="80" fill="#6b5b4b"/>`;
  const doorShape = (c: string) =>
    `<rect x="200" y="160" width="400" height="1200" fill="#d9d2c5"/><rect x="230" y="190" width="340" height="1170" fill="${c}"/><circle cx="530" cy="800" r="16" fill="#2b2b2b"/>`;
  const handleShape = `<rect x="330" y="250" width="140" height="140" rx="12" fill="#2b2b2b"/><rect x="380" y="290" width="300" height="50" rx="20" fill="#2b2b2b"/>`;

  const sofas = [
    { name: "Orion", colour: "#8a9a8b", kind: "sofa" as const, base: 899 },
    { name: "Selene", colour: "#b59f86", kind: "sofa" as const, base: 1090 },
    { name: "Vela", colour: "#6f7f95", kind: "sofa" as const, base: 760 },
    { name: "Kora", colour: "#a07a6a", kind: "corner" as const, base: 1490 },
  ];
  for (const s of sofas)
    await placeholder(
      `Sofa/${s.name}${s.kind === "corner" ? " Corner" : ""}`,
      "front.jpg",
      1600,
      1200,
      sofaShape(s.colour),
    );
  const doors = [
    { name: "Arta", colour: "#e9e4da", price: 320 },
    { name: "Drin", colour: "#7a6a58", price: 390 },
    { name: "Sharr", colour: "#3c3c3c", price: 450 },
  ];
  for (const d of doors)
    await placeholder(`Dyer/${d.name}`, "front.jpg", 800, 1600, doorShape(d.colour));
  const handles = [
    { code: "H1", sq: "E zezë — rozetë katrore", en: "Black — square rose", price: 20 },
    { code: "H2", sq: "Krom — rozetë e rrumbullakët", en: "Chrome — round rose", price: 25 },
    { code: "H3", sq: "E zezë — minimaliste", en: "Black — minimal", price: 35 },
  ];
  for (const h of handles)
    await placeholder(`Dyer/Doreza/${h.code}`, "handle.jpg", 800, 800, handleShape);
  await ingestFolder(ctx, { rootPath: photos });

  // ---- catalog ----
  const piece = (sq: string, en: string, w: number, price: number) => ({
    labelSq: sq,
    labelEn: en,
    code: null,
    widthCm: w,
    depthCm: 95,
    heightCm: 82,
    priceEur: price,
  });
  importCatalog(ctx, {
    sourceRef: "BOLD OS sample data (fictional)",
    products: sofas.map((s) => ({
      name: s.name,
      kind: s.kind,
      photoFolder: null,
      details: [{ sq: "Shembull — të dhëna fiktive", en: "Sample — fictional data" }],
      notes: [],
      pieces:
        s.kind === "corner"
          ? [piece("Divan këndor", "Corner sofa", 290, s.base)]
          : [
              piece("Divan 3-vendësh", "3-seat sofa", 220, s.base),
              piece("Divan 2-vendësh", "2-seat sofa", 170, Math.round(s.base * 0.8)),
              piece("Kolltuk", "Armchair", 95, Math.round(s.base * 0.45)),
            ],
      sets:
        s.kind === "corner"
          ? []
          : [
              {
                labelSq: "Set 3+2+1",
                labelEn: "Set 3+2+1",
                components: [
                  [0, 1],
                  [1, 1],
                  [2, 1],
                ],
                priceEur: Math.round(s.base * 2.1),
              },
            ],
    })),
  });
  importDoors(ctx, {
    sourceRef: "BOLD OS sample data (fictional)",
    options: [
      {
        group: "hinge",
        code: "C1",
        labelSq: "Menteshë standarde",
        labelEn: "Standard hinge",
        photoFolder: null,
        priceEur: null,
      },
    ],
    doors: doors.map((d) => ({
      name: d.name,
      code: null,
      priceEur: d.price,
      widthCm: 80,
      heightCm: 210,
      photoFolder: `Dyer/${d.name}`,
      details: [{ sq: "Shembull — të dhëna fiktive", en: "Sample — fictional data" }],
      standardHandle: null,
      standardHinge: "C1",
    })),
  });
  syncDoorHandles(ctx, {
    sourceRef: "BOLD OS sample data (fictional)",
    handles: handles.map((h) => ({
      code: h.code,
      labelSq: h.sq,
      labelEn: h.en,
      priceEur: h.price,
      photoFolder: `Dyer/Doreza/${h.code}`,
    })),
  });

  // ---- clients ----
  createClient(ctx, {
    type: "individual",
    name: "Arben Shembulli",
    phone: "+383 44 111 111",
    showroomId: rooms[0]!.id,
  });
  createClient(ctx, {
    type: "individual",
    name: "Vjosa Demo",
    phone: "+383 45 222 222",
    showroomId: rooms[1]?.id ?? rooms[0]!.id,
  });
  createClient(ctx, {
    type: "company",
    name: "Hotel Shembull Sh.p.k",
    phone: "+383 38 333 333",
    vatNumber: "000000001",
    showroomId: rooms[0]!.id,
  });

  db.$client.close();
  console.log(`✔ BOLD OS sample ready in ${config.dataDir}`);
  console.log(`  Logins: ${path.join(config.dataDir, "SAMPLE-LOGINS.txt")}`);
  console.log("  Start: npm run sample:dev  → http://127.0.0.1:3200");
} catch (e) {
  fail((e as Error).stack ?? (e as Error).message);
}
