import fs from "node:fs";
import path from "node:path";

/**
 * Matches a single 5-field cron token (*, *\/n, n, a-b, a-b/n, or comma-separated parts)
 * against an integer value in [min, max].
 */
export function matchesCronField(field, value, min, max, normalize) {
  const trimmed = String(field ?? "").trim();
  if (!trimmed) return false;

  for (const part of trimmed.split(",")) {
    const token = part.trim();
    if (!token) continue;

    const [rangePart, stepPart] = token.split("/");
    const step = stepPart !== undefined ? Number(stepPart) : 1;
    if (!Number.isInteger(step) || step <= 0) continue;

    if (rangePart === "*") {
      if ((value - min) % step === 0) return true;
      continue;
    }

    if (rangePart.includes("-")) {
      const [startRaw, endRaw] = rangePart.split("-");
      const start = normalize ? normalize(Number(startRaw)) : Number(startRaw);
      const end = normalize ? normalize(Number(endRaw)) : Number(endRaw);
      if (!Number.isInteger(start) || !Number.isInteger(end)) continue;
      if (start < min || end > max || start > end) continue;
      if (value >= start && value <= end && (value - start) % step === 0) {
        return true;
      }
      continue;
    }

    const single = normalize ? normalize(Number(rangePart)) : Number(rangePart);
    if (!Number.isInteger(single) || single < min || single > max) continue;
    if (value === single) return true;
  }

  return false;
}

/**
 * Evaluates a standard 5-field UTC cron expression ("min hour dom month dow")
 * against a Date in UTC.
 */
export function matchesCronExpression(expression, date = new Date()) {
  const parts = String(expression ?? "")
    .trim()
    .split(/\s+/);
  if (parts.length !== 5) return false;

  const [minField, hourField, domField, monthField, dowField] = parts;
  const minute = date.getUTCMinutes();
  const hour = date.getUTCHours();
  const dom = date.getUTCDate();
  const month = date.getUTCMonth() + 1;
  const dow = date.getUTCDay();

  if (!matchesCronField(minField, minute, 0, 59)) return false;
  if (!matchesCronField(hourField, hour, 0, 23)) return false;
  if (!matchesCronField(monthField, month, 1, 12)) return false;

  const domWildcard = domField === "*";
  const dowWildcard = dowField === "*";
  const domMatch = matchesCronField(domField, dom, 1, 31);
  const dowMatch = matchesCronField(dowField, dow, 0, 6, (v) => (v === 7 ? 0 : v));

  if (!domWildcard && !dowWildcard) {
    return domMatch || dowMatch;
  }
  return domMatch && dowMatch;
}

/** Reads `{ crons: [{ path, schedule }] }` from vercel.json. */
export function loadCronJobs(vercelJsonPath) {
  const raw = fs.readFileSync(vercelJsonPath, "utf8");
  const parsed = JSON.parse(raw);
  const crons = Array.isArray(parsed?.crons) ? parsed.crons : [];
  return crons
    .filter(
      (job) =>
        job &&
        typeof job.path === "string" &&
        job.path.startsWith("/") &&
        typeof job.schedule === "string" &&
        job.schedule.trim().length > 0,
    )
    .map((job) => ({ path: job.path, schedule: job.schedule.trim() }));
}

export async function runCronJob(baseUrl, cronSecret, jobPath, fetchImpl = fetch) {
  const target = `${baseUrl.replace(/\/+$/, "")}${jobPath}`;
  try {
    const response = await fetchImpl(target, {
      method: "GET",
      headers: { Authorization: `Bearer ${cronSecret}` },
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) {
      console.error(`[cron] ${jobPath} returned HTTP ${response.status}`);
      return false;
    }
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[cron] ${jobPath} failed: ${message}`);
    return false;
  }
}

async function waitForHealth(baseUrl, timeoutMs = 60_000, fetchImpl = fetch) {
  const deadline = Date.now() + timeoutMs;
  const target = `${baseUrl.replace(/\/+$/, "")}/api/health`;
  while (Date.now() < deadline) {
    try {
      const response = await fetchImpl(target, { signal: AbortSignal.timeout(3_000) });
      if (response.ok) return true;
    } catch {
      // Server still booting; retry shortly.
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  return false;
}

/**
 * Starts an in-container UTC cron loop for all routes configured in vercel.json.
 * Also runs /api/cron/state-holidays once after boot so current + next year holidays
 * are populated immediately on deploy.
 */
export function startInAppCronScheduler(options) {
  const {
    baseUrl,
    cronSecret,
    vercelJsonPath = path.join(path.dirname(new URL(import.meta.url).pathname), "vercel.json"),
    runInitialHolidaySync = true,
    fetchImpl = fetch,
  } = options;

  const jobs = loadCronJobs(vercelJsonPath);
  const inFlight = new Set();
  let stopped = false;
  let timer = null;
  let lastMinuteKey = "";

  async function trigger(jobPath) {
    if (stopped || inFlight.has(jobPath)) return;
    inFlight.add(jobPath);
    try {
      await runCronJob(baseUrl, cronSecret, jobPath, fetchImpl);
    } finally {
      inFlight.delete(jobPath);
    }
  }

  async function tick() {
    if (stopped) return;
    const now = new Date();
    const minuteKey = now.toISOString().slice(0, 16);
    if (minuteKey !== lastMinuteKey) {
      lastMinuteKey = minuteKey;
      for (const job of jobs) {
        if (matchesCronExpression(job.schedule, now)) {
          void trigger(job.path);
        }
      }
    }

    if (!stopped) {
      const msUntilNextMinute = 60_000 - (Date.now() % 60_000) + 50;
      timer = setTimeout(tick, msUntilNextMinute);
      timer.unref?.();
    }
  }

  void (async () => {
    const healthy = await waitForHealth(baseUrl, 60_000, fetchImpl);
    if (stopped) return;
    if (!healthy) {
      console.warn("[cron] Server health check timed out; starting scheduler anyway.");
    }
    if (runInitialHolidaySync && jobs.some((j) => j.path === "/api/cron/state-holidays")) {
      // Not awaited: this can take two minutes, and jobs due meanwhile would be missed.
      void trigger("/api/cron/state-holidays");
    }
    if (!stopped) {
      const msUntilNextMinute = 60_000 - (Date.now() % 60_000) + 50;
      timer = setTimeout(tick, msUntilNextMinute);
      timer.unref?.();
    }
  })();

  console.info(`[cron] In-app scheduler armed for ${jobs.length} job(s).`);

  return {
    jobs,
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
    },
  };
}
