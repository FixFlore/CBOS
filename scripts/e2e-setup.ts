import fs from "node:fs";
import path from "node:path";
import { E2E_ENV } from "../tests/e2e/env";

for (const [k, v] of Object.entries(E2E_ENV)) process.env[k] ??= v;

// Prepares an isolated end-to-end environment under data/e2e (never the real database) with two
// users and a small SYNTHETIC image library. Only deletes its own data/e2e* directories.
const root = path.resolve("data");
const dataDir = path.resolve(process.env.DATA_DIR ?? "data/e2e");
const libDir = path.resolve("data/e2e-library");
for (const d of [dataDir, libDir]) {
  if (!d.startsWith(path.join(root, "e2e")))
    throw new Error(`Refusing to reset unexpected directory: ${d}`);
  fs.rmSync(d, { recursive: true, force: true });
}

const { loadConfig } = await import("@/server/config");
const { openDatabase } = await import("@/server/db/client");
const { runMigrations } = await import("@/server/db/migrate");
const { createFirstOwner, createUser } = await import("@/server/usecases/users");
const { ingestFolder } = await import("@/server/usecases/media/ingest");
const { importCatalog } = await import("@/server/usecases/catalog");
const { importDoors } = await import("@/server/usecases/doors");
const { setCompanyImage, updateCompanySettings } = await import("@/server/usecases/company");
const { makeJpeg, makePng } = await import("../tests/helpers/images");

const config = loadConfig({ ...process.env, DATA_DIR: dataDir });
await runMigrations({
  databasePath: config.databasePath,
  backupDir: path.join(dataDir, "backups"),
  backupKey: null,
});
const db = openDatabase(config.databasePath);
const owner = await createFirstOwner(
  { db, config },
  { name: "Olta Owner", email: "owner@e2e.test", password: process.env.E2E_OWNER_PASSWORD! },
);
const ownerP = {
  userId: owner.id,
  role: "owner" as const,
  name: owner.name,
  email: owner.email,
  sessionTokenHash: null,
};
const ctx = { db, config, principal: ownerP, requestId: "e2e", ip: "local" };
await createUser(ctx, {
  name: "Sami Sales",
  email: "sales@e2e.test",
  password: process.env.E2E_SALES_PASSWORD!,
  role: "sales",
  showroomIds: [1], // Prishtina (migration 0013)
});

await makeJpeg(path.join(libDir, "Door", "Bella", "25252.jpg"), { seed: 1, gps: true });
fs.mkdirSync(path.join(libDir, "Door", "Merano"), { recursive: true });
fs.copyFileSync(
  path.join(libDir, "Door", "Bella", "25252.jpg"),
  path.join(libDir, "Door", "Merano", "25252.jpg"),
);
await makeJpeg(path.join(libDir, "Sofa", "Astana Sofa", "front.jpg"), { seed: 2, exif: true });
await makeJpeg(path.join(libDir, "Sofa", "Astana Sofa", "front-small.jpg"), {
  seed: 2,
  width: 320,
  height: 240,
  quality: 60,
});
await makePng(path.join(libDir, "Kitchen", "Adore", "front.png"), 3);
// One real-fabric sample (colour "01" of the Davis Adventure collection).
await makeJpeg(
  path.join(libDir, "Sofa Fabrics", "Davis - Adventure", "ADVENTURE - Adventure 01.jpg"),
  {
    seed: 5,
  },
);
const r = await ingestFolder(ctx, { rootPath: libDir, mode: "reference" });
// The real sofa data sheet (ADR-028), so e2e runs against the same catalog as the showroom.
importCatalog(ctx, JSON.parse(fs.readFileSync("scripts/seed/sofas-2026-09-30.json", "utf8")));
importDoors(ctx, JSON.parse(fs.readFileSync("scripts/seed/doors-2026-10-01.json", "utf8")));
// Ciao Berto's company and logo (ADR-035), as on the live install.
const company = JSON.parse(fs.readFileSync("scripts/seed/ciao-berto/company.json", "utf8")) as {
  images?: unknown;
};
delete company.images;
updateCompanySettings(ctx, company);
setCompanyImage(ctx, {
  field: "logo",
  bytes: new Uint8Array(fs.readFileSync("scripts/seed/ciao-berto/logo.svg")),
});
db.$client.close();
console.log(
  `e2e ready: ${r.assetsNew} assets, ${r.nearDuplicateCandidates} near-duplicate candidates`,
);
