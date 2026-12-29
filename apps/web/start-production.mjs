import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { startInAppCronScheduler } from "./cron-scheduler.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = process.env.PORT || "3000";
const serverPath = path.join(__dirname, "server.js");

const child = spawn(process.execPath, [serverPath], {
  stdio: "inherit",
  env: process.env,
});

const cronSecret = process.env.CRON_SECRET?.trim();
const cronEnabled =
  Boolean(cronSecret) &&
  process.env.ENABLE_IN_APP_CRON !== "false" &&
  !process.env.VERCEL;

const scheduler = cronEnabled
  ? startInAppCronScheduler({
      baseUrl: `http://127.0.0.1:${port}`,
      cronSecret,
      vercelJsonPath: path.join(__dirname, "vercel.json"),
    })
  : null;

if (!cronEnabled) {
  console.info(
    "[cron] In-app scheduler disabled (requires CRON_SECRET and ENABLE_IN_APP_CRON != false).",
  );
}

function forwardSignal(signal) {
  scheduler?.stop();
  child.kill(signal);
}

process.on("SIGTERM", () => forwardSignal("SIGTERM"));
process.on("SIGINT", () => forwardSignal("SIGINT"));

child.on("exit", (code, signal) => {
  scheduler?.stop();
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
