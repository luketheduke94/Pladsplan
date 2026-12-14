
"use strict";
/* Overblik pr. elev: hvor tit eleven er trukket i "Hvem tager ordet", hvilke grupperoller eleven har haft,
   og hvor tit eleven har været vikar for en dukse. Kun tal og fornavne – ingen noter. */
let obSort = { k: "name", dir: 1 };
function renderOverblik() {
  const el = $("elevOverblik");
  if (!el) return;
  const c = cls(),
    S = c.students;
  if (!S.length) return (el.innerHTML = "");
  const td = {};
  [...(day().spokeOld || []), ...day().spoke].forEach((n) => (td[n] = (td[n] || 0) + 1));
  const H = typeof spkHistory === "function" ? spkHistory(30) : {};
  const RL = roleSum(c);
  const SUB = typeof dukSubHistory === "function" ? dukSubHistory() : {};
  const roleNames = [...new Set([...(c.groups.roles || []).map((r) => r.n), ...Object.values(RL).flatMap((o) => Object.keys(o))])];
  const icon = Object.fromEntries((c.groups.roles || []).map((r) => [r.n, r.i]));
  const since = (k) => (k ? Math.round((keyDate(today()) - keyDate(k)) / 864e5) : null);
  const rows = S.map((n) => {
    const h = H[n];
    const roles = RL[n] || {};
    return {
      name: n,
      today: td[n] || 0,
      d30: h ? h.n : 0,
      last: h ? h.last : "",
      since: h ? since(h.last) : 999,
      roles,
      rolesN: Object.values(roles).reduce((a, b) => a + b, 0),
      sub: SUB[n] ? SUB[n].n : 0,
    };
  });
  const k = obSort.k,
    dir = obSort.dir;
  rows.sort((a, b) => (k === "name" ? a.name.localeCompare(b.name, "da") : (a[k] - b[k]) || a.name.localeCompare(b.name, "da")) * dir);
  const anyPick = rows.some((r) => r.d30);
  const least = anyPick
    ? rows
        .filter((r) => r.d30 === Math.min(...rows.map((x) => x.d30)))
        .map((r) => r.name)
        .slice(0, 6)
    : [];
  const th = (key, label, title) =>
    `<th><button class="ob-sort ${obSort.k === key ? "on" : ""}" data-obs="${key}" title="${esc(title || "Sortér")}">${label}${obSort.k === key ? (dir > 0 ? " ▲" : " ▼") : ""}</button></th>`;
  const lastTxt = (r) => (!r.last ? "–" : r.since === 0 ? "i dag" : r.since === 1 ? "i går" : `${r.since} dage siden`);
  el.innerHTML = `<div class="ob-head"><h3>📊 Overblik pr. elev</h3><span class="small muted">De sidste 30 dage · kun tal, ingen noter</span><span class="sp"></span>${
    Object.keys(RL).length ? `<button class="chip-btn" data-ob="resetRoles" title="Start optællingen af roller forfra">↺ Nulstil roller</button>` : ""
  }</div>
    ${least.length && least.length < S.length ? `<p class="small" style="margin:4px 0 8px">⚖️ Færrest gange trukket: <b>${least.map(esc).join(", ")}</b>${spkFair() ? " – de har størst chance ved næste trækning." : "."}</p>` : ""}
    <div class="ob-wrap"><table class="list ob-table"><thead><tr>${th("name", "Elev")}${th("today", "🙋 I dag", "Trukket i dag")}${th("d30", "🙋 30 dage", "Trukket de sidste 30 dage")}${th("since", "Sidst trukket")}${th("rolesN", "🎭 Roller", "Grupperoller eleven har haft")}${th("sub", "🧹 Dukse-vikar", "Gange som vikar for en fraværende dukse")}</tr></thead><tbody>${rows
      .map(
        (r) => `<tr><td><button class="ek-link" data-ekopen="${esc(r.name)}" title="Åbn elevkortet"><b>${esc(r.name)}</b></button></td><td>${r.today || ""}</td><td><span class="ob-bar"><i style="width:${Math.min(100, r.d30 * 12)}%"></i></span>${r.d30}</td><td class="small">${lastTxt(r)}</td>
        <td class="small">${roleNames.filter((x) => r.roles[x]).map((x) => `<span class="ob-role" title="${esc(x)}">${icon[x] || "🎭"} ${esc(x)} ${r.roles[x]}</span>`).join(" ") || '<span class="muted">–</span>'}</td><td>${r.sub || ""}</td></tr>`,
      )
      .join("")}</tbody></table></div>
    <p class="small muted" style="margin:8px 0 0">Rollerne tælles, når grupperne bruges (vises for klassen, skifter runde eller hentes frem) – én gang pr. dag.</p>`;
}
document.addEventListener("click", async (e) => {
  const s = e.target.closest("[data-obs]");
  if (s) {
    const k = s.dataset.obs;
    obSort = { k, dir: obSort.k === k ? -obSort.dir : k === "name" ? 1 : -1 };
    return renderOverblik();
  }
  const b = e.target.closest("[data-ob]");
  if (b && b.dataset.ob === "resetRoles") {
    if (!(await confirmBox("Nulstil optællingen af grupperoller for klassen?", "Nulstil"))) return;
    checkpoint();
    cls().groups.roleDays = {};
    delete cls().groups.roleLog;
    cls().groups.roleSeen = {};
    save();
    renderOverblik();
  }
});

