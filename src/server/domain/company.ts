import { z } from "zod";

// The company running this install (ADR-035). Text fields as printed on the company's documents;
// images as data URLs (rendered only through <img>, so an SVG cannot run scripts).

const text = (max: number) => z.string().trim().max(max).default("");

// ~700 KB of base64 ≈ 512 KB image; a logo needs far less.
const image = z
  .string()
  .max(700_000)
  .regex(/^(data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+)?$/, "image")
  .default("");

export const companySettingsSchema = z.object({
  // Product name shown as the app name, e.g. "BertoOS" (Ciao Berto) or "BOLD OS" (others).
  productName: z.string().trim().min(1).max(40).default("BOLD OS"),
  // Brand shown on the login screen, app shell and documents.
  name: z.string().trim().min(1).max(80).default("BOLD OS"),
  slogan: text(120),
  legalName: text(120),
  address: text(200),
  headquarters: text(200),
  nui: text(40),
  vatNumber: text(40),
  phone: text(80),
  email: text(120),
  web: text(120),
  // Seller signature label on offers; empty = legal name.
  signatureName: text(120),
  banks: z
    .array(
      z.object({ bank: z.string().trim().min(1).max(80), iban: z.string().trim().min(1).max(40) }),
    )
    .max(12)
    .default([]),
  exportBanks: z
    .array(
      z.object({
        bank: z.string().trim().min(1).max(80),
        iban: z.string().trim().min(1).max(40),
        swift: z.string().trim().max(20).default(""),
        address: z.string().trim().max(200).default(""),
      }),
    )
    .max(6)
    .default([]),
  accent: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#a8834e"),
  logo: image, // for light backgrounds
  logoOnDark: image, // optional; login panel and other dark backgrounds
  documentLogo: image, // optional; offer document
  catalogLogo: image, // optional; catalog document (e.g. logo with tagline)
  documentBackground: image, // optional; faint mark behind the offer document
});

export type CompanySettings = z.infer<typeof companySettingsSchema>;

/** A fresh install before the owner fills Settings → Company. */
export const DEFAULT_COMPANY: CompanySettings = companySettingsSchema.parse({});

/**
 * What a sent offer freezes (ADR-013). Same shape as the constants used before ADR-035, so
 * revisions sent before it read unchanged: `name` is the legal name.
 */
export function documentDetails(c: CompanySettings) {
  return {
    name: c.legalName || c.name,
    address: c.address,
    headquarters: c.headquarters,
    nui: c.nui,
    vatNumber: c.vatNumber,
    phone: c.phone,
    email: c.email,
    web: c.web,
    banks: c.banks,
    exportBanks: c.exportBanks.map((b) => ({ ...b })),
    signatureName: c.signatureName || c.legalName || c.name,
  };
}
export type CompanyDocumentDetails = ReturnType<typeof documentDetails>;

/** Public brand (login screen, app shell, page title): no legal or bank data. */
export function brandOf(c: CompanySettings) {
  return {
    productName: c.productName,
    name: c.name,
    slogan: c.slogan,
    accent: c.accent,
    logo: c.logo,
    logoOnDark: c.logoOnDark || c.logo,
    documentLogo: c.documentLogo || c.logo,
    catalogLogo: c.catalogLogo || c.documentLogo || c.logo,
    documentBackground: c.documentBackground,
  };
}
export type Brand = ReturnType<typeof brandOf>;
