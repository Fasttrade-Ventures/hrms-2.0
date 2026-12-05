import { describe, expect, it } from "vitest";

import { recognitionKind, recognitionPost } from "./post";

describe("recognition", () => {
  it("marks a manager note and a peer note", () => {
    expect(recognitionKind({ authorIsManager: true })).toBe("manager");
    expect(
      recognitionPost({
        fromEmployeeId: "mgr",
        toEmployeeId: "emp",
        authorIsManager: false,
        body: "  Covered the close.  ",
      }),
    ).toEqual({ kind: "peer", body: "Covered the close." });
  });

  it("rejects a self note and a blank note", () => {
    expect(() =>
      recognitionPost({
        fromEmployeeId: "emp",
        toEmployeeId: "emp",
        authorIsManager: false,
        body: "Thanks",
      }),
    ).toThrow("You cannot recognize yourself.");
    expect(() =>
      recognitionPost({
        fromEmployeeId: "a",
        toEmployeeId: "b",
        authorIsManager: true,
        body: " ",
      }),
    ).toThrow("Recognition note is required.");
  });

  it("rejects a note longer than 500 characters", () => {
    expect(() =>
      recognitionPost({
        fromEmployeeId: "a",
        toEmployeeId: "b",
        authorIsManager: true,
        body: "a".repeat(501),
      }),
    ).toThrow("Recognition note must be 500 characters or fewer.");
    expect(
      recognitionPost({
        fromEmployeeId: "a",
        toEmployeeId: "b",
        authorIsManager: true,
        body: `  ${"a".repeat(500)}  `,
      }),
    ).toEqual({ kind: "manager", body: "a".repeat(500) });
  });
});
