import { describe, expect, it } from "vitest";

import {
  normalizeIcNumber,
  validateCorrectionRequest,
  validateDependent,
  validateEmergencyContact,
  validateReviewDecision,
} from "@/lib/employees/profile-change-rules";

describe("profile change rules", () => {
  it("normalises IC numbers to the dashed form", () => {
    expect(normalizeIcNumber("880411105234")).toBe("880411-10-5234");
    expect(normalizeIcNumber("880411-10-5234")).toBe("880411-10-5234");
    expect(normalizeIcNumber(" 880411 10 5234 ")).toBe("880411-10-5234");
    expect(() => normalizeIcNumber("88041-10-5234")).toThrow("12 digits");
    expect(() => normalizeIcNumber("ABCDEF-10-5234")).toThrow("12 digits");
  });

  it("validates full name and IC corrections", () => {
    expect(
      validateCorrectionRequest({
        type: "full_name",
        requestedValue: " Aisyah Binti Rahman ",
        note: "",
      }),
    ).toEqual({ requestedValue: "Aisyah Binti Rahman", note: "" });
    expect(() =>
      validateCorrectionRequest({ type: "full_name", requestedValue: "A", note: "" }),
    ).toThrow("full name");
    expect(
      validateCorrectionRequest({
        type: "ic_number",
        requestedValue: "880411105243",
        note: "typo",
      }),
    ).toEqual({ requestedValue: "880411-10-5243", note: "typo" });
  });

  it("requires a note for other corrections", () => {
    expect(() =>
      validateCorrectionRequest({ type: "other", requestedValue: "", note: "short" }),
    ).toThrow("at least 10 characters");
    expect(
      validateCorrectionRequest({
        type: "other",
        requestedValue: "",
        note: "Wrong branch on record",
      }),
    ).toEqual({ requestedValue: "", note: "Wrong branch on record" });
  });

  it("rejects unknown correction types", () => {
    expect(() =>
      validateCorrectionRequest({ type: "salary", requestedValue: "x", note: "" }),
    ).toThrow("Choose what needs fixing");
  });

  it("needs a reason to reject but not to approve", () => {
    expect(validateReviewDecision({ decision: "approved", reviewNote: "" })).toEqual({
      decision: "approved",
      reviewNote: "",
    });
    expect(() => validateReviewDecision({ decision: "rejected", reviewNote: "no" })).toThrow(
      "short reason",
    );
    expect(() => validateReviewDecision({ decision: "maybe", reviewNote: "" })).toThrow(
      "approve or reject",
    );
  });

  it("validates emergency contacts", () => {
    expect(
      validateEmergencyContact({
        name: " Hafiz Rahman ",
        relationship: "",
        phone: "+60 12-345 6789",
      }),
    ).toEqual({ name: "Hafiz Rahman", relationship: null, phone: "+60 12-345 6789" });
    expect(() =>
      validateEmergencyContact({ name: "", relationship: "", phone: "12345678" }),
    ).toThrow("name");
    expect(() =>
      validateEmergencyContact({ name: "Siti", relationship: "", phone: "call me" }),
    ).toThrow("phone number");
  });

  it("validates dependents and date of birth", () => {
    const today = "2026-12-23";
    expect(
      validateDependent({
        type: "child",
        name: "Nur Aina",
        ic: "150812105532",
        dateOfBirth: "2015-08-12",
        today,
      }),
    ).toEqual({ type: "child", name: "Nur Aina", ic: "150812-10-5532", dateOfBirth: "2015-08-12" });
    expect(
      validateDependent({ type: "spouse", name: "Hafiz", ic: "", dateOfBirth: "", today }),
    ).toEqual({ type: "spouse", name: "Hafiz", ic: null, dateOfBirth: null });
    expect(() =>
      validateDependent({
        type: "child",
        name: "Future",
        ic: "",
        dateOfBirth: "2030-01-01",
        today,
      }),
    ).toThrow("cannot be in the future");
    expect(() =>
      validateDependent({ type: "parent", name: "Ibu", ic: "", dateOfBirth: "", today }),
    ).toThrow("spouse or child");
  });
});
