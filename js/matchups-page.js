/* Matchups page. Reads data/matchups-live.json only.
   The half-hour game-day refetch is paused and does not resume on its own.
   shouldRefresh still describes that cadence. This page does not call it. */
import { FORMULA } from "./live-prob.js";
import {
  LIVE_FILE,
  TICK_MS,
  cacheBust,
  evaluateFreshness,
  isGameWindow,
  mergeRefresh,
  shouldRefresh,
  sourceFiles
} from "./live-refresh.js";

const HALF_HOUR_CHECKS_PAUSED = true;
const esc = (s) => (window.WUC && WUC.escapeHtml ? WUC.escapeHtml(s) : String(s ?? ""));

function safeColor(value) {
  return /^#[0-9a-fA-F]{3,8}$/.test(String(value || "")) ? String(value) : "#69BE28";
}

function safeId(value) {
  return /^[a-z0-9-]{1,40}$/.test(String(value || "")) ? String(value) : "";
}

const PUBLIC_EDDIES = "Eagleridge Eddie's";

function publicName(side) {
  if (!side) return "—";
  if (side.teamId === "ttab") return "TTAB";
  /* Fantrax sync keeps "Eagle Ridge Eddies". The card always says Eagleridge Eddie's. */
  if (side.teamId === "eddies" || side.name === "Eagle Ridge Eddies" || side.name === "The Eddies" || side.name === PUBLIC_EDDIES) {
    return PUBLIC_EDDIES;
  }
  return side.name || "—";
}

function pts(n) {
  if (n == null || n === "" || !Number.isFinite(Number(n))) return "—";
  return Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function leftText(n) {
  if (n == null || n === "") return "Players left —";
  const count = Number(n);
  return count === 1 ? "1 player left" : `${count} players left`;
}

function pctText(unit) {
  return `${Math.round(Number(unit) * 100)}%`;
}

function signed(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return "—";
  const body = Math.abs(x).toFixed(1).replace(/\.0$/, "");
  if (x > 0) return `+${body}`;
  if (x < 0) return `−${body}`;
  return body;
}

function statusLabel(status) {
  if (status === "final") return "FINAL";
  if (status === "live" && HALF_HOUR_CHECKS_PAUSED) return "SNAPSHOT";
  if (status === "live") return "LIVE";
  return "NOT POSTED";
}

function winBar(game) {
  const prob = game.winProb;
  const nameA = publicName(game.sideA);
  const nameB = publicName(game.sideB);
  if (!prob) {
    return `<div class="winbar winbar-empty" role="img" aria-label="Win chance not posted for ${esc(nameA)} and ${esc(nameB)}"></div>
      <p class="live-nowin">Win % needs both projections.</p>`;
  }
  const a = pctText(prob.sideA);
  const b = pctText(prob.sideB);
  const colorA = safeColor(game.sideA.color);
  const colorB = safeColor(game.sideB.color);
  const unset = game.sideA.lineupSet === false || game.sideB.lineupSet === false;
  const unsetName = game.sideA.lineupSet === false ? nameA : nameB;
  const spread = prob.decided
    ? "Posted result. The curve is not used once the game is finished."
    : unset
    ? `${unsetName} has no lineup set, so no expected margin is shown and a live game stays at the 95% cap.`
    : `Expected margin for ${nameA}: ${signed(prob.mu)} · spread ${Number(prob.sigma).toFixed(1)}.${prob.playersLeftKnown ? "" : " Players left were not in the sync, so each club still out uses the 18-point stand-in."}${unset ? ` ${unsetName} has no lineup set, so a live game stays at the 95% cap.` : ""}`;
  return `<div class="winbar-head">
      <span style="color:${colorA}">${esc(nameA)} ${esc(a)}</span>
      <span style="color:${colorB}">${esc(b)} ${esc(nameB)}</span>
    </div>
    <div class="winbar" role="img" aria-label="${esc(nameA)} ${esc(a)}, ${esc(nameB)} ${esc(b)}">
      <span style="width:${esc(a)};background:${colorA}"></span>
      <span style="width:${esc(b)};background:${colorB}"></span>
    </div>
    <p class="live-spread">${esc(spread)}</p>`;
}

function slotFor(week, game, fallback) {
  const pairs = (scheduleWeeks && (scheduleWeeks[String(week)] || scheduleWeeks[week])) || [];
  const idA = game.sideA && game.sideA.teamId;
  const idB = game.sideB && game.sideB.teamId;
  const idx = pairs.findIndex((pair) => {
    if (!window.WUC || !WUC.resolveTeamId || !Array.isArray(pair)) return false;
    const a = WUC.resolveTeamId(pair[0]);
    const b = WUC.resolveTeamId(pair[1]);
    return (a === idA && b === idB) || (a === idB && b === idA);
  });
  return idx >= 0 ? idx : fallback;
}

function boardSide(side, win, which) {
  const id = safeId(side.teamId);
  const name = publicName(side);
  const color = safeColor(side.color);
  const logo = id ? `img/logos/${id}.jpg` : "";
  const mark = logo
    ? `<span class="team-mark team-mark-md" style="--team-color:${color}"><img class="team-logo" src="${esc(logo)}" alt="" width="40" height="40" /></span>`
    : "";
  const rec = side.record ? ` · ${esc(side.record)}` : "";
  const inner = `<span class="team-inline">${mark}<span>${esc(name)}</span></span>`;
  const who = id ? `<a class="team-link" href="team.html?id=${encodeURIComponent(id)}">${inner}</a>` : inner;
  const unset = side.lineupSet === false;
  const meta = unset
    ? `No lineup set${rec}`
    : `Proj ${esc(pts(side.projection))} · ${esc(leftText(side.playersLeft))}${rec}`;
  const score = unset ? "—" : pts(side.score);
  const tiles = window.WUC && WUC.board ? WUC.board.scoreReadout(score, win ? "is-win" : "") : esc(score);
  return `<div class="dep-side dep-side-${which}${win ? " is-win" : ""}"${unset ? ' data-lineup="unset"' : ""}>
    <div class="dep-who">${who}</div>
    <div class="dep-score">${tiles}</div>
    <p class="dep-meta${unset ? " live-unset" : ""}">${meta}</p>
  </div>`;
}

function card(game, ctx) {
  const featured = game.featured === true;
  const place = game.place === "at" ? "at" : "vs";
  const ids = [game.sideA && game.sideA.teamId, game.sideB && game.sideB.teamId];
  const eddiesUltron = ids.includes("eddies") && ids.includes("ultron");
  const title = featured && eddiesUltron ? `<h2>${esc(PUBLIC_EDDIES)} vs Ultron</h2>` : "";
  const tag = statusLabel(game.status);
  const kind = tag === "FINAL" ? "final" : tag === "LIVE" ? "ontime" : "delayed";
  const slot = slotFor(ctx.week, game, ctx.index);
  const flight = window.WUC && WUC.board ? WUC.board.flightCode(ctx.week, slot) : "";
  const gate = window.WUC && WUC.board ? WUC.board.gateCode(slot) : "";
  const flaps = window.WUC && WUC.board ? WUC.board.flaps : (value) => esc(value);
  const chip = window.WUC && WUC.board ? WUC.board.chip(tag, kind) : esc(tag);
  const final = game.status === "final";
  const aScore = Number(game.sideA && game.sideA.score);
  const bScore = Number(game.sideB && game.sideB.score);
  const aWin = final && Number.isFinite(aScore) && Number.isFinite(bScore) && aScore > bScore;
  const bWin = final && Number.isFinite(aScore) && Number.isFinite(bScore) && bScore > aScore;
  return `<article class="card live-card dep-game${featured ? " is-featured" : ""}" data-matchup="${esc(game.id || "")}" data-featured="${featured ? "yes" : "no"}">
    <div class="dep-game-top">
      <div class="dep-codes">
        <div class="dep-flight">${flaps(flight)}</div>
        <div class="dep-gate">${flaps(gate)}</div>
      </div>
      <div class="dep-dest">
        ${boardSide(game.sideA, aWin, "a")}
        <p class="dep-vs">${esc(place)}</p>
        ${boardSide(game.sideB, bWin, "b")}
      </div>
      <div class="dep-status">
        ${chip}
        ${featured ? `<span class="dep-feature">Featured</span>` : ""}
      </div>
    </div>
    ${title}
    ${winBar(game)}
  </article>`;
}

function render(data) {
  const board = document.getElementById("liveBoard");
  const games = (data && data.matchups) || [];
  const week = data.week || "—";
  const windowLabel = data.windowLabel || "";
  const eyebrow = document.getElementById("liveEyebrow");
  if (eyebrow) eyebrow.textContent = `Week ${week} · ${windowLabel}`.replace(/\s+·\s+$/, "");
  const lede = document.getElementById("liveLede");
  if (lede) {
    lede.textContent = `Week ${week}, ${windowLabel}, PT. Numbers are the last saved snapshot: score, projected final, and starters still to play. A dash means that number was not in the file. The bar is a normal approximation, rounded to the nearest 5%.`;
  }
  const asOf = document.getElementById("asOf");
  const stamp = data.asOf || "—";
  if (asOf) asOf.textContent = `as of ${stamp}`;
  const dataAsOf = document.getElementById("dataAsOf");
  if (dataAsOf) dataAsOf.textContent = `Data as of ${stamp}.`;
  const formula = (data.formula && data.formula.text) || FORMULA.text;
  const head = window.WUC && WUC.board ? WUC.board.gameHead() : "";
  const playoff = data.playoff && data.playoff.active === true ? data.playoff : null;
  board.removeAttribute("aria-busy");
  if (playoff && eyebrow && playoff.round) eyebrow.textContent = `Week ${week} · ${windowLabel} · ${playoff.round.label}`;
  const slate = playoff ? playoffSlate(games, playoff, week, head) : `<div class="dep-match-board">${head}${games.map((game, index) => card(game, { week, index })).join("")}</div>`;
  board.innerHTML = `${slate}
    <section class="card live-formula" id="formulaCard">
      <h2>How the win chance is calculated</h2>
      <p id="formulaText">${esc(formula)}</p>
      <p class="live-formula-meta">Model ${esc((data.formula && data.formula.id) || FORMULA.id)}. ${FORMULA.playerSd} points per starter still out. ${FORMULA.unknownTeamSd}-point stand-in when the headcount is missing. Nearest ${FORMULA.roundTo}%.</p>
    </section>`;
}

/* Playoff weeks: bracket, then the bracket games, then the non-playoff teams.
   Every matchup in the file is still one card. */
function playoffSlate(games, playoff, week, head) {
  const bracketApi = window.WUC_BRACKET;
  const inBracket = (g) => g.bracket === "playoff" || g.bracket === "third";
  const top = games.filter(inBracket);
  const rest = games.filter((g) => !inBracket(g));
  let index = 0;
  const cards = (list) => list.map((game) => card(game, { week, index: index++ })).join("");
  const roundLabel = playoff.round ? playoff.round.label : "Playoffs";
  const bracket = bracketApi ? bracketApi.render(playoff, { heading: "Playoff bracket" }) : "";
  const topHtml = top.length
    ? `<div class="dep-match-board">${head}${cards(top)}</div>`
    : `<p class="pb-empty">Fantrax has not posted Week ${esc(week)} pairings yet.</p>`;
  const teamList = bracketApi ? bracketApi.teamList(playoff) : "";
  const restHtml = rest.length ? `<div class="dep-match-board">${head}${cards(rest)}</div>` : "";
  const nonPlayoff = restHtml || teamList
    ? `<section class="pb-nonplayoff" id="nonPlayoff">
        <header class="pb-section-head"><h2>Non-playoff teams</h2><p>Week ${esc(week)} games and teams outside the playoff bracket.</p></header>
        ${restHtml}${teamList}
      </section>`
    : "";
  return `${bracket}
    <header class="pb-section-head"><h2>Playoff games · ${esc(roundLabel)}</h2></header>
    ${topHtml}
    ${nonPlayoff}`;
}

let scheduleWeeks = null;
let lastGood = null;
let fileMissing = false;
let lastWindowFetchMs = null;
let inflight = false;

function showUnavailable() {
  const board = document.getElementById("liveBoard");
  if (!board) return;
  board.removeAttribute("aria-busy");
  board.innerHTML = `<div class="soft-error">Live matchups are unavailable.<br/><button type="button" class="btn btn-ghost" data-retry="1">Refresh</button></div>`;
}

function paintFreshness(data, missing) {
  const verdict = evaluateFreshness({
    stamp: data && (data.asOf || data.updated || data.lastSynced),
    now: Date.now(),
    missing
  });
  const ago = document.getElementById("updatedAgo");
  const row = document.getElementById("staleRow");
  const reason = document.getElementById("staleReason");
  if (ago) ago.textContent = verdict.label;
  if (row) {
    row.hidden = !verdict.stale;
    row.setAttribute("data-stale", verdict.stale ? "yes" : "no");
    if (reason) reason.textContent = verdict.stale ? verdict.reasonText : "";
  }
}

async function fetchLiveFile(now) {
  let res;
  try {
    res = await fetch(cacheBust(LIVE_FILE, now), { cache: "no-store" });
  } catch (err) {
    return { ok: false, status: 0, error: err };
  }
  if (!res.ok) return { ok: false, status: res.status };
  try {
    const data = await res.json();
    if (!data || !Array.isArray(data.matchups)) return { ok: false, status: 422 };
    return { ok: true, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 422, error: err };
  }
}

async function refreshCompanions(data, now) {
  const files = sourceFiles(data).filter((file) => file !== LIVE_FILE);
  await Promise.all(files.map(async (file) => {
    try {
      await fetch(cacheBust(file, now), { cache: "no-store" });
    } catch (_) {
      /* A companion miss does not replace the board. */
    }
  }));
}

async function ensureSchedule() {
  if (scheduleWeeks) return scheduleWeeks;
  try {
    const res = await fetch("data/schedule.json", { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    scheduleWeeks = (data && data.weeks) || {};
  } catch (_) {
    scheduleWeeks = {};
  }
  return scheduleWeeks;
}

async function pull({ windowed }) {
  const now = Date.now();
  if (windowed && !shouldRefresh({ now, lastAttemptMs: lastWindowFetchMs, inWindow: isGameWindow(now) })) {
    if (lastGood || fileMissing) paintFreshness(lastGood, fileMissing);
    return;
  }
  if (inflight) return;
  inflight = true;
  if (windowed || isGameWindow(now)) lastWindowFetchMs = now;
  try {
    const outcome = await fetchLiveFile(now);
    const merged = mergeRefresh(lastGood, outcome);
    if (!merged.data) {
      fileMissing = true;
      lastGood = null;
      showUnavailable();
      paintFreshness(null, true);
      console.error(outcome.error || new Error("live scores unavailable"));
      return;
    }
    lastGood = merged.data;
    fileMissing = merged.missing;
    await ensureSchedule();
    render(merged.data);
    paintFreshness(merged.data, fileMissing);
    if (!merged.missing) await refreshCompanions(merged.data, now);
  } finally {
    inflight = false;
  }
}

function start() {
  pull({ windowed: false });
  if (HALF_HOUR_CHECKS_PAUSED) return;
  setInterval(() => pull({ windowed: true }), TICK_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") pull({ windowed: true });
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
