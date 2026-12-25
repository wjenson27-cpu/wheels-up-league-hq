/* All-time rivalry matrix, matchup explorer, and franchise trophy case.
   Reads existing data files only. Pending claims, bids, and trades stay off this page. */
(function () {
  const PUBLIC = {
    eddies: "The Eddies",
    ttab: "Towner Top Aga Bottom",
    hyper: "The Hypersecretors"
  };
  const COMPACT = {
    eddies: "The Eddies",
    ttab: "TTAB",
    hyper: "Hypersecretors",
    slumlords: "Slumlords",
    newman: "Newman",
    saltese: "Saltese",
    lab: "LAB",
    doubtpfizer: "Doubtpfizer",
    dongers: "Dongers",
    morningside: "Morningside",
    ultron: "Ultron",
    goats: "Goats",
    pocket: "Pocket",
    substation: "Substation"
  };
  const OWNER_TO_ID = {
    bill: "eddies",
    chase: "ttab",
    towner: "slumlords",
    aga: "ultron",
    heff: "goats",
    kyle: "doubtpfizer",
    larry: "saltese",
    ko: "pocket",
    nate: "substation",
    "nate kelly": "substation",
    grizz: "morningside",
    "big show": "dongers",
    jesse: "lab",
    ryan: "newman",
    rymo: "newman",
    jacob: "hyper",
    sak: "sak",
    "michael sakurada": "sak"
  };

  const state = {
    teams: [],
    byId: {},
    games: [],
    history: null,
    espn: null,
    a: "eddies",
    b: "ultron",
    filter: "eddies"
  };

  function esc(value) {
    return WUC.escapeHtml(value == null ? "" : value);
  }

  function publicName(id, compact) {
    if (PUBLIC[id]) return compact && id === "ttab" ? "TTAB" : PUBLIC[id];
    if (compact && COMPACT[id]) return COMPACT[id];
    const team = state.byId[id];
    if (team && team.name && id !== "eddies") {
      if (id === "ttab") return compact ? "TTAB" : "Towner Top Aga Bottom";
      return team.name;
    }
    return COMPACT[id] || id || "—";
  }

  function teamMark(id) {
    const team = state.byId[id] || {};
    const logo = team.logo || (id ? `img/logos/${id}.jpg` : "");
    const name = publicName(id);
    if (!logo) return "";
    return `<span class="team-mark team-mark-md" data-team="${esc(id)}"><img class="team-logo" src="${esc(logo)}" alt="${esc(name)}" width="44" height="44" loading="lazy" /></span>`;
  }

  function parseRecord(raw) {
    const m = String(raw || "").trim().match(/^(\d+)\s*-\s*(\d+)(?:\s*-\s*(\d+))?/);
    if (!m) return null;
    const w = Number(m[1]);
    const l = Number(m[2]);
    const t = Number(m[3] || 0);
    const gp = w + l + t;
    if (!gp) return null;
    return { w, l, t, gp, pct: (w + t / 2) / gp, label: t ? `${w}-${l}-${t}` : `${w}-${l}` };
  }

  function emptyLine() {
    return { w: 0, l: 0, t: 0, pf: 0, pa: 0, gp: 0 };
  }

  function addGame(line, mine, theirs) {
    line.gp += 1;
    line.pf += mine;
    line.pa += theirs;
    if (mine > theirs) line.w += 1;
    else if (mine < theirs) line.l += 1;
    else line.t += 1;
  }

  function lineLabel(line) {
    if (!line || !line.gp) return "—";
    return line.t ? `${line.w}-${line.l}-${line.t}` : `${line.w}-${line.l}`;
  }

  function formatPts(n) {
    return WUC.formatPts(n);
  }

  function formatDiff(n) {
    return WUC.formatDiff(n);
  }

  function pairKey(a, b) {
    return [a, b].sort().join("::");
  }

  function gamesBetween(a, b) {
    return state.games.filter((g) => (g.a === a && g.b === b) || (g.a === b && g.b === a));
  }

  function seriesFor(a, b) {
    const games = gamesBetween(a, b).slice().sort((x, y) => x.season - y.season || x.week - y.week);
    const all = emptyLine();
    const regular = emptyLine();
    const playoff = emptyLine();
    let bestA = null;
    let bestB = null;
    const log = [];
    games.forEach((g) => {
      const mine = g.a === a ? g.sa : g.sb;
      const theirs = g.a === a ? g.sb : g.sa;
      addGame(all, mine, theirs);
      addGame(g.round === "playoff" ? playoff : regular, mine, theirs);
      const margin = mine - theirs;
      const row = {
        season: g.season,
        week: g.week,
        round: g.round,
        mine,
        theirs,
        margin,
        result: mine > theirs ? "W" : mine < theirs ? "L" : "T"
      };
      log.push(row);
      if (margin > 0 && (!bestA || margin > bestA.margin)) bestA = row;
      if (margin < 0 && (!bestB || margin < bestB.margin)) bestB = row;
    });

    let longest = 0;
    let longestB = 0;
    let run = 0;
    let runB = 0;
    log.forEach((row) => {
      if (row.result === "W") {
        run += 1;
        if (run > longest) longest = run;
      } else run = 0;
      if (row.result === "L") {
        runB += 1;
        if (runB > longestB) longestB = runB;
      } else runB = 0;
    });

    let current = { result: "", n: 0 };
    for (let i = log.length - 1; i >= 0; i--) {
      const result = log[i].result;
      if (!current.n) current = { result, n: 1 };
      else if (result === current.result) current.n += 1;
      else break;
    }

    return { games: log, all, regular, playoff, bestA, bestB, longest, longestB, current };
  }

  function badgeFor(series, a, b) {
    if (!series.all.gp) return { key: "none", label: "No Tape Yet" };
    if (series.all.w === series.all.l) return { key: "even", label: "Dead Even" };
    const leader = series.all.w > series.all.l ? a : b;
    const wins = Math.max(series.all.w, series.all.l);
    const losses = Math.min(series.all.w, series.all.l);
    const gap = wins - losses;
    const pct = wins / (wins + losses + series.all.t);
    if (gap >= 3 && pct >= 0.667) {
      return { key: "rent", label: "Living Rent-Free", leader };
    }
    return { key: "edge", label: "Slight Edge", leader };
  }

  function currentStreakLabel(series, a, b) {
    if (!series.current.n) return "—";
    if (series.current.result === "T") return `${series.current.n} straight tie${series.current.n === 1 ? "" : "s"}`;
    const who = series.current.result === "W" ? publicName(a, true) : publicName(b, true);
    return `${who} W${series.current.n}`;
  }

  function longestStreakLabel(series, a, b) {
    if (!series.all.gp) return "—";
    return `${publicName(a, true)} ${series.longest} · ${publicName(b, true)} ${series.longestB}`;
  }

  function biggestLabel(row, name) {
    if (!row) return "—";
    return `${name} ${formatPts(row.mine)}–${formatPts(row.theirs)} · ${row.season} Wk ${row.week}`;
  }

  function setQuery() {
    const url = new URL(location.href);
    url.searchParams.set("a", state.a);
    url.searchParams.set("b", state.b);
    history.replaceState(null, "", url);
  }

  function fillSelect(select, selected) {
    select.innerHTML = state.teams.map((team) => {
      const id = team.id;
      return `<option value="${esc(id)}"${id === selected ? " selected" : ""}>${esc(publicName(id))}</option>`;
    }).join("");
  }

  function renderExplorer() {
    const host = document.getElementById("explorerBody");
    if (!host) return;
    if (state.a === state.b) {
      host.innerHTML = `<p class="rv-empty">Pick two different clubs to open a series.</p>`;
      return;
    }
    const series = seriesFor(state.a, state.b);
    const badge = badgeFor(series, state.a, state.b);
    const avg = series.all.gp ? (series.all.pf - series.all.pa) / series.all.gp : null;
    const nameA = publicName(state.a);
    const nameB = publicName(state.b);
    const badgeText = badge.leader ? `${publicName(badge.leader, true)} · ${badge.label}` : badge.label;
    const log = series.games.length
      ? series.games.slice().reverse().map((row) => {
        const cls = row.result === "W" ? "is-win" : row.result === "L" ? "is-loss" : "";
        const kind = row.round === "playoff" ? "Playoff" : "Regular";
        return `<article class="rv-game ${cls}">
          <div class="when">${esc(String(row.season))} · Wk ${esc(String(row.week))} · ${kind}</div>
          <div class="score">${esc(publicName(state.a, true))} ${formatPts(row.mine)}–${formatPts(row.theirs)} ${esc(publicName(state.b, true))}</div>
          <div class="tag">${row.result}</div>
        </article>`;
      }).join("")
      : `<p class="rv-empty">These two clubs have no posted Fantrax meetings yet.</p>`;

    host.innerHTML = `
      <div class="rv-sides">
        <div class="rv-side">${teamMark(state.a)}<strong>${esc(nameA)}</strong></div>
        <div class="rv-record" aria-label="All-time record">${esc(lineLabel(series.all))}</div>
        <div class="rv-side">${teamMark(state.b)}<strong>${esc(nameB)}</strong></div>
      </div>
      <p style="text-align:center;margin:0"><span class="rv-badge is-${esc(badge.key)}">${esc(badgeText)}</span></p>
      <div class="rv-stats">
        <div class="rv-stat"><span>Regular season</span><b>${esc(lineLabel(series.regular))}</b></div>
        <div class="rv-stat"><span>Playoffs</span><b>${esc(lineLabel(series.playoff))}</b></div>
        <div class="rv-stat"><span>Points for / against</span><b>${series.all.gp ? `${formatPts(series.all.pf)} / ${formatPts(series.all.pa)}` : "—"}</b></div>
        <div class="rv-stat"><span>Average margin</span><b>${avg == null ? "—" : formatDiff(Math.round(avg * 10) / 10)}</b></div>
        <div class="rv-stat"><span>Longest win streak</span><b>${esc(longestStreakLabel(series, state.a, state.b))}</b></div>
        <div class="rv-stat"><span>Current streak</span><b>${esc(currentStreakLabel(series, state.a, state.b))}</b></div>
        <div class="rv-stat"><span>Biggest win · ${esc(publicName(state.a, true))}</span><b>${esc(biggestLabel(series.bestA, publicName(state.a, true)))}</b></div>
        <div class="rv-stat"><span>Biggest win · ${esc(publicName(state.b, true))}</span><b>${series.bestB ? esc(`${publicName(state.b, true)} ${formatPts(series.bestB.theirs)}–${formatPts(series.bestB.mine)} · ${series.bestB.season} Wk ${series.bestB.week}`) : "—"}</b></div>
      </div>
      <h3 style="margin:0.4rem 0 0;font-size:1rem">Season-by-season game log</h3>
      <div class="rv-log">${log}</div>`;
  }

  function cellClass(series) {
    if (!series.all.gp) return "is-empty";
    if (series.all.w > series.all.l) return "is-up";
    if (series.all.w < series.all.l) return "is-down";
    return "is-even";
  }

  function openMatchup(a, b) {
    if (!a || !b || a === b) return;
    state.a = a;
    state.b = b;
    state.filter = a;
    const pickA = document.getElementById("pickA");
    const pickB = document.getElementById("pickB");
    const filter = document.getElementById("matrixFilter");
    if (pickA) pickA.value = a;
    if (pickB) pickB.value = b;
    if (filter) filter.value = a;
    setQuery();
    renderExplorer();
    renderMobileList();
    const explorer = document.getElementById("explorer");
    if (explorer) explorer.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderMatrix() {
    const table = document.getElementById("matrixTable");
    if (!table) return;
    const ids = state.teams.map((t) => t.id);
    const abbrev = (id) => (state.byId[id] && state.byId[id].abbrev) || publicName(id, true);
    const head = `<tr><th class="rv-corner">Club</th>${ids.map((id) => `<th title="${esc(publicName(id))}">${esc(abbrev(id))}</th>`).join("")}</tr>`;
    const body = ids.map((rowId) => {
      const cells = ids.map((colId) => {
        if (rowId === colId) return `<td class="rv-diag">—</td>`;
        const series = seriesFor(rowId, colId);
        const label = lineLabel(series.all);
        return `<td><button type="button" class="rv-cell ${cellClass(series)}" data-a="${esc(rowId)}" data-b="${esc(colId)}" title="${esc(publicName(rowId))} vs ${esc(publicName(colId))}: ${esc(label)}">${esc(label)}</button></td>`;
      }).join("");
      return `<tr><th class="rv-rowhead" title="${esc(publicName(rowId))}">${esc(abbrev(rowId))}</th>${cells}</tr>`;
    }).join("");
    table.innerHTML = `<thead>${head}</thead><tbody>${body}</tbody>`;
  }

  function renderMobileList() {
    const host = document.getElementById("oppList");
    if (!host) return;
    const a = state.filter;
    host.innerHTML = state.teams.filter((t) => t.id !== a).map((team) => {
      const series = seriesFor(a, team.id);
      return `<button type="button" class="rv-opp" data-a="${esc(a)}" data-b="${esc(team.id)}">
        <span class="who">${teamMark(team.id)}<span>${esc(publicName(team.id))}</span></span>
        <span class="rec">${esc(lineLabel(series.all))}</span>
      </button>`;
    }).join("");
  }

  function ownerId(label, teamName) {
    const raw = String(label || "").trim();
    const team = String(teamName || "");
    if (!raw) {
      if (/eddie|bill/i.test(team) || /eagleridge/i.test(team)) return "eddies";
      return "";
    }
    const n = raw.toLowerCase();
    if (OWNER_TO_ID[n]) return OWNER_TO_ID[n];
    if (/towner\s*\/\s*aga/.test(n)) return "shared-2014";
    if (/\bbill\b/.test(n)) return "eddies";
    return "";
  }

  function franchiseLabelFromOwner(label, teamName) {
    const id = ownerId(label, teamName);
    if (id === "shared-2014") return "Indian Trail Slumlords / Ultron";
    if (id === "sak") return "We Will Sak You";
    if (id) return publicName(id);
    return "Alumni club";
  }

  function ringsByFranchise(history) {
    const rings = {};
    const add = (id, year, shared) => {
      if (!id || id === "shared-2014") return;
      if (!rings[id]) rings[id] = [];
      rings[id].push({ year, shared: Boolean(shared) });
    };
    (history.champions || []).forEach((row) => {
      const owner = String(row.owner || "");
      if (/towner\s*\/\s*aga/i.test(owner)) {
        add("slumlords", row.year, true);
        add("ultron", row.year, true);
        return;
      }
      add(ownerId(owner, row.champion) || (row.champion && /eagle|eddies/i.test(row.champion) ? "eddies" : ""), row.year, false);
    });
    return rings;
  }

  function podiumsByFranchise(history) {
    const counts = {};
    const bump = (id) => {
      if (!id || id === "sak" || id === "shared-2014") return;
      counts[id] = (counts[id] || 0) + 1;
    };
    (history.podium || []).forEach((row) => {
      ["champion", "runnerUp", "third"].forEach((key) => {
        const id = ownerId(row[key]);
        if (id === "shared-2014") {
          bump("slumlords");
          bump("ultron");
        } else bump(id);
      });
    });
    return counts;
  }

  function recordForTeam(history, team) {
    const rows = history.allTimeRecords || [];
    const hit = rows.find((row) => {
      const name = String(row.team2026 || "");
      if (team.id === "eddies") return /eddie/i.test(name);
      if (team.id === "ttab") return /towner top aga bottom|ttab/i.test(name);
      if (team.id === "newman") return /newman/i.test(name);
      if (team.id === "hyper") return /hypersecretors/i.test(name);
      if (team.id === "doubtpfizer") return /doubtpfizer/i.test(name);
      return name && team.name && name.toLowerCase() === team.name.toLowerCase();
    });
    return hit || null;
  }

  function espnSuperlatives(espn) {
    const seasons = (espn && espn.seasons) || [];
    let best = null;
    let worst = null;
    seasons.forEach((season) => {
      (season.standings || []).forEach((row) => {
        const rec = parseRecord(row.record);
        if (!rec) return;
        const id = ownerId(row.owner, row.team);
        const label = id && id !== "sak"
          ? publicName(id)
          : (id === "sak" ? "We Will Sak You" : (/\bbill\b/i.test(row.team || "") ? "The Eddies" : (row.team || "Alumni club")));
        const item = { year: season.year, label, rec, notes: row.notes || "" };
        if (!best || rec.pct > best.rec.pct || (rec.pct === best.rec.pct && rec.w > best.rec.w)) best = item;
        if (!worst || rec.pct < worst.rec.pct || (rec.pct === worst.rec.pct && rec.w < worst.rec.w)) worst = item;
      });
    });
    return { best, worst };
  }

  function renderTrophies() {
    const host = document.getElementById("trophyGrid");
    const superHost = document.getElementById("superlatives");
    if (!host || !state.history) return;
    const rings = ringsByFranchise(state.history);
    const pods = podiumsByFranchise(state.history);
    host.innerHTML = state.teams.map((team) => {
      const rec = recordForTeam(state.history, team);
      const clubRings = rings[team.id] || [];
      const ringHtml = clubRings.length
        ? clubRings.map((ring) => `<span class="rv-ring">${ring.year}${ring.shared ? " shared" : ""}</span>`).join("")
        : `<span class="rv-meta">No rings yet</span>`;
      const overall = rec ? `${rec.overall || "—"} · ${rec.winPct || "—"}` : (team.id === "hyper" ? "Rookie 2026" : "—");
      return `<article class="rv-franchise">
        <header>${teamMark(team.id)}<h3>${esc(publicName(team.id))}</h3></header>
        <div class="rv-rings">${ringHtml}</div>
        <p class="rv-meta">Podium finishes: ${pods[team.id] || 0}</p>
        <p class="rv-meta">All-time through 2025: ${esc(overall)}</p>
      </article>`;
    }).join("");

    const records = (state.history.allTimeRecords || []).filter((row) => row.winPct && row.winPct !== "—");
    const byWins = records.slice().sort((a, b) => {
      const aw = parseRecord(a.overall);
      const bw = parseRecord(b.overall);
      return ((bw && bw.w) || 0) - ((aw && aw.w) || 0);
    })[0];
    const byPct = records.slice().sort((a, b) => parseFloat(b.winPct) - parseFloat(a.winPct))[0];
    const espn = espnSuperlatives(state.espn);
    const champCount = {};
    Object.keys(rings).forEach((id) => { champCount[id] = rings[id].length; });
    const leaders = (map) => {
      const ids = Object.keys(map);
      if (!ids.length) return { names: "—", n: 0 };
      const n = Math.max(...ids.map((id) => map[id]));
      const names = ids.filter((id) => map[id] === n).map((id) => publicName(id)).join(" · ");
      return { names, n };
    };
    const mostRings = leaders(champCount);
    const mostPodiums = leaders(pods);
    const winsName = byWins ? franchiseLabelFromOwner(byWins.owner, byWins.team2026) : "—";
    const pctName = byPct ? franchiseLabelFromOwner(byPct.owner, byPct.team2026) : "—";

    const cards = [
      {
        title: "All-time wins leader",
        body: byWins ? `${winsName} · ${byWins.overall} through 2025` : "—"
      },
      {
        title: "Best all-time win %",
        body: byPct ? `${pctName} · ${byPct.winPct} (${byPct.overall})` : "—"
      },
      {
        title: "Most rings",
        body: mostRings.n ? `${mostRings.names} · ${mostRings.n}` : "—"
      },
      {
        title: "Most podium finishes",
        body: mostPodiums.n ? `${mostPodiums.names} · ${mostPodiums.n}` : "—"
      },
      {
        title: "Best ESPN regular season",
        body: espn.best ? `${espn.best.label} · ${espn.best.rec.label} in ${espn.best.year}` : "—"
      },
      {
        title: "Toughest ESPN regular season",
        body: espn.worst ? `${espn.worst.label} · ${espn.worst.rec.label} in ${espn.worst.year}` : "—"
      }
    ];
    superHost.innerHTML = cards.map((card) => `<article><h3>${esc(card.title)}</h3><p>${esc(card.body)}</p></article>`).join("");
  }

  function bind() {
    const pickA = document.getElementById("pickA");
    const pickB = document.getElementById("pickB");
    const swap = document.getElementById("swapSides");
    const filter = document.getElementById("matrixFilter");
    fillSelect(pickA, state.a);
    fillSelect(pickB, state.b);
    fillSelect(filter, state.filter);
    pickA.addEventListener("change", () => {
      state.a = pickA.value;
      if (state.a === state.b) {
        const other = state.teams.find((t) => t.id !== state.a);
        state.b = other ? other.id : state.b;
        pickB.value = state.b;
      }
      state.filter = state.a;
      filter.value = state.filter;
      setQuery();
      renderExplorer();
      renderMobileList();
    });
    pickB.addEventListener("change", () => {
      state.b = pickB.value;
      if (state.a === state.b) {
        const other = state.teams.find((t) => t.id !== state.b);
        state.a = other ? other.id : state.a;
        pickA.value = state.a;
      }
      setQuery();
      renderExplorer();
    });
    swap.addEventListener("click", () => {
      const next = state.a;
      state.a = state.b;
      state.b = next;
      pickA.value = state.a;
      pickB.value = state.b;
      state.filter = state.a;
      filter.value = state.filter;
      setQuery();
      renderExplorer();
      renderMobileList();
    });
    filter.addEventListener("change", () => {
      state.filter = filter.value;
      renderMobileList();
    });
    document.getElementById("matrixTable").addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-a][data-b]");
      if (btn) openMatchup(btn.getAttribute("data-a"), btn.getAttribute("data-b"));
    });
    document.getElementById("oppList").addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-a][data-b]");
      if (btn) openMatchup(btn.getAttribute("data-a"), btn.getAttribute("data-b"));
    });
  }

  function readQuery() {
    const params = new URLSearchParams(location.search);
    const a = params.get("a");
    const b = params.get("b");
    const ids = new Set(state.teams.map((t) => t.id));
    if (a && ids.has(a)) state.a = a;
    if (b && ids.has(b)) state.b = b;
    if (state.a === state.b) {
      const other = state.teams.find((t) => t.id !== state.a);
      if (other) state.b = other.id;
    }
    state.filter = state.a;
  }

  async function boot() {
    const status = document.getElementById("pageStatus");
    try {
      await WUC.loadTeamColors();
      const [teamsData, historyH2H, history, espn, weeks] = await Promise.all([
        WUC.loadJSON("data/teams.json"),
        WUC.loadJSON("data/h2h-history.json"),
        WUC.loadJSON("data/history.json"),
        WUC.loadJSON("data/espn-seasons.json"),
        WUC.loadSeasonWeeks()
      ]);
      WUC.indexTeams((teamsData && teamsData.teams) || []);
      state.teams = ((teamsData && teamsData.teams) || []).map((team) => Object.assign({}, team));
      state.byId = Object.fromEntries(state.teams.map((team) => [team.id, team]));
      state.history = history;
      state.espn = espn;
      state.games = WUC.h2hGames(historyH2H, weeks).filter((game) => state.byId[game.a] && state.byId[game.b]);
      readQuery();
      bind();
      renderExplorer();
      renderMatrix();
      renderMobileList();
      renderTrophies();
      if (status) status.hidden = true;
    } catch (err) {
      console.error(err);
      if (status) {
        status.hidden = false;
        status.textContent = "Rivalry history didn’t load. Refresh to try again.";
      }
    }
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
