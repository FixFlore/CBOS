// Company details printed on offers (owner, 2026-09-30: offer sheet + the real offer PDF; C10).
// ponytail: constants until a settings screen exists; every sent offer will snapshot them (ADR-013).

export const COMPANY = {
  // Owner, 2026-09-30: details as in the owner's document design ("porposal design.pdf").
  name: "Berto SH.P.K",
  address: "Fshati Begaj, 42000, Vushtrri",
  headquarters:
    "Ciao Berto Head Quarter | Km 2, Prishtinë - Mitrovicë / 10000 Prishtinë - Republic of Kosovo",
  nui: "810690372",
  vatNumber: "330040543",
  phone: "045 196 196 / 049 999 908",
  email: "info@ciaoberto.com",
  web: "www.ciaoberto.com",
  // Domestic offers list every account; export offers the two with SWIFT (as on the real offers).
  banks: [
    { bank: "ProCredit Bank", iban: "XK051160025116000196" },
    { bank: "Banka Ekonomike", iban: "XK051405000004719805" },
    { bank: "TEB Bank", iban: "XK052016000003472487" },
    { bank: "NLB Bank", iban: "XK051707001010567351" },
    { bank: "Raiffeisen Bank", iban: "XK051503011000262037" },
    { bank: "BKT", iban: "XK051951427278031165" },
    { bank: "Pri Bank", iban: "XK052410130100029230" },
  ],
  exportBanks: [
    {
      bank: "ProCredit Bank Kosova",
      iban: "XK051160025116000196",
      swift: "MBKOXKPRXXX",
      address: "Head Quarters Mother Teresa 16, Kosovo",
    },
    {
      bank: "Raiffeisen Bank",
      iban: "XK051503011000262037",
      swift: "RBKOXKPRXXX",
      address: "UCK no 51, Pristina, Kosovo",
    },
  ],
} as const;
