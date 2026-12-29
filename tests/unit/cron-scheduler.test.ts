import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  loadCronJobs,
  matchesCronExpression,
  matchesCronField,
  runCronJob,
  startInAppCronScheduler,
} from "../../apps/web/cron-scheduler.mjs";

describe("matchesCronField", () => {
  it("supports wildcards, steps, ranges, lists, and Sunday 7 normalization", () => {
    expect(matchesCronField("*", 12, 0, 59)).toBe(true);
    expect(matchesCronField("*/5", 15, 0, 59)).toBe(true);
    expect(matchesCronField("*/5", 14, 0, 59)).toBe(false);
    expect(matchesCronField("1,15", 15, 1, 31)).toBe(true);
    expect(matchesCronField("1-5", 3, 0, 6)).toBe(true);
    expect(matchesCronField("7", 0, 0, 6, (v) => (v === 7 ? 0 : v))).toBe(true);
  });
});

describe("matchesCronExpression", () => {
  it("matches monthly state-holidays schedule '0 2 1 * *' in UTC", () => {
    expect(matchesCronExpression("0 2 1 * *", new Date("2027-01-01T02:00:00Z"))).toBe(true);
    expect(matchesCronExpression("0 2 1 * *", new Date("2027-01-01T02:01:00Z"))).toBe(false);
    expect(matchesCronExpression("0 2 1 * *", new Date("2027-01-02T02:00:00Z"))).toBe(false);
  });

  it("matches weekly Saturday audit-archive '0 18 * * 6' and half-past '30 1 * * *'", () => {
    expect(matchesCronExpression("0 18 * * 6", new Date("2027-01-02T18:00:00Z"))).toBe(true);
    expect(matchesCronExpression("0 18 * * 6", new Date("2027-01-03T18:00:00Z"))).toBe(false);
    expect(matchesCronExpression("30 1 * * *", new Date("2027-01-02T01:30:00Z"))).toBe(true);
  });

  it("matches yearly leave-rollover '0 0 1 1 *'", () => {
    expect(matchesCronExpression("0 0 1 1 *", new Date("2027-01-01T00:00:00Z"))).toBe(true);
    expect(matchesCronExpression("0 0 1 1 *", new Date("2027-02-01T00:00:00Z"))).toBe(false);
  });
});

describe("loadCronJobs", () => {
  it("loads all scheduled routes from apps/web/vercel.json including monthly state-holidays", () => {
    const jobs = loadCronJobs(path.resolve(process.cwd(), "apps/web/vercel.json"));
    expect(jobs.length).toBeGreaterThanOrEqual(20);
    expect(jobs).toContainEqual({
      path: "/api/cron/state-holidays",
      schedule: "0 2 1 * *",
    });
  });
});

describe("leave job schedules", () => {
  it("never starts the year-end rollover and the monthly accrual in the same minute", () => {
    const jobs = loadCronJobs(path.resolve(process.cwd(), "apps/web/vercel.json"));
    const schedule = (name: string) =>
      jobs.find((job: { path: string }) => job.path === `/api/cron/${name}`)!.schedule;
    const rolloverAt = new Date("2027-01-01T00:00:00Z");
    expect(matchesCronExpression(schedule("leave-rollover"), rolloverAt)).toBe(true);
    expect(matchesCronExpression(schedule("leave-accrual"), rolloverAt)).toBe(false);
    expect(
      matchesCronExpression(schedule("leave-accrual"), new Date("2027-01-01T00:30:00Z")),
    ).toBe(true);
  });
});

describe("startInAppCronScheduler", () => {
  afterEach(() => vi.useRealTimers());

  it("runs jobs that fall due while the startup holiday sync is still going", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-31T23:59:30Z") });
    const called: string[] = [];
    const scheduler = startInAppCronScheduler({
      baseUrl: "http://127.0.0.1:3000",
      cronSecret: "secret-123",
      vercelJsonPath: path.resolve(process.cwd(), "apps/web/vercel.json"),
      fetchImpl: (url: string) => {
        const { pathname } = new URL(url);
        called.push(pathname);
        return pathname === "/api/cron/state-holidays"
          ? new Promise<Response>(() => {})
          : Promise.resolve(new Response("{}", { status: 200 }));
      },
    });

    await vi.advanceTimersByTimeAsync(31_000);
    scheduler.stop();

    expect(called).toContain("/api/cron/state-holidays");
    expect(called).toContain("/api/cron/leave-rollover");
  });
});

describe("runCronJob", () => {
  it("sends Bearer CRON_SECRET and handles non-2xx or network failures safely", async () => {
    const fetchOk = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    expect(await runCronJob("http://127.0.0.1:3000", "secret-123", "/api/cron/state-holidays", fetchOk)).toBe(true);
    expect(fetchOk).toHaveBeenCalledWith(
      "http://127.0.0.1:3000/api/cron/state-holidays",
      expect.objectContaining({
        method: "GET",
        headers: { Authorization: "Bearer secret-123" },
      }),
    );

    const fetchFail = vi.fn(async () => new Response("err", { status: 500 }));
    expect(await runCronJob("http://127.0.0.1:3000", "secret-123", "/api/cron/state-holidays", fetchFail)).toBe(false);

    const fetchThrow = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    expect(await runCronJob("http://127.0.0.1:3000", "secret-123", "/api/cron/state-holidays", fetchThrow)).toBe(false);
  });
});
