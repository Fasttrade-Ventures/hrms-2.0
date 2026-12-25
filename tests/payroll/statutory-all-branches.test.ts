import { describe, expect, it } from "vitest";

function uniqueCodes(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.map((value) => (value ?? "").trim()).filter(Boolean))];
}

/** Same rule as resolveBranchEmployerCodes(null): all-branches export needs one employer number. */
export function allBranchesEmployerCodes(branches: Array<{ epf: string | null; socso: string | null; lhdn: string | null }>) {
  const epf = uniqueCodes(branches.map((branch) => branch.epf));
  const socso = uniqueCodes(branches.map((branch) => branch.socso));
  const lhdn = uniqueCodes(branches.map((branch) => branch.lhdn));
  if (epf.length > 1 || socso.length > 1 || lhdn.length > 1) {
    throw new Error("Branches have different EPF, SOCSO or LHDN employer numbers. Export statutory files per branch.");
  }
  return { epf: epf[0] ?? "", socso: socso[0] ?? "", lhdn: lhdn[0] ?? "" };
}

describe("statutory export across all branches", () => {
  it("uses the shared employer numbers when every branch matches", () => {
    expect(
      allBranchesEmployerCodes([
        { epf: "111", socso: "S1", lhdn: "E1" },
        { epf: "111", socso: "S1", lhdn: "E1" },
      ]),
    ).toEqual({ epf: "111", socso: "S1", lhdn: "E1" });
  });

  it("refuses a combined file when branches have different employer numbers", () => {
    expect(() =>
      allBranchesEmployerCodes([
        { epf: "111", socso: "S1", lhdn: "E1" },
        { epf: "222", socso: "S1", lhdn: "E1" },
      ]),
    ).toThrow(/per branch/);
  });
});
