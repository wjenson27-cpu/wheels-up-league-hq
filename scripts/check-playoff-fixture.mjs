#!/usr/bin/env node
/**
 * Playoff-week dry run on SIMULATED fixtures. Never touches this repo's data/.
 *
 *   node scripts/check-playoff-fixture.mjs --scenario playoff4 [--pages] [--keep]
 *
 * Scenarios: unpublished (Week 15, Fantrax has no pairings yet),
 *            playoff4 (4 playoff games only), playoff7 (4 playoff + 3 consolation).
 * Copies the site to a temp folder, drops scripts/fixtures/playoff-w15/* into the
 * copy's data/, restamps the copy's sync heartbeats to the simulated clock, then
 * runs the builder and check-site there with CHECK_SITE_NOW in Week 15.
 */
import { cp, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL("..", import.meta.url)));
const argv = process.argv.slice(2);
const arg = (flag, fallback) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : fallback; };
const scenario = arg("--scenario", "playoff4");
const now = arg("--now", "2026-12-17T19:00:00Z");
const clock = arg("--clock", "2026-12-17 11:00 AM PT");
const fx = join(root, "scripts/fixtures/playoff-w15");
const live = { unpublished: null, playoff4: "livescoring-w15-4games.SIMULATED.json", playoff7: "livescoring-w15-7games.SIMULATED.json" };
if (!(scenario in live)) { console.error("unknown scenario " + scenario); process.exit(2); }

const dir = await mkdtemp(join(tmpdir(), "wu-playoff-" + scenario + "-"));
await cp(root, dir, { recursive: true, filter: (src) => !/[\\/](\.git|node_modules)([\\/]|$)/.test(src.slice(root.length)) });
try { await symlink(join(root, "node_modules"), join(dir, "node_modules")); } catch {}
await cp(join(fx, "scores-w14-final.SIMULATED.json"), join(dir, "data/scores.json"));
if (live[scenario]) await cp(join(fx, live[scenario]), join(dir, "data/livescoring-w15.json"));

/* Heartbeats only, in the throwaway copy, so the 36h freshness rule reads the simulated clock. */
const fresh = ["data/transactions.json", "data/trades.json", "data/faab.json", "data/roster-eddies.json",
  ...(await readdir(join(dir, "data/rosters"))).filter((f) => f.endsWith(".json")).map((f) => "data/rosters/" + f)];
for (const rel of fresh) {
  const file = join(dir, rel);
  const data = JSON.parse(await readFile(file, "utf8"));
  for (const k of ["lastSynced", "asOf"]) if (typeof data[k] === "string" && /\d:\d\d/.test(data[k])) data[k] = clock;
  await writeFile(file, JSON.stringify(data, null, 2) + "\n");
}

const env = { ...process.env, CHECK_SITE_NOW: now, CHECK_SITE_MIRROR: "none" };
let code = 0;
const run = (args) => {
  try {
    process.stdout.write(execFileSync("node", args, { cwd: dir, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (err) {
    code = 1;
    process.stdout.write(String(err.stdout || ""));
    process.stdout.write(String(err.stderr || ""));
  }
};
console.log("[fixture " + scenario + "] copy at " + dir);
run(["scripts/build-matchups-live.mjs"]);
const out = JSON.parse(await readFile(join(dir, "data/matchups-live.json"), "utf8"));
const p = out.playoff || {};
console.log("[fixture " + scenario + "] week " + out.week + " · " + out.matchups.length + " matchups · bracket " +
  out.matchups.filter((m) => m.bracket === "playoff" || m.bracket === "third").length + " · non-playoff " +
  ((p.nonPlayoff && p.nonPlayoff.games.length) || 0) + " games + " + ((p.nonPlayoff && p.nonPlayoff.teams.length) || 0) +
  " teams · seeds " + (p.seedsSource || "TBD") + " · expected " + p.expectedMatchups);
run(["scripts/check-site.mjs", "--json"]);
if (argv.includes("--pages")) run(["scripts/check-site.mjs", "--pages"]);
if (!argv.includes("--keep")) await rm(dir, { recursive: true, force: true });
process.exit(code);
