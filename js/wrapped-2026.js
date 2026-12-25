/* WU Wrapped 2026 preview. Team identity uses displayName + TEAM CODE only. */
(function () {
  const PREVIEW = "Wheels Up HQ · 2026 Wrapped · through Week 15 · PREVIEW";
  const ROOT = "../";

  const state = {
    wrapped: null,
    identity: {},
    teamsById: {},
    mode: "landing",
    deck: null,
    index: 0,
    slides: []
  };

  const els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function asset(path) {
    if (!path) return ROOT + "img/wu-mark.png";
    if (/^https?:/i.test(path) || path.startsWith("../") || path.startsWith("/")) return path;
    return ROOT + path.replace(/^\.\//, "");
  }

  function fmtPts(value) {
    if (value == null || value === "") return "—";
    const num = Number(value);
    if (!Number.isFinite(num)) return String(value);
    return Number.isInteger(num) ? String(num) : String(num);
  }

  function teamView(id) {
    const team = state.teamsById[id] || {};
    const ident = state.identity[id] || {};
    return {
      id,
      displayName: team.displayName || "",
      code: ident.abbrev || "",
      color: ident.color || team.color || "#6CC24A",
      logo: asset(ident.logo || team.logo || ("img/logos/" + id + ".jpg")),
      team
    };
  }

  function displayFor(id, fallback) {
    const view = teamView(id);
    return view.displayName || fallback || "";
  }

  function codeLine(ids) {
    const codes = (ids || []).map((id) => teamView(id).code).filter(Boolean);
    if (!codes.length) return "";
    return "TEAM CODE · " + codes.join(" & ");
  }

  function crestImg(view, className) {
    return `<img class="${className || "crest"}" src="${escapeHtml(view.logo)}" alt="${escapeHtml(view.displayName)} crest" />`;
  }

  function teamRow(id) {
    const view = teamView(id);
    return `<div class="team-row" style="--accent:${escapeHtml(view.color)}">
      ${crestImg(view)}
      <div class="who"><strong>${escapeHtml(view.displayName)}</strong><span>TEAM CODE · ${escapeHtml(view.code)}</span></div>
    </div>`;
  }

  async function loadJSON(path) {
    const res = await fetch(path, { cache: "no-store" });
    if (!res.ok) throw new Error("load failed");
    return res.json();
  }

  function identityMap(teamsJson) {
    const map = {};
    ((teamsJson && teamsJson.teams) || []).forEach((row) => {
      if (!row || !row.id) return;
      map[row.id] = {
        abbrev: row.abbrev || "",
        color: row.color || "",
        logo: row.logo || ("img/logos/" + row.id + ".jpg")
      };
    });
    return map;
  }

  function leagueSlides() {
    const L = state.wrapped.leagueWide;
    const totals = L.headlineTotals || {};
    const mvps = L.playerMvps || {};
    const awards = L.seasonAwardLeaders || {};
    const superlatives = L.superlatives || [];
    const high = ((L.biggestSingleWeekScore || {}).throughWeek || [])[0] || {};
    const low = ((L.lowestSingleWeekScore || {}).throughWeek || [])[0] || {};
    const blow = ((L.biggestBlowout || {}).throughWeek || [])[0] || {};

    const slides = [];

    slides.push(`<article class="slide center">
      <p class="kicker">Welcome</p>
      <h2>Season Flight Log</h2>
      <p class="sub">Fourteen clubs. Weeks 1–15. Regular season plus the Week 15 quarterfinals.</p>
      <div class="stat-grid">
        <div class="stat-card"><span class="label">Points, Weeks 1–14</span><span class="value">${escapeHtml(fmtPts(totals.totalPointsRegularSeasonW1to14))}</span></div>
        <div class="stat-card"><span class="label">Points through Week 15</span><span class="value">${escapeHtml(fmtPts(totals.totalPointsThroughWeek))}</span></div>
        <div class="stat-card"><span class="label">Official trades</span><span class="value">${escapeHtml(fmtPts(totals.completedTradesOfficial))}</span></div>
        <div class="stat-card"><span class="label">FAAB spent</span><span class="value">$${escapeHtml(fmtPts(totals.faabSpentOnClaims))}</span></div>
      </div>
    </article>`);

    slides.push(`<article class="slide">
      <p class="kicker">Season Flight Log Overview</p>
      <h2>Highs, lows, and the long haul</h2>
      <div class="stat-grid">
        <div class="stat-card"><span class="label">Highest week</span><span class="value">${escapeHtml(fmtPts(high.pts))}</span><p class="small-note">${escapeHtml(displayFor(high.teamId, high.team))} · Week ${escapeHtml(high.week)}</p></div>
        <div class="stat-card"><span class="label">Lowest week</span><span class="value">${escapeHtml(fmtPts(low.pts))}</span><p class="small-note">${escapeHtml(displayFor(low.teamId, low.team))} · Week ${escapeHtml(low.week)}</p></div>
        <div class="stat-card"><span class="label">Biggest blowout</span><span class="value">${escapeHtml(fmtPts(blow.margin))}</span><p class="small-note">${escapeHtml(displayFor(blow.winnerId, blow.winner))} over ${escapeHtml(displayFor(blow.loserId, blow.loser))}</p></div>
        <div class="stat-card"><span class="label">Survivor winner</span><span class="value" style="font-size:16px">${escapeHtml((L.survivorTimeline || {}).winner || "")}</span></div>
      </div>
    </article>`);

    const rec = ((awards.topRecord || {}).leaders || [])[0] || {};
    const pts = ((awards.topPoints || {}).leaders || [])[0] || {};
    slides.push(`<article class="slide">
      <p class="kicker">League awards</p>
      <h2>Top Record &amp; Top Points</h2>
      <div class="award-card" style="margin-bottom:10px">
        <p class="award-title">Top Record</p>
        ${teamRow(rec.teamId)}
        <span class="value">${escapeHtml(rec.valueLabel || rec.value || "")}</span>
      </div>
      <div class="award-card">
        <p class="award-title">Top Points</p>
        ${teamRow(pts.teamId)}
        <span class="value">${escapeHtml(pts.valueLabel || pts.value || "")}</span>
      </div>
    </article>`);

    const overall = mvps.overallMVP || {};
    const idp = mvps.idpMVP || {};
    slides.push(`<article class="slide">
      <p class="kicker">League awards</p>
      <h2>League MVP &amp; IDP MVP</h2>
      <div class="mvp-card" style="margin-bottom:10px">
        <p class="award-title">League MVP</p>
        ${teamRow(overall.fantasyTeamId)}
        <p class="value" style="color:var(--wu-green);font-size:24px;font-weight:800;margin:8px 0 0">${escapeHtml(overall.name)}</p>
        <p class="small-note">${escapeHtml(overall.pos)} · ${escapeHtml(overall.nflTeam)} · ${escapeHtml(fmtPts(overall.fpts))} pts · ${escapeHtml(fmtPts(overall.fpg))} per game</p>
      </div>
      <div class="mvp-card">
        <p class="award-title">IDP MVP</p>
        ${teamRow(idp.fantasyTeamId)}
        <p class="value" style="color:var(--wu-green);font-size:24px;font-weight:800;margin:8px 0 0">${escapeHtml(idp.name)}</p>
        <p class="small-note">${escapeHtml(idp.pos)} · ${escapeHtml(idp.nflTeam)} · ${escapeHtml(fmtPts(idp.fpts))} pts · ${escapeHtml(fmtPts(idp.fpg))} per game</p>
      </div>
      <p class="small-note">${escapeHtml(mvps.note || "")}</p>
    </article>`);

    const wanted = [
      "Biggest FAAB Hoarder",
      "Biggest FAAB Spender",
      "Boom-or-Bust Chaos Agent",
      "Luckiest Schedule",
      "Most Cursed Schedule",
      "Most Active on the Wire",
      "Quietest on the Wire",
      "Steadiest Scoring",
      "Trade King"
    ];
    const cards = wanted.map((name) => superlatives.find((row) => row.award === name)).filter(Boolean);
    slides.push(`<article class="slide">
      <p class="kicker">Superlatives Showcase</p>
      <h2>Hardware from the flight log</h2>
      <div class="stat-grid">
        ${cards.map((row) => {
          const ids = row.teamIds || [];
          const names = ids.map((id) => displayFor(id)).join(" & ");
          return `<div class="award-card">
            <p class="award-title">${escapeHtml(row.award)}</p>
            ${ids.length === 1 ? teamRow(ids[0]) : `<p><strong>${escapeHtml(names)}</strong></p><p class="small-note">${escapeHtml(codeLine(ids))}</p>`}
            <span class="value">${escapeHtml(fmtPts(row.value))}</span>
            <p class="small-note">${escapeHtml(row.unit || "")}</p>
          </div>`;
        }).join("")}
      </div>
    </article>`);

    const standings = L.regularSeasonStandings || [];
    slides.push(`<article class="slide">
      <p class="kicker">Final League Summary Board</p>
      <h2>Regular-season board</h2>
      <p class="sub">Recounted from weekly score files. Seeds lock the Championship eight.</p>
      <table class="stand-table">
        <thead><tr><th>#</th><th>Team</th><th>Code</th><th>Rec</th><th>PF</th></tr></thead>
        <tbody>
          ${standings.map((row) => {
            const view = teamView(row.teamId);
            return `<tr>
              <td>${escapeHtml(row.rank)}</td>
              <td>${escapeHtml(view.displayName)}</td>
              <td>${escapeHtml(view.code)}</td>
              <td>${escapeHtml(row.record)}</td>
              <td class="num">${escapeHtml(fmtPts(row.pf))}</td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>
      <p class="small-note">${escapeHtml(PREVIEW)}</p>
    </article>`);

    return slides;
  }

  function seedOrTrades(team) {
    if (team.playoffSeed != null) return { label: "Playoff Seed", value: "#" + team.playoffSeed };
    return { label: "Trades", value: String((team.gmHabits || {}).completedTrades || 0) };
  }

  function weekLine(week) {
    if (!week) return "—";
    const opp = displayFor(week.opponentId, week.opponent);
    return `Wk ${week.week} · ${fmtPts(week.pts)}${opp ? " vs " + opp : ""}`;
  }

  function boardingPassHtml(team) {
    const view = teamView(team.id);
    const rec = team.record || {};
    const hi = team.highsAndLows || {};
    const mvp = team.teamMvp || {};
    const copy = team.wrappedCopy || {};
    const fifth = seedOrTrades(team);
    return `<div class="boarding-wrap">
      <article class="boarding-pass" id="boardingPass" style="--accent:${escapeHtml(view.color)}">
        <div class="pass-brandbar">
          <img src="${ROOT}img/wu-mark.png" width="36" height="36" alt="Wheels Up" />
          <div>
            <p class="pass-kicker">WHEELS UP</p>
            <p class="pass-brand">2026 WRAPPED · FLIGHT LOG · WEEKS 1–15</p>
          </div>
        </div>
        <div class="pass-stripe"></div>
        <div class="pass-head">
          <p class="pass-kicker">BOARDING PASS</p>
          <p class="pass-brand">WHEELS UP AIR · WU 2026</p>
        </div>
        <div class="pass-body">
          <div class="pass-id">
            <img src="${escapeHtml(view.logo)}" alt="${escapeHtml(view.displayName)} crest" />
            <div>
              <p class="code-label">TEAM CODE</p>
              <p class="code">${escapeHtml(view.code)}</p>
              <p class="code-label">TEAM</p>
              <p class="team-name">${escapeHtml(view.displayName)}</p>
              <span class="persona-pill">${escapeHtml(copy.persona || "")}</span>
            </div>
          </div>
          <div class="route"><span>FROM WEEK 1</span><span class="line"></span><span class="dot"></span><span class="line"></span><span>TO WEEK 15</span></div>
          <div class="pass-stats">
            <div class="pass-stat"><span class="label">Record</span><span class="value">${escapeHtml(rec.regularSeason || "")}</span></div>
            <div class="pass-stat"><span class="label">Reg. Season Finish</span><span class="value">#${escapeHtml(team.regularSeasonRank)}</span></div>
            <div class="pass-stat"><span class="label">Points For</span><span class="value">${escapeHtml(fmtPts(rec.pf))}</span></div>
            <div class="pass-stat"><span class="label">Best Week</span><span class="value">${escapeHtml(fmtPts((hi.bestWeek || {}).pts))}</span></div>
            <div class="pass-stat"><span class="label">${escapeHtml(fifth.label)}</span><span class="value">${escapeHtml(fifth.value)}</span></div>
            <div class="pass-stat"><span class="label">Team MVP</span><span class="value">${escapeHtml(mvp.name || "")}</span><span class="label">${escapeHtml(mvp.pos || "")} · ${escapeHtml(fmtPts(mvp.fpts))} pts</span></div>
          </div>
        </div>
        <div class="pass-perf"></div>
        <div class="pass-stub">
          <p class="story-kicker">THE STORY</p>
          <p class="tagline">${escapeHtml(copy.tagline || "")}</p>
          <div class="barcode" aria-hidden="true"></div>
          <p class="pass-code">${escapeHtml(view.code)} · 2026</p>
        </div>
      </article>
      <button type="button" class="save-pass" id="savePass">Save Boarding Pass PNG</button>
      <p class="small-note">${escapeHtml((state.wrapped.leagueWide.playerMvps || {}).note || "")}</p>
    </div>`;
  }

  function teamSlides(team) {
    const view = teamView(team.id);
    const rec = team.record || {};
    const hi = team.highsAndLows || {};
    const gm = team.gmHabits || {};
    const luck = team.luckIndex || {};
    const mvp = team.teamMvp || {};
    const copy = team.wrappedCopy || {};
    const fifth = seedOrTrades(team);
    const w15 = rec.week15 || {};

    return [
      `<article class="slide center" style="--accent:${escapeHtml(view.color)}">
        <p class="kicker">Boarding Gate</p>
        ${crestImg(view, "crest intro-crest")}
        <h2>${escapeHtml(view.displayName)}</h2>
        <p class="sub">TEAM CODE · ${escapeHtml(view.code)}</p>
        <span class="persona-pill">${escapeHtml(copy.persona || "")}</span>
        <p class="sub" style="margin-top:12px">${escapeHtml(copy.tagline || "")}</p>
      </article>`,
      `<article class="slide">
        <p class="kicker">Season Flight Path</p>
        <h2>${escapeHtml(view.displayName)}</h2>
        <div class="stat-grid">
          <div class="stat-card"><span class="label">Record</span><span class="value">${escapeHtml(rec.regularSeason)}</span></div>
          <div class="stat-card"><span class="label">Reg. Season Finish</span><span class="value">#${escapeHtml(team.regularSeasonRank)}</span></div>
          <div class="stat-card"><span class="label">Points For</span><span class="value">${escapeHtml(fmtPts(rec.pf))}</span></div>
          <div class="stat-card"><span class="label">${escapeHtml(fifth.label)}</span><span class="value">${escapeHtml(fifth.value)}</span></div>
        </div>
        <p class="small-note">${escapeHtml(team.playoffStatus || "")}</p>
        <p class="small-note">Week 15: ${w15.bye ? escapeHtml(w15.note || "Bye") : `${escapeHtml(fmtPts(w15.pts))} vs ${escapeHtml(displayFor(w15.opponentId, w15.opponent))} (${escapeHtml(w15.result || "")})`}</p>
      </article>`,
      `<article class="slide">
        <p class="kicker">Peak Altitude &amp; Turbulence</p>
        <h2>Best week, worst week</h2>
        <div class="stat-grid">
          <div class="stat-card"><span class="label">Best Week</span><span class="value">${escapeHtml(fmtPts((hi.bestWeek || {}).pts))}</span><p class="small-note">${escapeHtml(weekLine(hi.bestWeek))}</p></div>
          <div class="stat-card"><span class="label">Worst Week</span><span class="value">${escapeHtml(fmtPts((hi.worstWeek || {}).pts))}</span><p class="small-note">${escapeHtml(weekLine(hi.worstWeek))}</p></div>
          <div class="stat-card"><span class="label">Biggest Win</span><span class="value">${escapeHtml(fmtPts((hi.biggestWin || {}).margin))}</span><p class="small-note">${escapeHtml(weekLine(hi.biggestWin))}</p></div>
          <div class="stat-card"><span class="label">Closest Loss</span><span class="value">${escapeHtml(fmtPts((hi.closestLoss || {}).margin))}</span><p class="small-note">${escapeHtml(weekLine(hi.closestLoss))}</p></div>
        </div>
        <ul class="roast-list">${(copy.roastBullets || []).map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>
      </article>`,
      `<article class="slide">
        <p class="kicker">Team MVP Spotlight</p>
        <h2>${escapeHtml(mvp.name || "")}</h2>
        ${teamRow(team.id)}
        <p class="sub" style="margin-top:12px">${escapeHtml(mvp.pos || "")} · ${escapeHtml(mvp.nflTeam || "")} · ${escapeHtml(fmtPts(mvp.fpts))} pts · ${escapeHtml(fmtPts(mvp.fpg))} per game</p>
        <p class="small-note">${escapeHtml((state.wrapped.leagueWide.playerMvps || {}).teamMvpDefinition || "")}</p>
        <p class="small-note">${escapeHtml((state.wrapped.leagueWide.playerMvps || {}).note || "")}</p>
      </article>`,
      `<article class="slide">
        <p class="kicker">Wire, Trades &amp; Schedule Luck</p>
        <h2>${escapeHtml(luck.label || "Schedule")}</h2>
        <div class="stat-grid">
          <div class="stat-card"><span class="label">Wire rows</span><span class="value">${escapeHtml(fmtPts(gm.wireRows))}</span></div>
          <div class="stat-card"><span class="label">Trades</span><span class="value">${escapeHtml(fmtPts(gm.completedTrades))}</span></div>
          <div class="stat-card"><span class="label">FAAB spent</span><span class="value">$${escapeHtml(fmtPts(gm.faabSpentOnClaims))}</span></div>
          <div class="stat-card"><span class="label">FAAB left</span><span class="value">$${escapeHtml(fmtPts(gm.faabRemaining))}</span></div>
          <div class="stat-card"><span class="label">Luck delta</span><span class="value">${escapeHtml(fmtPts(luck.luckDelta))}</span></div>
          <div class="stat-card"><span class="label">Expected wins</span><span class="value">${escapeHtml(fmtPts(luck.expectedWins))}</span></div>
        </div>
        <p class="small-note">All-play ${escapeHtml(((luck.allPlay || {}).wins) + "-" + ((luck.allPlay || {}).losses))}. ${(gm.favoriteTradePartner && gm.favoriteTradePartner.teams) ? "Favorite trade partners: " + escapeHtml((gm.favoriteTradePartner.teams || []).join(" & ")) + "." : "No favorite trade partner."}</p>
      </article>`,
      `<article class="slide">
        <p class="kicker">Final Boarding Pass</p>
        <h2>Save the card</h2>
        ${boardingPassHtml(team)}
      </article>`
    ];
  }

  function setHash(mode, teamId, index) {
    let next = "#";
    if (mode === "league") next = "#league" + (index ? "/" + (index + 1) : "");
    else if (mode === "team") next = "#team/" + teamId + (index ? "/" + (index + 1) : "");
    if (location.hash !== next) history.replaceState(null, "", next);
  }

  function parseRoute() {
    const params = new URLSearchParams(location.search);
    const teamQ = params.get("team");
    const hash = (location.hash || "").replace(/^#/, "");
    if (teamQ && state.teamsById[teamQ]) return { mode: "team", teamId: teamQ, index: 0 };
    if (hash === "league" || hash.startsWith("league/")) {
      const n = Number((hash.split("/")[1] || "1")) - 1;
      return { mode: "league", index: Number.isFinite(n) ? Math.max(0, n) : 0 };
    }
    if (hash.startsWith("team/")) {
      const parts = hash.split("/");
      const id = parts[1];
      const n = Number((parts[2] || "1")) - 1;
      if (state.teamsById[id]) return { mode: "team", teamId: id, index: Number.isFinite(n) ? Math.max(0, n) : 0 };
    }
    if (state.teamsById[hash]) return { mode: "team", teamId: hash, index: 0 };
    return { mode: "landing" };
  }

  function renderProgress() {
    els.progress.innerHTML = state.slides.map((_, i) => {
      const cls = i < state.index ? "is-done" : i === state.index ? "is-current" : "";
      return `<span class="${cls}"></span>`;
    }).join("");
  }

  function renderStory() {
    els.stage.innerHTML = state.slides[state.index] || "";
    els.label.textContent = state.deck === "league" ? "League-Wide" : (teamView(state.deck).displayName + " · " + teamView(state.deck).code);
    renderProgress();
    const save = $("savePass");
    if (save) save.addEventListener("click", (ev) => {
      ev.stopPropagation();
      saveBoardingPass(state.teamsById[state.deck]);
    });
    setHash(state.mode, state.deck, state.index);
  }

  function openLeague(index) {
    state.mode = "league";
    state.deck = "league";
    state.slides = leagueSlides();
    state.index = Math.min(Math.max(index || 0, 0), state.slides.length - 1);
    els.landing.hidden = true;
    els.story.hidden = false;
    renderStory();
    els.stage.focus();
  }

  function openTeam(id, index) {
    const team = state.teamsById[id];
    if (!team) return showLanding();
    state.mode = "team";
    state.deck = id;
    state.slides = teamSlides(team);
    state.index = Math.min(Math.max(index || 0, 0), state.slides.length - 1);
    els.landing.hidden = true;
    els.story.hidden = false;
    renderStory();
    els.stage.focus();
  }

  function showLanding() {
    state.mode = "landing";
    state.deck = null;
    state.slides = [];
    state.index = 0;
    els.story.hidden = true;
    els.landing.hidden = false;
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  }

  function go(delta) {
    if (state.mode === "landing") return;
    const next = state.index + delta;
    if (next < 0) return;
    if (next >= state.slides.length) {
      showLanding();
      return;
    }
    state.index = next;
    renderStory();
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(text || "").split(/\s+/);
    const lines = [];
    let line = "";
    words.forEach((word) => {
      const test = line ? line + " " + word : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) lines.push(line);
    lines.slice(0, maxLines).forEach((row, i) => ctx.fillText(row, x, y + i * lineHeight));
    return Math.min(lines.length, maxLines);
  }

  async function saveBoardingPass(team) {
    if (!team) return;
    const view = teamView(team.id);
    const rec = team.record || {};
    const hi = team.highsAndLows || {};
    const mvp = team.teamMvp || {};
    const copy = team.wrappedCopy || {};
    const fifth = seedOrTrades(team);
    await document.fonts.ready;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#061428";
    ctx.fillRect(0, 0, 1080, 1350);

    try {
      const mark = await loadImage(ROOT + "img/wu-mark.png");
      ctx.drawImage(mark, 64, 48, 72, 72);
    } catch (_) {}
    ctx.fillStyle = "#EAF0F7";
    ctx.font = "800 28px Archivo, sans-serif";
    ctx.fillText("WHEELS UP", 152, 80);
    ctx.fillStyle = "#6CC24A";
    ctx.font = "700 18px Archivo, sans-serif";
    ctx.fillText("2026 WRAPPED · FLIGHT LOG", 152, 108);
    ctx.fillStyle = "#AFC0D6";
    ctx.font = "600 16px Archivo, sans-serif";
    ctx.fillText("WEEKS 1–15", 152, 132);

    const passX = 90;
    const passY = 168;
    const passW = 900;
    const passH = 1040;
    ctx.fillStyle = "#F4EFE3";
    roundRect(ctx, passX, passY, passW, passH, 28);
    ctx.fill();
    ctx.fillStyle = view.color;
    ctx.fillRect(passX, passY, passW, 18);

    ctx.fillStyle = "#0B2240";
    ctx.font = "800 22px Archivo, sans-serif";
    ctx.fillText("BOARDING PASS", passX + 36, passY + 64);
    ctx.fillStyle = "#4C607A";
    ctx.font = "700 16px Archivo, sans-serif";
    ctx.fillText("WHEELS UP AIR · WU 2026", passX + 36, passY + 90);

    try {
      const crest = await loadImage(view.logo);
      ctx.save();
      ctx.beginPath();
      ctx.arc(passX + 110, passY + 210, 64, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(crest, passX + 46, passY + 146, 128, 128);
      ctx.restore();
      ctx.strokeStyle = view.color;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(passX + 110, passY + 210, 66, 0, Math.PI * 2);
      ctx.stroke();
    } catch (_) {}

    ctx.fillStyle = "#4C607A";
    ctx.font = "700 14px Archivo, sans-serif";
    ctx.fillText("TEAM CODE", passX + 210, passY + 160);
    ctx.fillStyle = "#0B2240";
    ctx.font = "800 40px Archivo, sans-serif";
    ctx.fillText(view.code, passX + 210, passY + 204);
    ctx.fillStyle = "#4C607A";
    ctx.font = "700 14px Archivo, sans-serif";
    ctx.fillText("TEAM", passX + 210, passY + 236);
    ctx.fillStyle = "#0B2240";
    ctx.font = "800 28px Archivo, sans-serif";
    wrapText(ctx, view.displayName, passX + 210, passY + 270, 620, 32, 2);

    ctx.strokeStyle = view.color;
    ctx.lineWidth = 2;
    const pill = copy.persona || "";
    ctx.font = "700 16px Archivo, sans-serif";
    const pillMax = 620;
    const pillW = Math.min(pillMax, Math.max(180, Math.min(ctx.measureText(pill).width + 28, pillMax)));
    const pillH = ctx.measureText(pill).width + 28 > pillMax ? 56 : 40;
    roundRect(ctx, passX + 210, passY + 292, pillW, pillH, 20);
    ctx.stroke();
    ctx.fillStyle = "#0B2240";
    wrapText(ctx, pill, passX + 224, passY + 318, pillW - 28, 18, 2);

    ctx.fillStyle = "#4C607A";
    ctx.font = "800 14px Archivo, sans-serif";
    ctx.fillText("FROM WEEK 1", passX + 36, passY + 390);
    ctx.fillText("TO WEEK 15", passX + 740, passY + 390);
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = "#C9C1AE";
    ctx.beginPath();
    ctx.moveTo(passX + 170, passY + 384);
    ctx.lineTo(passX + 720, passY + 384);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = view.color;
    ctx.beginPath();
    ctx.arc(passX + 445, passY + 384, 8, 0, Math.PI * 2);
    ctx.fill();

    const stats = [
      ["RECORD", rec.regularSeason || ""],
      ["REG. SEASON FINISH", "#" + team.regularSeasonRank],
      ["POINTS FOR", fmtPts(rec.pf)],
      ["BEST WEEK", fmtPts((hi.bestWeek || {}).pts)],
      [fifth.label.toUpperCase(), fifth.value],
      ["TEAM MVP", mvp.name || ""]
    ];
    stats.forEach((pair, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = passX + 36 + col * 290;
      const y = passY + 450 + row * 110;
      ctx.fillStyle = "#4C607A";
      ctx.font = "700 14px Archivo, sans-serif";
      ctx.fillText(pair[0], x, y);
      ctx.fillStyle = "#0B2240";
      ctx.font = "800 26px Archivo, sans-serif";
      wrapText(ctx, pair[1], x, y + 34, 270, 28, 2);
      if (i === 5) {
        ctx.fillStyle = "#4C607A";
        ctx.font = "700 16px Archivo, sans-serif";
        ctx.fillText((mvp.pos || "") + " · " + fmtPts(mvp.fpts) + " pts", x, y + 78);
      }
    });

    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = "#C9C1AE";
    ctx.beginPath();
    ctx.moveTo(passX + 24, passY + 700);
    ctx.lineTo(passX + passW - 24, passY + 700);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#4C607A";
    ctx.font = "800 14px Archivo, sans-serif";
    ctx.fillText("THE STORY", passX + 36, passY + 740);
    ctx.fillStyle = "#0B2240";
    ctx.font = "700 22px Archivo, sans-serif";
    wrapText(ctx, copy.tagline || "", passX + 36, passY + 776, 820, 28, 2);

    ctx.fillStyle = "#0B2240";
    for (let i = 0; i < 70; i += 1) {
      const w = (i % 5 === 0) ? 6 : (i % 2 === 0 ? 3 : 2);
      ctx.fillRect(passX + 36 + i * 12, passY + 860, w, 48);
    }
    ctx.fillStyle = "#4C607A";
    ctx.font = "800 16px Archivo, sans-serif";
    ctx.fillText(view.code + " · 2026", passX + 36, passY + 940);

    ctx.fillStyle = "#AFC0D6";
    ctx.font = "600 16px Archivo, sans-serif";
    ctx.fillText(PREVIEW, 90, 1288);

    const a = document.createElement("a");
    a.download = "wu-2026-boarding-pass-" + view.code + ".png";
    a.href = canvas.toDataURL("image/png");
    a.click();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function renderLanding() {
    const order = (state.wrapped.leagueWide.regularSeasonStandings || []).map((row) => row.teamId);
    const ids = order.length ? order : Object.keys(state.teamsById);
    els.grid.innerHTML = ids.map((id) => {
      const view = teamView(id);
      return `<button type="button" class="team-tile" role="listitem" data-team="${escapeHtml(id)}" style="--tile-accent:${escapeHtml(view.color)}" aria-label="${escapeHtml(view.displayName)} TEAM CODE ${escapeHtml(view.code)}">
        <img src="${escapeHtml(view.logo)}" alt="${escapeHtml(view.displayName)} crest" />
        <span class="tile-name">${escapeHtml(view.displayName)}</span>
        <span class="tile-code">TEAM CODE · ${escapeHtml(view.code)}</span>
      </button>`;
    }).join("");
    els.grid.querySelectorAll("[data-team]").forEach((btn) => {
      btn.addEventListener("click", () => openTeam(btn.getAttribute("data-team"), 0));
    });
  }

  function bind() {
    els.play.addEventListener("click", () => openLeague(0));
    els.close.addEventListener("click", showLanding);
    els.prev.addEventListener("click", () => go(-1));
    els.next.addEventListener("click", () => go(1));
    els.tapLeft.addEventListener("click", () => go(-1));
    els.tapRight.addEventListener("click", () => go(1));
    document.addEventListener("keydown", (ev) => {
      if (state.mode === "landing") return;
      if (ev.key === "ArrowRight" || ev.key === " ") {
        ev.preventDefault();
        go(1);
      } else if (ev.key === "ArrowLeft") {
        ev.preventDefault();
        go(-1);
      } else if (ev.key === "Escape") {
        showLanding();
      }
    });
    let startX = 0;
    els.story.addEventListener("touchstart", (ev) => {
      startX = (ev.changedTouches[0] || {}).clientX || 0;
    }, { passive: true });
    els.story.addEventListener("touchend", (ev) => {
      const endX = (ev.changedTouches[0] || {}).clientX || 0;
      const dx = endX - startX;
      if (Math.abs(dx) < 40) return;
      go(dx < 0 ? 1 : -1);
    }, { passive: true });
    window.addEventListener("hashchange", () => {
      const route = parseRoute();
      if (route.mode === "league") openLeague(route.index);
      else if (route.mode === "team") openTeam(route.teamId, route.index);
      else showLanding();
    });
  }

  async function boot() {
    els.landing = $("landing");
    els.story = $("story");
    els.grid = $("teamGrid");
    els.play = $("playLeague");
    els.close = $("storyClose");
    els.prev = $("storyPrev");
    els.next = $("storyNext");
    els.stage = $("storyStage");
    els.progress = $("storyProgress");
    els.label = $("storyLabel");
    els.tapLeft = $("tapLeft");
    els.tapRight = $("tapRight");
    try {
      const [wrapped, teamsJson] = await Promise.all([
        loadJSON(ROOT + "data/wrapped-2026.json"),
        loadJSON(ROOT + "data/teams.json")
      ]);
      state.wrapped = wrapped;
      state.identity = identityMap(teamsJson);
      (wrapped.teams || []).forEach((team) => {
        const clean = Object.assign({}, team);
        delete clean.owner;
        delete clean.name;
        state.teamsById[team.id] = clean;
      });
      renderLanding();
      bind();
      const route = parseRoute();
      if (route.mode === "league") openLeague(route.index);
      else if (route.mode === "team") openTeam(route.teamId, route.index);
      else showLanding();
    } catch (err) {
      $("loadError").hidden = false;
    }
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
