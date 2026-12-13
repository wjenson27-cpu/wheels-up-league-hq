/* Playoff bracket view. Reads the "playoff" block that
   scripts/build-matchups-live.mjs writes into data/matchups-live.json.
   Labels only. TBD means Fantrax has not posted that seed or pairing. */
(function () {
  function esc(value) {
    if (window.WUC && WUC.escapeHtml) return WUC.escapeHtml(value);
    return String(value == null ? "" : value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function safeId(value) {
    return /^[a-z0-9-]{1,40}$/.test(String(value || "")) ? String(value) : "";
  }
  function pts(n) {
    if (n == null || n === "" || !Number.isFinite(Number(n))) return "—";
    return Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
  }
  function chip(label, kind) {
    if (window.WUC && WUC.board && WUC.board.chip) return WUC.board.chip(label, kind);
    return '<span class="dep-chip is-' + kind + '">' + esc(label) + "</span>";
  }
  function statusChip(slot) {
    if (slot.status === "final") return chip("FINAL", "final");
    if (slot.status === "live") return chip("SNAPSHOT", "delayed");
    if (slot.status === "scheduled") return chip("NOT POSTED", "delayed");
    return "";
  }

  function sideHtml(side, showScore) {
    const id = safeId(side && side.teamId);
    const seed = side && side.seed != null ? String(side.seed) : "";
    const name = id ? esc(side.name || "—") : "TBD";
    const who = id ? '<a class="team-link pb-name" href="team.html?id=' + encodeURIComponent(id) + '">' + name + "</a>" : '<span class="pb-name is-tbd">TBD</span>';
    const score = showScore && id ? '<span class="pb-score">' + esc(pts(side.score)) + "</span>" : "";
    return '<div class="pb-side' + (side && side.win ? " is-win" : "") + (id ? "" : " is-tbd") + '">' +
      '<span class="pb-seed" aria-label="' + (seed ? "Seed " + esc(seed) : "Seed TBD") + '">' + (seed ? esc(seed) : "–") + "</span>" +
      who + score + "</div>";
  }

  function slotHtml(slot) {
    const showScore = slot.status === "final" || slot.status === "live";
    const label = slot.kind === "third" ? '<p class="pb-slot-label">3rd place</p>' : "";
    return '<li class="pb-slot" data-bracket-slot="' + esc(slot.id || "") + '" data-status="' + esc(slot.status || "") + '">' + label +
      sideHtml(slot.sideA, showScore) + sideHtml(slot.sideB, showScore) +
      (statusChip(slot) ? '<div class="pb-slot-status">' + statusChip(slot) + "</div>" : "") + "</li>";
  }

  function seedLine(p) {
    if (p.seedsSource === "fantrax") return "Seeds from Fantrax.";
    if (p.seedsSource === "standings") return "Seeds from the final Week " + esc(p.regularSeasonWeeks || 14) + " standings.";
    return "Seeds TBD until the regular season is final.";
  }

  function render(p, opts) {
    if (!p || !Array.isArray(p.rounds) || !p.rounds.length) return "";
    const o = opts || {};
    const current = p.round ? Number(p.round.week) : null;
    const cols = p.rounds.map((r) => {
      const isNow = current != null && Number(r.week) === current;
      return '<section class="pb-round' + (isNow ? " is-current" : "") + '" aria-label="' + esc(r.label) + '">' +
        '<header class="pb-round-head"><h3>' + esc(r.label) + '</h3><p class="pb-round-week">Week ' + esc(r.week) + " · " + esc(r.windowLabel || "") + "</p></header>" +
        '<ol class="pb-slots">' + (r.slots || []).map(slotHtml).join("") + "</ol></section>";
    }).join("");
    const heading = o.heading || "Playoff bracket";
    const tag = o.headingTag || "h2";
    return '<section class="card pb-card" id="bracket" data-bracket="' + (p.active ? "active" : "preview") + '">' +
      '<div class="pb-head"><' + tag + ">" + esc(heading) + "</" + tag + ">" +
      (p.round ? chip(p.round.label, "ontime") : "") + "</div>" +
      '<p class="pb-meta">' + esc(p.teams || 8) + "-team bracket · " + seedLine(p) + "</p>" +
      '<div class="pb-grid" style="--pb-cols:' + p.rounds.length + '">' + cols + "</div></section>";
  }

  function statusText(t) {
    if (t.status === "eliminated") return "Eliminated";
    if (t.status === "out") return "Missed the playoffs";
    return "No game listed";
  }

  /* Teams with no Fantrax game this week. Listed, never paired. */
  function teamList(p) {
    const list = (p && p.nonPlayoff && p.nonPlayoff.teams) || [];
    if (!list.length) return "";
    return '<ul class="pb-idle">' + list.map((t) => {
      const id = safeId(t.teamId);
      const name = id ? '<a class="team-link" href="team.html?id=' + encodeURIComponent(id) + '">' + esc(t.name) + "</a>" : esc(t.name);
      return '<li><span class="pb-idle-name">' + name + '</span><span class="pb-idle-status">' + statusText(t) + "</span></li>";
    }).join("") + "</ul>";
  }

  function teaser(p) {
    if (!p || !p.active || !p.round) return "";
    return '<p class="pb-teaser mt-1">' + chip("PLAYOFFS", "ontime") + ' <span>' + esc(p.round.label) + '</span> · <a class="tap-link" href="matchups.html#bracket">View the playoff bracket</a></p>';
  }

  window.WUC_BRACKET = { render, teamList, teaser };
})();
