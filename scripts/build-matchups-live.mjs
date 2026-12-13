#!/usr/bin/env node
/**
 * Build data/matchups-live.json for the Live Matchups page.
 *
 *   node scripts/build-matchups-live.mjs
 *   node scripts/build-matchups-live.mjs --raw /path/to/fantrax-raw.json
 *
 * Reads the files the sync already refreshes. data/livescoring-wN.json is the
 * preferred live input (score, proj, done / inProgress / yet). The overlay
 * only fills holes that file left. Missing numbers stay null.
 * The page shows a dash for null. Null is never written as zero.
 *
 * Output schema (schemaVersion 1):
 * {
 *   schemaVersion, season, week, weekStart, weekEnd, windowLabel, timezone,
 *   asOf,            // Pacific clock time, ends with "PT"
 *   status,          // "live" | "final" | "scheduled"
 *   formula: { id, playerSd, unknownTeamSd, roundTo, liveFloor, liveCeil, text },
 *   sources: [ "...relative files..." ],
 *   matchups: [
 *     {
 *       id, featured, status,   // "live" | "final" | "scheduled"
 *       place,                  // "at" (side A at side B) or "vs"
 *       sideA, sideB: {
 *         teamId, name, color, logo, record, lineupSet,
 *         score, projection, playersLeft,   // number or null; playersLeft is yet-to-play
 *         playersDone, playersInProgress, minutesRemaining
 *       },
 *       winProb: null | {
 *         sideA, sideB,          // 0–1, on a 5% grid (100/0 only when decided)
 *         mu, sigma, decided, playersLeftKnown
 *       }
 *     }
 *   ]
 * }
 *
 * The featured pair (Eagleridge Eddie's vs Ultron) is first when both are
 * in the slate. Public names only: Towner Top Aga Bottom is written as TTAB.
 * Fantrax still calls that club "Eagle Ridge Eddies". Match on that string
 * (or the team id) and write the public name "Eagleridge Eddie's".
 * The apostrophe is a straight quote and stays literal in the JSON string.
 * Owner names, bids, claims, and trades are not copied.
 *
 * Playoff weeks (data/playoffs.json present, week after the regular season):
 * the slate is whatever Fantrax lists for that week (schedule.json weeks,
 * playoffs.json weeks, or the livescoring-wN.json pairs). Nothing is invented.
 * Each matchup gets "bracket" ("playoff" | "third" | "consolation" | "other")
 * and "round"; each side gets "seed" (number or null). The top-level "playoff"
 * block carries the rounds, seeds (Fantrax, else final regular-season
 * standings, else null = TBD), bracket slots, and the non-playoff list.
 * Regular-season weeks keep the exact matchups shape they had before; only the
 * inactive "playoff" preview block is added.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { FORMULA, assertFormula, winProbability } from "../js/live-prob.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEEK1_THURSDAY = "2026-09-10";
const FEATURED = ["eddies", "ultron"];
const ACTIVE_CAP = 14;

const ALIAS = {
  "greenacres goblins": "hyper",
  hypersecretors: "hyper",
  "the hypersecretors": "hyper",
  "towner top aga bottom": "ttab",
  ttab: "ttab",
  "pocket agents": "pocket",
  substation: "substation",
  ultron: "ultron",
  "saltese slamm": "saltese",
  "eagle ridge eddies": "eddies",
  "the eddies": "eddies",
  "eagleridge eddie s": "eddies",
  "eagleridge eddies": "eddies",
  eddies: "eddies",
  "indian trail slumlords": "slumlords",
  "mrs doubtpfizer": "doubtpfizer",
  "drummond dongers": "dongers",
  "morningside muff divers": "morningside",
  "newman lake sleep paralysis demons": "newman",
  "little ass boys": "lab",
  "valley old goats": "goats"
};

function norm(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function readArg(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : "";
}

async function readJson(rel) {
  const text = await readFile(join(root, rel), "utf8");
  return JSON.parse(text);
}

function addDays(iso, days) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${mm}-${dd}`;
}

function prettyDate(iso, withYear) {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const [y, m, d] = iso.split("-").map(Number);
  const body = `${months[m - 1]} ${d}`;
  return withYear ? `${body}, ${y}` : body;
}

function windowLabel(start, end) {
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${prettyDate(start, !sameYear)} – ${prettyDate(end, true)}`;
}

function weekFinal(week) {
  if (!week) return false;
  if (String(week.weekStatus || "").toLowerCase() === "final") return true;
  if (week.complete === true) return true;
  const ms = week.matchups || [];
  return ms.length > 0 && ms.every((m) => String(m.status || "").toLowerCase() === "final");
}

function resolveId(label, teams) {
  const raw = String(label || "").trim();
  if (!raw) return null;
  if (teams.some((t) => t.id === raw)) return raw;
  const n = norm(raw);
  if (ALIAS[n]) return ALIAS[n];
  for (const t of teams) {
    if (norm(t.name) === n || norm(t.shortName) === n || norm(t.short) === n || norm(t.abbrev) === n) return t.id;
  }
  return null;
}

const PUBLIC_EDDIES = "Eagleridge Eddie's";

function publicName(team) {
  if (!team) return "—";
  if (team.id === "ttab") return "TTAB";
  const n = norm(team.name);
  if (team.id === "eddies" || n === "eagle ridge eddies" || n === "the eddies" || n === "eagleridge eddie s" || n === "eagleridge eddies") {
    return PUBLIC_EDDIES;
  }
  return team.name;
}

function numOrNull(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function leftOrNull(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > ACTIVE_CAP) return null;
  return n;
}

function recordLabel(row) {
  if (!row || !row.played) return null;
  return row.ties ? `${row.wins}-${row.losses}-${row.ties}` : `${row.wins}-${row.losses}`;
}

function emptySide(team) {
  return {
    teamId: team.id,
    name: publicName(team),
    color: team.color || "#69BE28",
    logo: `img/logos/${team.id}.jpg`,
    record: null,
    lineupSet: true,
    score: null,
    projection: null,
    playersLeft: null,
    playersDone: null,
    playersInProgress: null,
    minutesRemaining: null
  };
}

function sideById(matchup, id) {
  if (matchup.sideA.teamId === id) return matchup.sideA;
  if (matchup.sideB.teamId === id) return matchup.sideB;
  return null;
}

function findPair(matchups, id1, id2) {
  return matchups.find((m) => {
    const ids = [m.sideA.teamId, m.sideB.teamId];
    return ids.includes(id1) && ids.includes(id2);
  }) || null;
}

function fillSide(side, patch) {
  if (!side || !patch) return;
  if (side.score == null && patch.score != null) side.score = patch.score;
  if (side.projection == null && patch.projection != null) side.projection = patch.projection;
  if (side.playersLeft == null && patch.playersLeft != null) side.playersLeft = patch.playersLeft;
}

/* place "at" means side A is the visitor. Only set when the source says so. */
function applyGame(matchups, spec) {
  const game = findPair(matchups, spec.idA, spec.idB);
  if (!game) return false;
  if (spec.place === "at" && game.sideA.teamId === spec.idB && game.sideB.teamId === spec.idA) {
    const swap = game.sideA;
    game.sideA = game.sideB;
    game.sideB = swap;
  }
  if (spec.place === "at") game.place = "at";
  fillSide(sideById(game, spec.idA), spec.a);
  fillSide(sideById(game, spec.idB), spec.b);
  if (spec.final === true) game.status = "final";
  return true;
}

function playersLeftFromRoster(data) {
  if (!data || typeof data !== "object") return null;
  const explicit = leftOrNull(data.playersLeft != null ? data.playersLeft : data.yetToPlay);
  if (explicit != null && (data.playersLeft != null || data.yetToPlay != null)) return explicit;
  const roster = data.roster;
  if (!roster || typeof roster !== "object") return null;
  let seen = false;
  let left = 0;
  for (const [pos, arr] of Object.entries(roster)) {
    if (!Array.isArray(arr)) continue;
    if (/ir|pending|taxi|reserve/i.test(pos)) continue;
    for (const player of arr) {
      if (!player || typeof player !== "object") continue;
      const status = String(player.status || player.gameStatus || "").toLowerCase();
      const flagged = player.played != null || player.yetToPlay != null || status !== "";
      if (!flagged) continue;
      seen = true;
      const played = player.played === true || status === "played" || status === "final" || status === "bye";
      const yet = player.yetToPlay === true || player.played === false || status === "yet" || status === "scheduled";
      if (yet && !played) left += 1;
    }
  }
  if (!seen) return null;
  return left <= ACTIVE_CAP ? left : null;
}

/* Displayed PT clock is the floored minute. Seconds in the source are not rounded up. */
export function clockFromInstant(ms) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hourCycle: "h12",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit"
  }).formatToParts(new Date(ms));
  const g = (t) => parts.find((p) => p.type === t).value;
  return `${g("year")}-${g("month")}-${g("day")} ${g("hour")}:${g("minute")} ${g("dayPeriod").toUpperCase()} PT`;
}

/* ISO instants and PT text both become the floored minute. The source string is not rewritten. */
export function clockToPt(value) {
  const v = String(value || "").trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) {
    const ms = Date.parse(v);
    return Number.isNaN(ms) ? null : clockFromInstant(ms);
  }
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?\s*(PT|PDT|PST)$/i);
  if (!m) return null;
  let h = Number(m[4]);
  const ap = (m[7] || "").toUpperCase();
  const min = m[5];
  if (ap) {
    if (h < 1 || h > 12) return null;
    const show = h === 0 ? 12 : h;
    return `${m[1]}-${m[2]}-${m[3]} ${show}:${min} ${ap} PT`;
  }
  if (h > 23) return null;
  const suffix = h >= 12 ? "PM" : "AM";
  let h12 = h % 12;
  if (h12 === 0) h12 = 12;
  return `${m[1]}-${m[2]}-${m[3]} ${h12}:${min} ${suffix} PT`;
}

function headerFromRaw(raw) {
  const header = raw && raw.week8_header;
  if (!header || typeof header !== "object") return null;
  const score = String(header.score || "");
  const parts = score.split("-").map((s) => Number(String(s).trim()));
  if (parts.length < 2 || parts.some((n) => !Number.isFinite(n))) return null;
  /* Fantrax join key only. resolveId maps it; publicName writes Eagleridge Eddie's. */
  const away = header.eddies_home_or_away === "home" ? header.opponent : "Eagle Ridge Eddies";
  const home = header.eddies_home_or_away === "home" ? "Eagle Ridge Eddies" : (header.opponent || "Ultron");
  const eddiesScore = parts[0];
  const oppScore = parts[1];
  const eddiesIsAway = header.eddies_home_or_away !== "home";
  return {
    asOf: clockToPt(raw.scraped) || clockToPt(header.scraped),
    games: [{
      away,
      home,
      awayScore: eddiesIsAway ? eddiesScore : oppScore,
      homeScore: eddiesIsAway ? oppScore : eddiesScore,
      awayProjection: eddiesIsAway ? numOrNull(header.eddies_proj) : numOrNull(header.opp_proj),
      homeProjection: eddiesIsAway ? numOrNull(header.opp_proj) : numOrNull(header.eddies_proj)
    }]
  };
}

function gamesFromOverlay(overlay) {
  if (!overlay || typeof overlay !== "object") return [];
  const list = overlay.games || overlay.matchups || [];
  return Array.isArray(list) ? list : [];
}

function patchFromSides(teams, game) {
  const awayName = game.away || game.awayTeam;
  const homeName = game.home || game.homeTeam;
  const idA = resolveId(awayName, teams);
  const idB = resolveId(homeName, teams);
  if (!idA || !idB) return null;
  return {
    idA,
    idB,
    place: "at",
    final: String(game.status || "").toLowerCase() === "final",
    a: {
      score: numOrNull(game.awayScore != null ? game.awayScore : game.away_listed_score),
      projection: numOrNull(game.awayProjection != null ? game.awayProjection : game.awayProj != null ? game.awayProj : game.away_projection),
      playersLeft: leftOrNull(game.awayPlayersLeft != null ? game.awayPlayersLeft : game.awayYetToPlay)
    },
    b: {
      score: numOrNull(game.homeScore != null ? game.homeScore : game.home_listed_score),
      projection: numOrNull(game.homeProjection != null ? game.homeProjection : game.homeProj != null ? game.homeProj : game.home_projection),
      playersLeft: leftOrNull(game.homePlayersLeft != null ? game.homePlayersLeft : game.homeYetToPlay)
    }
  };
}

function chooseLiveWeek(scores, schedule, playoffCfg) {
  const weeks = (schedule && schedule.weeks) || {};
  const w = Number(scores && scores.week) || 0;
  if (w && !weekFinal(scores) && Array.isArray(scores.matchups) && scores.matchups.length) return w;
  const next = w + 1;
  if (weeks[String(next)] || weeks[next]) return next;
  /* Playoff weeks roll even when schedule.json stops at the regular season. */
  if (roundFor(playoffCfg, next)) return next;
  return w || 1;
}

/* ---- Playoffs ---- */
function playoffRounds(cfg) {
  const list = cfg && Array.isArray(cfg.rounds) ? cfg.rounds : [];
  return list
    .filter((r) => r && Number(r.week) > 0)
    .map((r) => ({ week: Number(r.week), key: String(r.key || `w${r.week}`), label: String(r.label || `Week ${r.week}`), games: Number(r.games) || 0 }))
    .sort((a, b) => a.week - b.week);
}

function roundFor(cfg, week) {
  return playoffRounds(cfg).find((r) => r.week === Number(week)) || null;
}

function regularWeeks(cfg) {
  return Number(cfg && cfg.format && cfg.format.regularSeasonWeeks) || 14;
}

function playoffTeamCount(cfg) {
  return Number(cfg && cfg.format && cfg.format.teams) || 8;
}

function pairKey(a, b) {
  return [a, b].sort().join("|");
}

/* Every pairing Fantrax published for a playoff week, from any synced file. */
function publishedPairs(week, teams, schedule, cfg, live) {
  const out = [];
  const seen = new Set();
  const add = (labelA, labelB, tag, source) => {
    const a = resolveId(labelA, teams);
    const b = resolveId(labelB, teams);
    /* A published pairing that does not resolve is never dropped silently. */
    if (!a || !b) {
      throw new Error(`Week ${week} pairing in ${source} does not resolve to two clubs: "${labelA}" vs "${labelB}". Fix the name; refusing to drop the game.`);
    }
    if (a === b) {
      throw new Error(`Week ${week} pairing in ${source} lists the same club twice: "${labelA}" vs "${labelB}".`);
    }
    const key = pairKey(a, b);
    if (seen.has(key)) {
      if (tag) {
        const hit = out.find((p) => p.key === key);
        if (hit && !hit.tag) hit.tag = tag;
      }
      return;
    }
    seen.add(key);
    out.push({ key, a, b, tag: tag || "", source });
  };
  for (const pair of pairsFor(schedule, week)) {
    if (Array.isArray(pair) && pair.length >= 2) add(pair[0], pair[1], "", "data/schedule.json");
  }
  const cfgWeek = (cfg && cfg.weeks && (cfg.weeks[String(week)] || cfg.weeks[week])) || [];
  for (const row of Array.isArray(cfgWeek) ? cfgWeek : []) {
    const pair = Array.isArray(row) ? row : row && row.teams;
    if (Array.isArray(pair) && pair.length >= 2) add(pair[0], pair[1], normTag(row && row.bracket), "data/playoffs.json");
  }
  if (live && (!live.week || Number(live.week) === Number(week))) {
    for (const pair of Array.isArray(live.matchups) ? live.matchups : []) {
      if (Array.isArray(pair) && pair.length >= 2) add(pair[0] && pair[0].team, pair[1] && pair[1].team, "", `data/livescoring-w${week}.json`);
      else throw new Error(`Week ${week} livescoring row is not a two-club pair: ${JSON.stringify(pair)}`);
    }
  }
  const seenTeams = new Set();
  for (const p of out) {
    for (const id of [p.a, p.b]) {
      if (seenTeams.has(id)) throw new Error(`Week ${week}: ${id} is listed in two published pairings.`);
      seenTeams.add(id);
    }
  }
  return out;
}

function normTag(value) {
  const v = String(value || "").toLowerCase();
  if (!v) return "";
  if (/3rd|third/.test(v)) return "third";
  if (/consol|toilet|loser/.test(v)) return "consolation";
  if (/playoff|champ|final|semi|quarter|winner/.test(v)) return "playoff";
  return "other";
}

/* Seeds: Fantrax list in playoffs.json, else final regular-season standings
   (wins, losses, ties, PF — the site table order), else null (TBD). */
function seedTable(cfg, teams, finalWeeks) {
  const n = playoffTeamCount(cfg);
  const listed = cfg && Array.isArray(cfg.seeds) ? cfg.seeds : [];
  if (listed.length) {
    const ids = listed.map((label) => resolveId(label, teams));
    if (ids.every(Boolean) && new Set(ids).size === ids.length) {
      return { source: "fantrax", order: ids };
    }
  }
  const reg = regularWeeks(cfg);
  const byWeek = new Map(finalWeeks.map((w) => [Number(w.week), w]));
  for (let w = 1; w <= reg; w += 1) {
    if (!byWeek.has(w)) return { source: null, order: [] };
  }
  const table = Object.fromEntries(teams.map((t) => [t.id, { id: t.id, wins: 0, losses: 0, ties: 0, pf: 0, played: 0 }]));
  for (let w = 1; w <= reg; w += 1) {
    for (const m of byWeek.get(w).matchups || []) {
      const home = resolveId(m.home, teams);
      const away = resolveId(m.away, teams);
      const hs = Number(m.homeScore);
      const as = Number(m.awayScore);
      if (!home || !away || !Number.isFinite(hs) || !Number.isFinite(as)) continue;
      table[home].played += 1;
      table[away].played += 1;
      table[home].pf += hs;
      table[away].pf += as;
      if (hs > as) { table[home].wins += 1; table[away].losses += 1; }
      else if (as > hs) { table[away].wins += 1; table[home].losses += 1; }
      else { table[home].ties += 1; table[away].ties += 1; }
    }
  }
  const rows = Object.values(table);
  if (rows.length < n || rows.some((r) => r.played !== reg)) return { source: null, order: [] };
  rows.sort((a, b) => b.wins - a.wins || a.losses - b.losses || b.ties - a.ties || b.pf - a.pf);
  /* A dead tie on record and PF is not broken here. Fantrax decides; show TBD. */
  for (let i = 1; i < rows.length; i += 1) {
    const a = rows[i - 1];
    const b = rows[i];
    if (i <= n && a.wins === b.wins && a.losses === b.losses && a.ties === b.ties && Math.abs(a.pf - b.pf) < 1e-9) {
      return { source: null, order: [] };
    }
  }
  return { source: "standings", order: rows.map((r) => r.id) };
}

function seedOf(seeds, id) {
  const i = seeds.order.indexOf(id);
  return i >= 0 ? i + 1 : null;
}

async function loadWeekScores(week, season, scores) {
  if (Number(scores && scores.week) === week) return scores;
  try {
    return await readJson(`data/scores-w${week}-${season}.json`);
  } catch {
    return null;
  }
}

function tbdSide() {
  return { teamId: null, name: "TBD", seed: null, score: null, win: false };
}

function slotSide(team, seeds, score, win) {
  return { teamId: team.id, name: publicName(team), seed: seedOf(seeds, team.id), score: score == null ? null : score, win: Boolean(win) };
}

/* Classify one pairing for a playoff round. */
function classify(pair, ctx) {
  if (pair.tag) return pair.tag;
  const { seeds, alive, lastLosers, round, isFinal, total } = ctx;
  if (seeds.order.length) {
    if (alive.has(pair.a) && alive.has(pair.b)) return "playoff";
    if (isFinal && lastLosers.has(pair.a) && lastLosers.has(pair.b)) return "third";
    return "consolation";
  }
  /* Seeds unknown: Fantrax listing no more games than the round holds means
     the listed games are the playoff games (Week 15 shows 4 of 4). */
  if (total <= round.games) return "playoff";
  return "other";
}

async function buildPlayoff({ cfg, week, teams, byId, seeds, scores, currentPairs, matchups, season }) {
  const rounds = playoffRounds(cfg);
  const n = playoffTeamCount(cfg);
  const current = roundFor(cfg, week);
  const alive = new Set(seeds.order.slice(0, n));
  const eliminated = new Set();
  let lastLosers = new Set();
  const outRounds = [];
  for (const round of rounds) {
    const isFinal = round === rounds[rounds.length - 1];
    const slots = [];
    if (round.week < week) {
      const data = await loadWeekScores(round.week, season, scores);
      const rows = data && weekFinal(data) ? data.matchups || [] : [];
      const pairs = rows.map((m) => ({
        key: "",
        a: resolveId(m.away, teams),
        b: resolveId(m.home, teams),
        sa: numOrNull(m.awayScore),
        sb: numOrNull(m.homeScore),
        tag: normTag(m.round === "playoff" ? "playoff" : m.bracket || m.round)
      })).filter((p) => p.a && p.b);
      const losers = new Set();
      for (const p of pairs) {
        const kind = classify(p, { seeds, alive, lastLosers, round, isFinal, total: pairs.length });
        if (kind !== "playoff" && kind !== "third") continue;
        const winA = p.sa != null && p.sb != null && p.sa > p.sb;
        const winB = p.sa != null && p.sb != null && p.sb > p.sa;
        slots.push({ id: `w${round.week}-${p.a}-${p.b}`, kind, status: "final", sideA: slotSide(byId[p.a], seeds, p.sa, winA), sideB: slotSide(byId[p.b], seeds, p.sb, winB) });
        if (kind === "playoff") {
          if (winA) losers.add(p.b);
          if (winB) losers.add(p.a);
        }
      }
      for (const id of losers) { alive.delete(id); eliminated.add(id); }
      lastLosers = losers;
    } else if (round.week === week) {
      for (const game of matchups) {
        if (game.bracket !== "playoff" && game.bracket !== "third") continue;
        const winA = game.status === "final" && game.sideA.score != null && game.sideB.score != null && game.sideA.score > game.sideB.score;
        const winB = game.status === "final" && game.sideA.score != null && game.sideB.score != null && game.sideB.score > game.sideA.score;
        slots.push({
          id: game.id,
          kind: game.bracket,
          status: game.status,
          sideA: slotSide(byId[game.sideA.teamId], seeds, game.sideA.score, winA),
          sideB: slotSide(byId[game.sideB.teamId], seeds, game.sideB.score, winB)
        });
      }
    }
    const filled = slots.filter((s) => s.kind === "playoff").length;
    for (let i = filled; i < round.games; i += 1) {
      slots.splice(i, 0, { id: `w${round.week}-tbd-${i + 1}`, kind: "playoff", status: "tbd", sideA: tbdSide(), sideB: tbdSide() });
    }
    outRounds.push({ week: round.week, key: round.key, label: round.label, games: round.games, windowLabel: windowLabel(addDays(WEEK1_THURSDAY, (round.week - 1) * 7), addDays(WEEK1_THURSDAY, (round.week - 1) * 7 + 6)), slots });
  }

  const inGame = new Set(matchups.flatMap((m) => [m.sideA.teamId, m.sideB.teamId]));
  const nonGames = matchups.filter((m) => m.bracket && m.bracket !== "playoff" && m.bracket !== "third").map((m) => m.id);
  const listedTeams = [];
  const known = current && (matchups.length > 0 || seeds.order.length > 0);
  if (current && known) {
    for (const t of teams) {
      if (inGame.has(t.id)) continue;
      const seed = seedOf(seeds, t.id);
      if (matchups.length === 0 && seed != null && seed <= n && !eliminated.has(t.id)) continue;
      const status = eliminated.has(t.id) ? "eliminated" : seed != null && seed > n ? "out" : "idle";
      listedTeams.push({ teamId: t.id, name: publicName(t), seed, status });
    }
    listedTeams.sort((a, b) => (a.seed || 99) - (b.seed || 99) || a.name.localeCompare(b.name));
  }
  const bracketGames = matchups.filter((m) => m.bracket === "playoff" || m.bracket === "third").length;
  return {
    active: Boolean(current),
    teams: n,
    byes: Number(cfg && cfg.format && cfg.format.byes) || 0,
    formatConfirmed: Boolean(cfg && cfg.format && cfg.format.confirmed),
    regularSeasonWeeks: regularWeeks(cfg),
    round: current ? { week: current.week, key: current.key, label: current.label, games: current.games } : null,
    published: Boolean(current) && currentPairs.length > 0,
    seedsSource: seeds.source,
    seeds: seeds.order.slice(0, n).map((id, i) => ({ seed: i + 1, teamId: id, name: publicName(byId[id]) })),
    rounds: outRounds,
    nonPlayoff: { games: nonGames, teams: listedTeams },
    expectedMatchups: current ? bracketGames + nonGames.length : null
  };
}

function pairsFor(schedule, week) {
  const weeks = (schedule && schedule.weeks) || {};
  const pairs = weeks[String(week)] || weeks[week] || [];
  return Array.isArray(pairs) ? pairs : [];
}

async function loadFinalWeeks(scores) {
  const season = (scores && scores.season) || 2026;
  const map = new Map();
  const add = (data) => {
    if (!data || !weekFinal(data) || !Array.isArray(data.matchups)) return;
    const w = Number(data.week);
    if (!w || map.has(w)) return;
    map.set(w, data);
  };
  let names = [];
  try {
    names = (await readdir(join(root, "data"))).filter((f) => new RegExp(`^scores-w\\d+-${season}\\.json$`).test(f));
  } catch {
    names = [];
  }
  for (const name of names) add(await readJson(`data/${name}`));
  add(scores);
  return [...map.values()];
}

function recordsFrom(weeks, teams) {
  const table = Object.fromEntries(teams.map((t) => [t.id, { wins: 0, losses: 0, ties: 0, played: 0 }]));
  for (const week of weeks) {
    for (const m of week.matchups || []) {
      const home = resolveId(m.home, teams);
      const away = resolveId(m.away, teams);
      const hs = Number(m.homeScore);
      const as = Number(m.awayScore);
      if (!home || !away || !Number.isFinite(hs) || !Number.isFinite(as)) continue;
      table[home].played += 1;
      table[away].played += 1;
      if (hs > as) {
        table[home].wins += 1;
        table[away].losses += 1;
      } else if (as > hs) {
        table[away].wins += 1;
        table[home].losses += 1;
      } else {
        table[home].ties += 1;
        table[away].ties += 1;
      }
    }
  }
  return table;
}

function progressCount(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

/* yet-to-play of zero is not a final while anyone is still in progress, or while that count is unknown. */
export function gameStatus(game) {
  if (game.status === "final") return "final";
  const a = game.sideA;
  const b = game.sideB;
  const unset = a.lineupSet === false || b.lineupSet === false;
  const scored = a.score != null && b.score != null;
  const noneYet = a.playersLeft === 0 && b.playersLeft === 0;
  const ipA = progressCount(a.playersInProgress);
  const ipB = progressCount(b.playersInProgress);
  const progressKnown = ipA != null && ipB != null;
  const active = (ipA || 0) > 0 || (ipB || 0) > 0;
  if (!unset && scored && noneYet && progressKnown && !active) return "final";
  if (a.score != null || b.score != null) return "live";
  return "scheduled";
}

function attachWin(game) {
  const status = gameStatus(game);
  game.status = status;
  const prob = winProbability({
    scoreA: game.sideA.score,
    projA: game.sideA.projection,
    leftA: game.sideA.playersLeft,
    scoreB: game.sideB.score,
    projB: game.sideB.projection,
    leftB: game.sideB.playersLeft,
    emptyA: game.sideA.lineupSet === false,
    emptyB: game.sideB.lineupSet === false,
    final: status === "final",
    inProgressA: game.sideA.playersInProgress,
    inProgressB: game.sideB.playersInProgress
  });
  game.winProb = prob;
}

function intOrNull(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

/* proj 0 with nobody done, in progress, or yet to play is an unset lineup. */
function rowLineupSet(row) {
  const note = String((row && row.note) || "");
  if (/empty|unset lineup/i.test(note)) return false;
  const proj = numOrNull(row.proj != null ? row.proj : row.projection);
  const yet = intOrNull(row.yet != null ? row.yet : row.yetToPlay);
  const done = intOrNull(row.done);
  const ip = intOrNull(row.inProgress);
  if (proj === 0 && yet === 0 && done === 0 && ip === 0) return false;
  return true;
}

function sideFromLiveRow(row) {
  const yet = intOrNull(row.yet != null ? row.yet : row.yetToPlay);
  return {
    score: numOrNull(row.score),
    projection: numOrNull(row.proj != null ? row.proj : row.projection),
    playersLeft: yet,
    playersDone: intOrNull(row.done),
    playersInProgress: intOrNull(row.inProgress),
    minutesRemaining: intOrNull(row.min != null ? row.min : row.minutesRemaining),
    lineupSet: rowLineupSet(row)
  };
}

function writeSide(side, patch) {
  if (!side || !patch) return;
  if (patch.score != null) side.score = patch.score;
  if (patch.projection != null) side.projection = patch.projection;
  if (patch.playersLeft != null) side.playersLeft = patch.playersLeft;
  if (patch.playersDone != null) side.playersDone = patch.playersDone;
  if (patch.playersInProgress != null) side.playersInProgress = patch.playersInProgress;
  if (patch.minutesRemaining != null) side.minutesRemaining = patch.minutesRemaining;
  if (patch.lineupSet != null) side.lineupSet = patch.lineupSet;
}

/* Fantrax live scoring: matchups is a list of [club, club] rows. Preferred over the overlay. */
function applyLiveScoring(matchups, teams, live) {
  const list = live && Array.isArray(live.matchups) ? live.matchups : [];
  let applied = 0;
  for (const pair of list) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const idA = resolveId(pair[0] && pair[0].team, teams);
    const idB = resolveId(pair[1] && pair[1].team, teams);
    const game = idA && idB ? findPair(matchups, idA, idB) : null;
    if (!game) continue;
    writeSide(sideById(game, idA), sideFromLiveRow(pair[0]));
    writeSide(sideById(game, idB), sideFromLiveRow(pair[1]));
    applied += 1;
  }
  return applied;
}

function newestRosterClock(rosterFiles) {
  let best = null;
  for (const data of rosterFiles) {
    const clock = clockToPt(data && (data.lastSynced || data.asOf));
    if (clock && (!best || clock > best)) best = clock;
  }
  return best;
}

const BANNED_KEYS = new Set(["owner", "owners", "pending", "pendingclaim", "pendingclaims", "bid", "bids", "claim", "claims", "trade", "trades"]);

function walkKeys(value, path, hits) {
  if (!value || typeof value !== "object") return;
  for (const key of Object.keys(value)) {
    if (BANNED_KEYS.has(key.toLowerCase())) hits.push(`${path}.${key}`);
    walkKeys(value[key], `${path}.${key}`, hits);
  }
}

export async function buildMatchups(options = {}) {
  assertFormula();
  const sources = ["data/schedule.json", "data/scores.json", "data/teams.json", "data/rosters/"];
  const schedule = await readJson("data/schedule.json");
  const scores = await readJson("data/scores.json");
  const teamsFile = await readJson("data/teams.json");
  const teams = (teamsFile.teams || []).filter((t) => t && t.id);
  const byId = Object.fromEntries(teams.map((t) => [t.id, t]));
  let playoffCfg = null;
  try {
    playoffCfg = await readJson("data/playoffs.json");
  } catch {
    playoffCfg = null;
  }
  const week = chooseLiveWeek(scores, schedule, playoffCfg);
  const start = addDays(WEEK1_THURSDAY, (week - 1) * 7);
  const end = addDays(start, 6);
  const playoffRound = roundFor(playoffCfg, week);
  let earlyLive = null;
  if (playoffRound) {
    try {
      earlyLive = await readJson(`data/livescoring-w${week}.json`);
    } catch {
      earlyLive = null;
    }
  }
  const published = playoffRound ? publishedPairs(week, teams, schedule, playoffCfg, earlyLive) : [];
  const pairs = playoffRound ? published.map((p) => [p.a, p.b]) : pairsFor(schedule, week);
  if (playoffRound) sources.push("data/playoffs.json");
  const matchups = [];
  pairs.forEach((pair, i) => {
    if (!Array.isArray(pair) || pair.length < 2) return;
    const a = byId[resolveId(pair[0], teams)];
    const b = byId[resolveId(pair[1], teams)];
    if (!a || !b) {
      if (playoffRound) throw new Error(`Week ${week} pairing does not resolve: ${JSON.stringify(pair)}`);
      return;
    }
    matchups.push({
      id: `w${week}-${a.id}-${b.id}`,
      featured: false,
      status: "scheduled",
      place: "vs",
      sideA: emptySide(a),
      sideB: emptySide(b),
      winProb: null,
      order: i
    });
  });

  const finalWeeks = await loadFinalWeeks(scores);
  const regFinalWeeks = playoffCfg ? finalWeeks.filter((w) => Number(w.week) <= regularWeeks(playoffCfg)) : finalWeeks;
  const records = recordsFrom(regFinalWeeks, teams);
  for (const game of matchups) {
    game.sideA.record = recordLabel(records[game.sideA.teamId]);
    game.sideB.record = recordLabel(records[game.sideB.teamId]);
  }

  if (Number(scores && scores.week) === week) {
    sources.push("data/scores.json#week");
    for (const m of scores.matchups || []) {
      applyGame(matchups, {
        idA: resolveId(m.away, teams),
        idB: resolveId(m.home, teams),
        place: "at",
        final: String(m.status || scores.weekStatus || "").toLowerCase() === "final" || weekFinal(scores),
        a: {
          score: numOrNull(m.awayScore),
          projection: numOrNull(m.awayProjection != null ? m.awayProjection : m.awayProj),
          playersLeft: leftOrNull(m.awayPlayersLeft != null ? m.awayPlayersLeft : m.awayYetToPlay)
        },
        b: {
          score: numOrNull(m.homeScore),
          projection: numOrNull(m.homeProjection != null ? m.homeProjection : m.homeProj),
          playersLeft: leftOrNull(m.homePlayersLeft != null ? m.homePlayersLeft : m.homeYetToPlay)
        }
      });
    }
  }

  let overlay = null;
  try {
    overlay = await readJson("data/matchups-live.overlay.json");
    sources.push("data/matchups-live.overlay.json");
  } catch {
    overlay = null;
  }
  let asOf = clockToPt(overlay && (overlay.asOf || overlay.scraped));
  for (const game of gamesFromOverlay(overlay)) {
    const spec = patchFromSides(teams, game);
    if (spec) applyGame(matchups, spec);
  }

  const rawPath = options.raw || "";
  if (rawPath) {
    const raw = JSON.parse(await readFile(rawPath, "utf8"));
    const header = headerFromRaw(raw);
    if (header) {
      sources.push(`raw:${relative(root, rawPath)}`);
      if (!asOf) asOf = header.asOf;
      for (const game of header.games) {
        const spec = patchFromSides(teams, game);
        if (spec) applyGame(matchups, spec);
      }
    }
  }

  const rosterDir = join(root, "data/rosters");
  let rosterNames = [];
  try {
    rosterNames = (await readdir(rosterDir)).filter((f) => f.endsWith(".json") && f !== "index.json");
  } catch {
    rosterNames = [];
  }
  const rosterPayloads = [];
  for (const name of rosterNames) {
    const data = await readJson(`data/rosters/${name}`);
    rosterPayloads.push(data);
    const id = data.teamId || name.replace(/\.json$/, "");
    const left = playersLeftFromRoster(data);
    if (left == null) continue;
    for (const game of matchups) {
      fillSide(sideById(game, id), { playersLeft: left });
    }
  }
  if (!asOf) asOf = newestRosterClock(rosterPayloads);
  if (!asOf) asOf = clockToPt(scores && (scores.asOf || scores.updated)) || `${start} 12:00 PM PT`;

  /* Live scoring wins over the overlay, the raw header, and roster counts. */
  let liveScoring = null;
  const liveRel = `data/livescoring-w${week}.json`;
  try {
    liveScoring = await readJson(liveRel);
  } catch {
    liveScoring = null;
  }
  if (liveScoring && (!liveScoring.week || Number(liveScoring.week) === week)) {
    const applied = applyLiveScoring(matchups, teams, liveScoring);
    if (applied) {
      sources.push(liveRel);
      const clock = clockToPt(liveScoring.asOf || liveScoring.scraped);
      if (clock) asOf = clock;
    }
  }

  for (const game of matchups) {
    const ids = [game.sideA.teamId, game.sideB.teamId];
    game.featured = FEATURED.every((id) => ids.includes(id));
    attachWin(game);
    delete game.order;
  }
  matchups.sort((a, b) => Number(b.featured) - Number(a.featured));

  let playoff = null;
  if (playoffCfg && playoffRounds(playoffCfg).length) {
    const seeds = seedTable(playoffCfg, teams, regFinalWeeks);
    if (playoffRound) {
      const n = playoffTeamCount(playoffCfg);
      /* Teams knocked out in earlier rounds, from posted finals. */
      const preview = await buildPlayoff({ cfg: playoffCfg, week, teams, byId, seeds, scores, currentPairs: published, matchups: [], season: Number((scores && scores.season) || 2026) });
      const alive = new Set(seeds.order.slice(0, n));
      const lastLosers = new Set();
      const rounds = playoffRounds(playoffCfg);
      const prior = preview.rounds.filter((r) => r.week < week);
      for (const r of prior) {
        lastLosers.clear();
        for (const slot of r.slots) {
          if (slot.kind !== "playoff" || slot.status !== "final") continue;
          const loser = slot.sideA.win ? slot.sideB.teamId : slot.sideB.win ? slot.sideA.teamId : null;
          if (loser) { alive.delete(loser); lastLosers.add(loser); }
        }
      }
      const isFinal = rounds[rounds.length - 1].week === week;
      for (const game of matchups) {
        const pair = published.find((p) => p.key === pairKey(game.sideA.teamId, game.sideB.teamId)) || { a: game.sideA.teamId, b: game.sideB.teamId, tag: "" };
        game.bracket = classify(pair, { seeds, alive, lastLosers, round: playoffRound, isFinal, total: matchups.length });
        game.round = playoffRound.key;
        game.sideA.seed = seedOf(seeds, game.sideA.teamId);
        game.sideB.seed = seedOf(seeds, game.sideB.teamId);
      }
      const rank = { playoff: 0, third: 1, consolation: 2, other: 3 };
      matchups.sort((a, b) => rank[a.bracket] - rank[b.bracket]);
      const inBracket = (g) => g.bracket === "playoff" || g.bracket === "third";
      const hasEddies = (g) => [g.sideA.teamId, g.sideB.teamId].includes("eddies");
      const bracketGames = matchups.filter(inBracket);
      let featuredGame = bracketGames.find(hasEddies) || null;
      if (!featuredGame && seeds.order.length && bracketGames.length) {
        const best = (g) => Math.min(g.sideA.seed || 99, g.sideB.seed || 99);
        featuredGame = [...bracketGames].sort((a, b) => best(a) - best(b))[0];
      }
      if (!featuredGame && bracketGames.length) featuredGame = bracketGames[0];
      for (const g of matchups) g.featured = g === featuredGame;
      matchups.sort((a, b) => Number(b.featured) - Number(a.featured));
    }
    playoff = await buildPlayoff({ cfg: playoffCfg, week, teams, byId, seeds, scores, currentPairs: published, matchups, season: Number((scores && scores.season) || 2026) });
  }

  const statuses = matchups.map((m) => m.status);
  let status = "scheduled";
  if (statuses.length && statuses.every((s) => s === "final")) status = "final";
  else if (statuses.some((s) => s === "live" || s === "final")) status = "live";

  const out = {
    schemaVersion: 1,
    season: Number((scores && scores.season) || (schedule && schedule.season) || 2026),
    week,
    weekStart: start,
    weekEnd: end,
    windowLabel: windowLabel(start, end),
    timezone: "PT",
    asOf,
    status,
    formula: {
      id: FORMULA.id,
      playerSd: FORMULA.playerSd,
      unknownTeamSd: FORMULA.unknownTeamSd,
      roundTo: FORMULA.roundTo,
      liveFloor: FORMULA.liveFloor,
      liveCeil: FORMULA.liveCeil,
      text: FORMULA.text
    },
    sources,
    matchups
  };
  if (playoff) out.playoff = playoff;

  const owners = teams.map((t) => t.owner).filter(Boolean);
  const blob = JSON.stringify(out);
  const leaked = owners.filter((name) => blob.includes(name));
  if (leaked.length) throw new Error("refusing to write owner names: " + leaked.join(", "));
  if (blob.includes("Towner Top Aga Bottom")) throw new Error("TTAB must be the public name");
  if (blob.includes("Eagle Ridge Eddies") || blob.includes("The Eddies")) throw new Error("public name must be Eagleridge Eddie's");
  const badKeys = [];
  walkKeys(out, "$", badKeys);
  if (badKeys.length) throw new Error("refusing banned keys: " + badKeys.join(", "));
  return out;
}

async function main() {
  const raw = readArg("--raw");
  const out = await buildMatchups({ raw });
  const dest = join(root, "data/matchups-live.json");
  await writeFile(dest, JSON.stringify(out, null, 2) + "\n");
  const featured = out.matchups.find((m) => m.featured);
  const line = featured
    ? `${featured.sideA.name} ${featured.sideA.score ?? "—"} (proj ${featured.sideA.projection ?? "—"}) ${featured.place} ${featured.sideB.name} ${featured.sideB.score ?? "—"} (proj ${featured.sideB.projection ?? "—"})`
    : "no featured game";
  console.log(`Wrote data/matchups-live.json — week ${out.week} ${out.windowLabel} — ${out.matchups.length} games — as of ${out.asOf}`);
  console.log(line);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
