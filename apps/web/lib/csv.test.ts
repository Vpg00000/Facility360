import { describe, expect, it } from "vitest";
import { safeFilename, toCsv } from "./csv";

describe("toCsv — formula injection protection", () => {
  it("prefixes formula-leading strings with a quote", () => {
    const csv = toCsv(["Name"], [["=HYPERLINK(\"http://evil\")"]]);
    expect(csv).toContain("'=HYPERLINK");
  });

  it("protects +, -, @ and tab/space-smuggled formulas", () => {
    for (const payload of ["+SUM(1,2)", "-1+2", "@SUM(A1)", "\t=cmd", "   +1", "\r\n=1+1"]) {
      const csv = toCsv(["V"], [[payload]]);
      const cell = csv.split("\r\n")[1];
      // Quoted cells wrap the protected value — strip the outer quote first.
      expect(cell.replace(/^"/, "")).toMatch(/^'/);
    }
  });

  it("protects formula-like headers too", () => {
    const csv = toCsv(["=1+1"], [["ok"]]);
    expect(csv.split("\r\n")[0]).toBe("'=1+1");
  });

  it("preserves legitimate negative numbers", () => {
    const csv = toCsv(["Amount"], [[-4500.5]]);
    expect(csv.split("\r\n")[1]).toBe("-4500.5");
  });

  it("preserves normal strings, commas, quotes and newlines", () => {
    const csv = toCsv(["A", "B"], [["plain", 'say "hi", ok'], ["line1\nline2", "x"]]);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("A,B");
    expect(lines[1]).toBe('plain,"say ""hi"", ok"');
    expect(lines[2]).toBe('"line1\nline2",x');
  });

  it("handles INR amounts and unicode content", () => {
    const csv = toCsv(["विवरण", "राशि"], [["रखरखाव शुल्क", 12500], ["किराया", -3000]]);
    const lines = csv.split("\r\n");
    expect(lines[1]).toBe("रखरखाव शुल्क,12500");
    expect(lines[2]).toBe("किराया,-3000");
  });

  it("handles null/undefined/empty safely", () => {
    const csv = toCsv(["A", "B"], [[null, undefined], ["", "  "]]);
    expect(csv).toContain("\r\n,");
    expect(csv).toContain("  ");
  });
});

describe("safeFilename", () => {
  it("strips path separators and control chars", () => {
    expect(safeFilename("../../etc/passwd.csv")).toBe(".._.._etc_passwd.csv");
    expect(safeFilename("a/b\\c:d*e?f\"g<h>i|j")).not.toMatch(/[\\/:*?"<>|]/);
    expect(safeFilename("")).toBe("export.csv");
    expect(safeFilename("   ")).toBe("export.csv");
  });
});
