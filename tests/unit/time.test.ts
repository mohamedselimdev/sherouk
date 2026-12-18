import { describe, expect, it } from "vitest";
import { cairoDateTime, cairoDay } from "../../server/time";

describe("Cairo time", () => {
  it("shifts to the local date, in winter and in summer", () => {
    expect(cairoDateTime(new Date("2026-01-15T22:30:00Z"))).toBe("2026-01-16 00:30");
    expect(cairoDateTime(new Date("2026-07-15T21:30:00Z"))).toBe("2026-07-16 00:30");
    expect(cairoDay(new Date("2026-01-15T21:59:00Z"))).toBe("2026-01-15");
  });
});
