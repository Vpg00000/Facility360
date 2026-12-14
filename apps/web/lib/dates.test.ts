import { describe, expect, it } from "vitest";
import {
  DEFAULT_TIMEZONE,
  finiteNumber,
  recentDayKeys,
  timezoneLabel,
  zonedDateKey,
  zonedMonthKey,
} from "./dates";

describe("zonedDateKey", () => {
  it("keeps an India-midnight check-in on the correct local date", () => {
    // 2025-06-15T18:30:00Z == 2025-06-16 00:00 IST — must be the 16th, not the 15th.
    expect(zonedDateKey("2025-06-15T18:30:00.000Z", "Asia/Kolkata")).toBe("2025-06-16");
    // Same instant is still the 15th in UTC.
    expect(zonedDateKey("2025-06-15T18:30:00.000Z", "UTC")).toBe("2025-06-15");
  });

  it("handles timestamps close to UTC midnight", () => {
    expect(zonedDateKey("2025-01-01T05:00:00.000Z", "Asia/Kolkata")).toBe("2025-01-01"); // 10:30 IST
    expect(zonedDateKey("2024-12-31T19:00:00.000Z", "Asia/Kolkata")).toBe("2025-01-01"); // 00:30 IST next day
  });

  it("respects different property timezones", () => {
    const iso = "2025-03-10T05:30:00.000Z";
    expect(zonedDateKey(iso, "Asia/Kolkata")).toBe("2025-03-10"); // 11:00 IST
    expect(zonedDateKey(iso, "America/New_York")).toBe("2025-03-10"); // 00:30 EST? actually 01:30 EDT
    expect(zonedDateKey("2025-03-10T02:30:00.000Z", "America/New_York")).toBe("2025-03-09"); // 21:30 EST prev day
  });

  it("returns null for invalid, missing and empty inputs", () => {
    expect(zonedDateKey("not-a-date")).toBeNull();
    expect(zonedDateKey(null)).toBeNull();
    expect(zonedDateKey(undefined)).toBeNull();
    expect(zonedDateKey("")).toBeNull();
  });
});

describe("zonedMonthKey", () => {
  it("groups by calendar month in the reporting timezone", () => {
    // Last instant of Feb in Kolkata is still March in UTC? Check boundary:
    expect(zonedMonthKey("2025-02-28T18:30:00.000Z", "Asia/Kolkata")).toBe("2025-03"); // 00:00 Mar 1 IST
    expect(zonedMonthKey("2025-02-28T18:30:00.000Z", "UTC")).toBe("2025-02");
  });

  it("handles year boundary", () => {
    expect(zonedMonthKey("2024-12-31T18:30:00.000Z", "Asia/Kolkata")).toBe("2025-01");
    expect(zonedDateKey("2024-12-31T18:30:00.000Z", "Asia/Kolkata")).toBe("2025-01-01");
  });
});

describe("recentDayKeys", () => {
  it("returns n consecutive day keys ending today in the timezone", () => {
    const keys = recentDayKeys(3, "UTC", new Date("2025-06-15T12:00:00Z"));
    expect(keys).toEqual(["2025-06-13", "2025-06-14", "2025-06-15"]);
  });

  it("uses the timezone's today, not UTC's", () => {
    // 2025-06-15T19:00Z is already 2025-06-16 in Kolkata.
    const keys = recentDayKeys(1, "Asia/Kolkata", new Date("2025-06-15T19:00:00Z"));
    expect(keys).toEqual(["2025-06-16"]);
  });
});

describe("finiteNumber / timezoneLabel", () => {
  it("coerces safely", () => {
    expect(finiteNumber("12.5")).toBe(12.5);
    expect(finiteNumber(-3)).toBe(-3);
    expect(finiteNumber("abc")).toBeNull();
    expect(finiteNumber(null)).toBeNull();
    expect(finiteNumber(undefined)).toBeNull();
    expect(finiteNumber(NaN)).toBeNull();
  });

  it("labels timezones", () => {
    expect(timezoneLabel("Asia/Kolkata")).toBe("GMT+5:30");
    expect(timezoneLabel(DEFAULT_TIMEZONE)).toBeTruthy();
    expect(timezoneLabel("Not/AZone")).toBe("Not/AZone");
  });
});
