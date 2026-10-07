import { describe, expect, it } from "vitest";
import { formatDay, parseDay } from "@/lib/shared/dates";

describe("dates as written in Kosovo", () => {
  it("shows DD.MM.YYYY; timestamps in Kosovo local time", () => {
    expect(formatDay("2026-10-05")).toBe("05.10.2026");
    expect(formatDay("2026-10-04T22:30:00.000Z")).toBe("05.10.2026"); // 00:30 in Prishtina
    expect(formatDay(null)).toBe("");
  });
  it("reads what people type; impossible dates are rejected", () => {
    expect(parseDay("5.10.2026")).toBe("2026-10-05");
    expect(parseDay("05/10/2026")).toBe("2026-10-05");
    expect(parseDay("2026-10-05")).toBe("2026-10-05");
    expect(parseDay("31.02.2026")).toBe("");
    expect(parseDay("10/05")).toBe("");
  });
});
