import { describe, expect, it } from "vitest";

import { courseProgress } from "./progress";

describe("courseProgress", () => {
  it("reports percent and completion", () => {
    expect(courseProgress({ lessonCount: 4, completedCount: 1 })).toEqual({
      complete: false,
      percent: 25,
    });
    expect(courseProgress({ lessonCount: 4, completedCount: 4 })).toEqual({
      complete: true,
      percent: 100,
    });
  });

  it("rejects an empty course and a count past the end", () => {
    expect(() => courseProgress({ lessonCount: 0, completedCount: 0 })).toThrow(
      "A course needs at least one lesson.",
    );
    expect(() => courseProgress({ lessonCount: 2, completedCount: 3 })).toThrow(
      "Completed lessons cannot exceed the course.",
    );
    expect(() => courseProgress({ lessonCount: 2, completedCount: -1 })).toThrow(
      "Completed lessons cannot exceed the course.",
    );
  });
});
