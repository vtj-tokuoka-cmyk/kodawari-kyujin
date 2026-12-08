/* KODAWARI求人 — 公開画面（求人一覧・詳細・応募）
   個人情報はこの画面の中だけで扱い、暗号化してから送る。ブラウザの保存領域には書かない。 */
(function () {
  "use strict";
  const CFG = window.KJ_CONFIG || {};
  const TXT = window.KJ_TEXT;
  const PREF = window.KJ_PREF;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const view = $("#view");
  const PER_PAGE = 10;
  const LI = { vi: 0, ja: 1, id: 2 };

  /* ---------- 言語 ---------- */
  let lang = "vi";
  try { const s = localStorage.getItem("kj_lang"); if (s in TXT) lang = s; } catch (e) { /* 保存できない環境 */ }
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rubify = (s) => s.replace(/([々一-鿿]+)\{([^}]+)\}/g, "<ruby>$1<rt>$2</rt></ruby>");
  const plain = (s) => String(s).replace(/([々一-鿿]+)\{[^}]+\}/g, "$1");   // ふりがなだけ外す（{v} などの差し込みは残す）
  function t(key, vars) {
    let s = (TXT[lang] && TXT[lang][key]) || TXT.vi[key] || "";
    s = rubify(s);
    if (vars) for (const k in vars) s = s.split("{" + k + "}").join(vars[k]);
    return s;
  }
  const tPlain = (key, vars) => plain((TXT[lang][key] || "")).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? vars[k] : m));
  const yen = (n) => (lang === "vi" ? Number(n).toLocaleString("de-DE") : Number(n).toLocaleString("ja-JP"));
  const prefName = (p) => (PREF[p] ? rubify(esc(PREF[p][LI[lang]])) : esc(p));
  const fieldName = (f) => (DATA.fields[f] ? rubify(esc(DATA.fields[f][LI[lang]])) : esc(f));
  const jobTitle = (j) => esc(j.title[lang] || j.title.vi);
  const visaName = (v) => t(v === "gijinkoku" ? "visa_gijinkoku" : "visa_ssw");

  function applyStatic() {
    document.documentElement.lang = lang;
    document.body.className = "lang-" + lang;
    $$("[data-t]").forEach((el) => { el.innerHTML = t(el.dataset.t); });
    $$("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
    const L = CFG.links || {};
    $$("[data-link]").forEach((a) => {
      const u = L[a.dataset.link];
      const href = typeof u === "object" ? (u[lang] || u.vi) : u;
      if (href) a.href = href; else a.removeAttribute("href");
    });
    $("#year").textContent = new Date().getFullYear();
  }
  $$("[data-lang]").forEach((b) => b.addEventListener("click", () => {
    lang = b.dataset.lang;
    try { localStorage.setItem("kj_lang", lang); } catch (e) { /* 無視 */ }
    applyStatic(); route();
  }));
  $(".hd-burger").addEventListener("click", (e) => {
    const nav = $(".hd-nav"); const open = !nav.classList.contains("open");
    nav.classList.toggle("open", open); e.currentTarget.setAttribute("aria-expanded", String(open));
  });

  /* ---------- データ ---------- */
  const DATA = { jobs: [], fields: {}, loaded: false, error: false };
  function api(params, body) {
    const url = CFG.apiUrl + (params ? "?" + new URLSearchParams(params) : "");
    const opt = body ? { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) } : {};
    return fetch(url, Object.assign({ redirect: "follow", credentials: "omit", cache: "no-store" }, opt))
      .then((r) => { if (!r.ok) throw new Error("http " + r.status); return r.json(); });
  }
  function loadJobs() {
    return api({ action: "jobs" }).then((d) => {
      if (!d.ok) throw new Error(d.error || "ng");
      DATA.jobs = d.jobs; DATA.fields = d.fields || {}; DATA.loaded = true;
    }).catch(() => { DATA.error = true; });
  }
  const findJob = (id) => DATA.jobs.find((j) => j.id === id);

  /* ---------- 検索条件（画面内だけ） ---------- */
  const F = { kw: "", visa: [], field: [], pref: [], sal: 0, sort: "code", page: 1, folded: true };

  function banner(crumbs) {
    const c = [`<a href="#/">${t("crumb_home")}</a>`].concat(crumbs).join('<span class="sep">/</span>');
    return `<div class="pb" style="background-image:url('img/recument.jpg')"><div class="pb-crumb"><div class="wrap">${c}</div></div></div>`;
  }

  /* ---------- 一覧 ---------- */
  function filtered() {
    const kw = F.kw.trim().toLowerCase();
    let list = DATA.jobs.filter((j) =>
      (!F.visa.length || F.visa.includes(j.visa)) &&
      (!F.field.length || F.field.includes(j.field)) &&
      (!F.pref.length || F.pref.includes(j.pref)) &&
      (!F.sal || (j.salary || 0) >= F.sal) &&
      (!kw || [j.id, j.title.vi, j.title.ja, j.title.id].join(" ").toLowerCase().includes(kw)));
    list = list.slice().sort(F.sort === "salary" ? (a, b) => (b.salary || 0) - (a.salary || 0) : (a, b) => a.id.localeCompare(b.id));
    return list;
  }
  const count = (key, val) => DATA.jobs.filter((j) => j[key] === val).length;

  function renderList() {
    document.title = tPlain("page_jobs") + " | KODAWARI";
    if (!DATA.loaded) {
      view.innerHTML = banner([t("page_jobs")]) + `<div class="wrap"><p class="empty">${DATA.error ? t("load_err") : t("loading")}</p></div>`;
      return;
    }
    const fields = Object.keys(DATA.fields).filter((f) => count("field", f));
    const prefs = Array.from(new Set(DATA.jobs.map((j) => j.pref))).sort((a, b) => count("pref", b) - count("pref", a));
    const box = (name, val, label, on, n) =>
      `<label><input type="checkbox" name="${name}" value="${esc(val)}"${on ? " checked" : ""}> ${label} <span class="n">(${n})</span></label>`;
    const sals = [0, 160000, 180000, 200000, 230000, 250000];
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    F.page = Math.min(F.page, pages);
    const rows = list.slice((F.page - 1) * PER_PAGE, F.page * PER_PAGE).map(jobRow).join("");

    view.innerHTML = banner([t("page_jobs")]) + `
    <div class="wrap">
      <h1 class="pg-title">${t("page_jobs")}</h1>
      <form class="sch${F.folded ? " is-folded" : ""}" id="sch" role="search">
        <div class="sch-bar">
          <div class="kw"><i class="fas fa-search"></i><label class="sr" for="kw">${t("f_keyword")}</label>
            <input type="search" id="kw" name="kw" value="${esc(F.kw)}" placeholder="${esc(tPlain("f_keyword_ph"))}"></div>
          <label class="sr" for="sal">${t("f_salary")}</label>
          <select id="sal" name="sal">${sals.map((v) => `<option value="${v}"${F.sal === v ? " selected" : ""}>${
            v ? esc(tPlain("f_salary_from", { v: yen(v) })) : esc(tPlain("f_salary") + ": " + tPlain("f_salary_any"))}</option>`).join("")}</select>
          <button class="btn-search" type="submit">${t("f_search")}</button>
        </div>
        <div class="sch-body">
          <div class="sch-row"><div class="lb">${t("f_field")}</div><div class="chk">${
            fields.map((f) => box("field", f, fieldName(f), F.field.includes(f), count("field", f))).join("")}</div></div>
          <div class="sch-row more"><div class="lb">${t("f_area")}</div><div class="chk">${
            prefs.map((p) => box("pref", p, prefName(p), F.pref.includes(p), count("pref", p))).join("")}</div></div>
          <div class="sch-row more"><div class="lb">${t("f_visa")}</div><div class="chk">${
            ["ssw", "gijinkoku"].filter((v) => count("visa", v)).map((v) => box("visa", v, visaName(v), F.visa.includes(v), count("visa", v))).join("")}</div></div>
        </div>
        <div class="sch-foot">
          <button type="button" class="lnk" id="fold">${F.folded ? '<i class="fas fa-plus"></i> ' + t("f_more") : '<i class="fas fa-minus"></i> ' + t("f_less")}</button>
          <button type="button" class="lnk" id="reset"><i class="fas fa-undo"></i> ${t("f_reset")}</button>
        </div>
      </form>
      <div class="ls-head">
        <div>${t("count", { n: list.length })}</div>
        <select id="sort" aria-label="sort">
          <option value="code"${F.sort === "code" ? " selected" : ""}>${esc(tPlain("sort_new"))}</option>
          <option value="salary"${F.sort === "salary" ? " selected" : ""}>${esc(tPlain("sort_salary"))}</option>
        </select>
      </div>
      ${rows || `<p class="empty">${t("no_jobs")}</p>`}
      ${pages > 1 ? `<nav class="pager" aria-label="pages">${Array.from({ length: pages }, (_, i) =>
        `<button type="button" data-page="${i + 1}"${i + 1 === F.page ? ' aria-current="page"' : ""}>${i + 1}</button>`).join("")}</nav>` : '<div style="height:40px"></div>'}
    </div>`;

    const form = $("#sch");
    const read = () => {
      F.kw = $("#kw").value; F.sal = Number($("#sal").value) || 0;
      ["field", "pref", "visa"].forEach((n) => { F[n] = $$(`input[name=${n}]:checked`, form).map((i) => i.value); });
      F.page = 1;
    };
    form.addEventListener("submit", (e) => { e.preventDefault(); read(); renderList(); });
    form.addEventListener("change", (e) => { if (e.target.type === "checkbox" || e.target.id === "sal") { read(); renderList(); } });
    $("#fold").addEventListener("click", () => { F.folded = !F.folded; renderList(); });
    $("#reset").addEventListener("click", () => { Object.assign(F, { kw: "", visa: [], field: [], pref: [], sal: 0, page: 1 }); renderList(); });
    $("#sort").addEventListener("change", (e) => { F.sort = e.target.value; F.page = 1; renderList(); });
    $$("[data-page]").forEach((b) => b.addEventListener("click", () => {
      F.page = Number(b.dataset.page); renderList(); $(".ls-head").scrollIntoView({ behavior: "smooth" });
    }));
  }

  function metaItems(j) {
    const out = [];
    if (j.salary) out.push(`<li><i class="fas fa-yen-sign"></i><span class="pay">${t("salary", { v: yen(j.salary) })}</span></li>`);
    out.push(`<li><i class="fas fa-map-marker-alt"></i><span>${prefName(j.pref)}</span></li>`);
    out.push(`<li><i class="fas fa-briefcase"></i><span>${fieldName(j.field)}</span></li>`);
    out.push(`<li><i class="fas fa-language"></i><span>${t("jp", { v: esc(j.jp) })}</span></li>`);
    return out.join("");
  }
  function tagItems(j) {
    const out = [];
    if (j.dorm) out.push(`<span class="tag">${t("dorm")}</span>`);
    if (j.beginner) out.push(`<span class="tag">${t("beginner")}</span>`);
    if (j.holidays) out.push(`<span class="tag">${t("holidays", { n: esc(j.holidays) })}</span>`);
    return out.join("");
  }
  function jobRow(j) {
    const href = "#/job/" + encodeURIComponent(j.id);
    const ph = j.photos[0] ? `<img src="${esc(j.photos[0])}" alt="" loading="lazy">` : "";
    return `<article class="job">
      <a class="job-ph" href="${href}" tabindex="-1" aria-hidden="true">${ph}</a>
      <div>
        <span class="job-code">${esc(j.id)}</span><span class="job-visa">${visaName(j.visa)}</span>
        <h2><a href="${href}">${jobTitle(j)}</a></h2>
        <ul class="meta">${metaItems(j)}</ul>
        <div class="tags">${tagItems(j)}</div>
      </div>
      <div class="job-act">
        <a class="btn btn-line" href="${href}">${t("btn_detail")}</a>
        <a class="btn btn-apply" href="#/apply/${encodeURIComponent(j.id)}">${t("btn_apply")}</a>
      </div>
    </article>`;
  }

  /* ---------- 詳細 ---------- */
  function bodyHtml(txt) {
    // 【見出し】で区切られた本文 → 見出し＋段落
    return esc(txt).split(/\n?(【[^】]+】)\n?/).filter((s) => s.trim()).map((s) =>
      /^【[^】]+】$/.test(s) ? `<h4>${s.slice(1, -1)}</h4>` : `<p>${s.trim()}</p>`).join("");
  }
  function renderDetail(id) {
    const j = findJob(id);
    if (!j) { notFound(); return; }
    document.title = plain(j.title[lang] || j.title.vi) + " | KODAWARI";
    const photos = j.photos.length ? j.photos : [];
    const info = [
      ["fa-hashtag", t("code"), esc(j.id)],
      ["fa-id-card", t("f_visa"), visaName(j.visa)],
      ["fa-briefcase", t("f_field"), fieldName(j.field)],
      ["fa-map-marker-alt", t("f_area"), prefName(j.pref)],
      j.salary ? ["fa-yen-sign", t("f_salary"), t("salary", { v: yen(j.salary) })] : null,
      ["fa-language", t("fld_jp"), esc(j.jp)],
    ].filter(Boolean).map(([ic, k, v]) => `<li><i class="fas ${ic}"></i><div><span class="k">${k}</span><span class="v">${v}</span></div></li>`).join("");
    view.innerHTML = banner([`<a href="#/">${t("page_jobs")}</a>`, esc(j.id)]) + `
    <div class="wrap">
      <div class="dt">
        <div>
          <span class="job-code">${esc(j.id)}</span><span class="job-visa">${visaName(j.visa)}</span>
          <h1 class="dt-title">${jobTitle(j)}</h1>
          ${photos.length ? `<div class="gal-main"><img id="galimg" src="${esc(photos[0])}" alt=""></div>
          ${photos.length > 1 ? `<div class="gal-th">${photos.map((p, i) =>
            `<button type="button" data-src="${esc(p)}" aria-pressed="${i === 0}"><img src="${esc(p)}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}` : ""}
          <div class="tags" style="margin-top:14px">${tagItems(j)}</div>
          <section class="dt-sec">
            <h3>${t("d_body")}</h3>
            ${lang !== "vi" ? `<div class="mt-note"><i class="fas fa-info-circle"></i> ${t("mt_note")}</div>` : ""}
            <div class="body-txt">${bodyHtml(j.body[lang] || j.body.vi)}</div>
            ${j.source ? `<a class="src-link" href="${esc(j.source)}" target="_blank" rel="noopener"><i class="fas fa-external-link-alt"></i> ${t("d_source")}</a>` : ""}
          </section>
          <a class="back" href="#/"><i class="fas fa-angle-left"></i> ${t("btn_back")}</a>
        </div>
        <aside class="side">
          <h3>${t("d_info")}</h3>
          <ul class="info">${info}</ul>
          <a class="btn btn-apply btn-lg" href="#/apply/${encodeURIComponent(j.id)}"><i class="fas fa-paper-plane"></i> ${t("btn_apply")}</a>
          <p class="lead">${t("d_apply_lead")}</p>
        </aside>
      </div>
    </div>`;
    $$(".gal-th button").forEach((b) => b.addEventListener("click", () => {
      $("#galimg").src = b.dataset.src;
      $$(".gal-th button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    }));
  }

  /* ---------- 応募 ---------- */
  const STATUS = ["tokutei", "jisshu", "ryugaku", "gijinkoku", "other", "overseas"];
  const JP = ["N1", "N2", "N3", "N4", "N5", "jft", "none"];
  let form = null;          // 入力中の内容（メモリだけ。送信・離脱で消す）
  let done = null;          // 完了画面に出す応募番号

  const jpLabel = (v) => (v === "none" ? t("jp_none") : v === "jft" ? t("jp_jft") : esc(v));
  function steps(n) {
    return `<ol class="steps">${["step1", "step2", "step3"].map((k, i) => `<li class="${i < n ? "on" : ""}">${t(k)}</li>`).join("")}</ol>`;
  }
  function apJob(j) {
    return `<div class="ap-job">${j.photos[0] ? `<img src="${esc(j.photos[0])}" alt="">` : "<span></span>"}
      <div><div class="k">${t("ap_job")} · ${esc(j.id)}</div><div class="t">${jobTitle(j)}</div></div></div>`;
  }

  function renderApply(id) {
    const j = findJob(id);
    if (!j) { notFound(); return; }
    if (!form || form.job !== id) form = { job: id, name: "", fb: "", phone: "", status: "", jp: "", place: "", note: "", ok: false };
    document.title = tPlain("ap_title") + " | KODAWARI";
    const row = (key, label, req, ctrl, hint) => `<div class="fm-row" data-f="${key}">
        <label for="f_${key}">${label}<span class="badge${req ? "" : " opt"}">${t(req ? "req" : "opt")}</span></label>
        <div>${ctrl}${hint ? `<div class="hint">${hint}</div>` : ""}<div class="fm-err" role="alert"></div></div></div>`;
    const inp = (key, type, attrs) => `<input type="${type}" id="f_${key}" name="${key}" value="${esc(form[key])}" ${attrs || ""}>`;
    const sel = (key, opts) => `<select id="f_${key}" name="${key}"><option value="">${esc(tPlain("choose"))}</option>${
      opts.map(([v, l]) => `<option value="${v}"${form[key] === v ? " selected" : ""}>${esc(plain(l))}</option>`).join("")}</select>`;
    const privacy = (CFG.links && CFG.links.privacy) || "#";
    view.innerHTML = banner([`<a href="#/">${t("page_jobs")}</a>`, `<a href="#/job/${encodeURIComponent(j.id)}">${esc(j.id)}</a>`, t("ap_title")]) + `
    <div class="wrap ap">
      <h1 class="pg-title">${t("ap_title")}</h1>
      ${steps(1)}
      ${apJob(j)}
      <form id="apf" novalidate autocomplete="off">
        <div class="fm">
          ${row("name", t("fld_name"), true, inp("name", "text", 'maxlength="80" autocapitalize="characters" spellcheck="false"'), t("fld_name_hint"))}
          ${row("fb", t("fld_fb"), true, inp("fb", "text", 'maxlength="200" spellcheck="false"'), t("fld_fb_hint"))}
          ${row("phone", t("fld_phone"), true, inp("phone", "tel", 'maxlength="24" inputmode="tel"'), t("fld_phone_hint"))}
          ${row("status", t("fld_status"), true, sel("status", STATUS.map((s) => [s, TXT[lang]["st_" + s]])))}
          ${row("jp", t("fld_jp"), true, sel("jp", JP.map((v) => [v, v === "none" ? TXT[lang].jp_none : v === "jft" ? "JFT-Basic" : v])))}
          ${row("place", t("fld_place"), false, inp("place", "text", 'maxlength="60"'), t("fld_place_hint"))}
          ${row("note", t("fld_note"), false, `<textarea id="f_note" name="note" maxlength="600" placeholder="${esc(tPlain("fld_note_ph"))}">${esc(form.note)}</textarea>`)}
        </div>
        <div class="hp" aria-hidden="true"><label>Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
        <div class="consent" data-f="ok"><label><input type="checkbox" name="ok"${form.ok ? " checked" : ""}> <span>${t("consent", { url: esc(privacy) })}</span></label><div class="fm-err" role="alert"></div></div>
        <p class="secure"><i class="fas fa-lock"></i><span>${t("secure")}</span></p>
        <div class="ap-btns">
          <a class="btn btn-line btn-lg" href="#/job/${encodeURIComponent(j.id)}"><i class="fas fa-angle-left"></i> ${t("btn_back")}</a>
          <button class="btn btn-teal btn-lg" type="submit">${t("btn_confirm")} <i class="fas fa-angle-right"></i></button>
        </div>
      </form>
    </div>`;
    const f = $("#apf");
    f.addEventListener("input", (e) => { if (e.target.name in form) form[e.target.name] = e.target.type === "checkbox" ? e.target.checked : e.target.value; });
    f.addEventListener("change", (e) => { if (e.target.name in form) form[e.target.name] = e.target.type === "checkbox" ? e.target.checked : e.target.value; });
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      if (f.website.value) return;          // ボット対策（人には見えない欄）
      if (validate(f)) { form.step = 2; renderConfirm(j); }
    });
  }

  function validate(f) {
    let firstBad = null;
    const set = (key, msg) => {
      const box = $(`[data-f="${key}"]`, f);
      box.classList.toggle("is-bad", !!msg);
      $(".fm-err", box).innerHTML = msg || "";
      if (msg && !firstBad) firstBad = box;
    };
    form.name = form.name.trim().replace(/\s+/g, " ");
    form.fb = form.fb.trim(); form.phone = form.phone.trim(); form.place = form.place.trim(); form.note = form.note.trim();
    set("name", form.name ? "" : t("err_req"));
    set("fb", form.fb ? "" : t("err_req"));
    const digits = form.phone.replace(/\D/g, "");
    set("phone", !form.phone ? t("err_req") : (/^[0-9+\-() ]+$/.test(form.phone) && digits.length >= 9 && digits.length <= 15) ? "" : t("err_phone"));
    set("status", form.status ? "" : t("err_req"));
    set("jp", form.jp ? "" : t("err_req"));
    set("ok", form.ok ? "" : t("err_consent"));
    if (firstBad) { firstBad.scrollIntoView({ behavior: "smooth", block: "center" }); const c = $("input,select,textarea", firstBad); if (c) c.focus({ preventScroll: true }); }
    return !firstBad;
  }

  function renderConfirm(j) {
    const rows = [
      [t("fld_name"), esc(form.name)], [t("fld_fb"), esc(form.fb)], [t("fld_phone"), esc(form.phone)],
      [t("fld_status"), t("st_" + form.status)], [t("fld_jp"), jpLabel(form.jp)],
      [t("fld_place"), esc(form.place) || "—"], [t("fld_note"), esc(form.note) || "—"],
    ].map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("");
    view.innerHTML = banner([`<a href="#/">${t("page_jobs")}</a>`, esc(j.id), t("ap_title")]) + `
    <div class="wrap ap">
      <h1 class="pg-title">${t("ap_title")}</h1>
      ${steps(2)}
      ${apJob(j)}
      <p>${t("cf_lead")}</p>
      <table class="cf">${rows}</table>
      <p class="secure"><i class="fas fa-lock"></i><span>${t("secure")}</span></p>
      <div id="sendErr"></div>
      <div class="ap-btns">
        <button class="btn btn-line btn-lg" type="button" id="edit"><i class="fas fa-angle-left"></i> ${t("btn_edit")}</button>
        <button class="btn btn-apply btn-lg" type="button" id="send"><i class="fas fa-paper-plane"></i> ${t("btn_send")}</button>
      </div>
    </div>`;
    window.scrollTo(0, 0);
    $("#edit").addEventListener("click", () => renderApply(j.id));
    $("#send").addEventListener("click", (e) => send(j, e.currentTarget));
  }

  async function send(j, btn) {
    btn.disabled = true; btn.innerHTML = `<i class="fas fa-circle-notch fa-spin"></i> ${t("sending")}`;
    $("#sendErr").innerHTML = "";
    const personal = { v: 1, name: form.name, fb: form.fb, phone: form.phone, status: form.status, jp: form.jp,
      place: form.place, note: form.note, job: j.id, lang, at: new Date().toISOString() };
    try {
      for (let i = 0; i < 3; i++) {
        const appId = KJ_CRYPTO.newApplyId();
        const enc = await KJ_CRYPTO.seal(personal, appId + "|" + j.id);
        const r = await api(null, { action: "apply", appId, jobId: j.id, lang, enc, website: "" });
        if (r.ok) {
          form = null;                         // 入力内容を消す
          done = { code: appId, job: j.id };
          location.hash = "#/done";
          return;
        }
        if (r.error === "closed") throw new Error("closed");
        if (r.error !== "dup") throw new Error(r.error || "ng");
      }
      throw new Error("dup");
    } catch (err) {
      $("#sendErr").innerHTML = `<div class="alert"><i class="fas fa-exclamation-triangle"></i> ${t(err.message === "closed" ? "err_closed" : "err_send")}</div>`;
      btn.disabled = false; btn.innerHTML = `<i class="fas fa-paper-plane"></i> ${t("btn_send")}`;
    }
  }

  function renderDone() {
    if (!done) { location.replace("#/"); return; }
    const j = findJob(done.job);
    const msg = tPlain("dn_msg", { job: done.job, code: done.code });
    const page = (CFG.facebookPage || "vietnamtrading");
    const msgr = "https://m.me/" + encodeURIComponent(page) + "?ref=" + encodeURIComponent(done.code);
    document.title = tPlain("dn_title") + " | KODAWARI";
    view.innerHTML = banner([`<a href="#/">${t("page_jobs")}</a>`, t("step3")]) + `
    <div class="wrap dn">
      ${steps(3)}
      <div class="dn-ok"><i class="fas fa-check"></i></div>
      <h2>${t("dn_title")}</h2>
      ${j ? apJob(j) : ""}
      <div class="dn-code"><div class="k">${t("dn_code")}</div><div class="v">${esc(done.code)}</div></div>
      <p class="dn-lead">${t("dn_lead")}</p>
      <ol class="dn-steps"><li>${t("dn_s1")}</li><li>${t("dn_s2")}</li><li>${t("dn_s3")}</li></ol>
      <div class="msg-box" id="msg">${esc(msg)}</div>
      <div class="ap-btns">
        <button class="btn btn-line btn-lg" type="button" id="copy"><i class="far fa-copy"></i> ${t("btn_copy")}</button>
        <a class="btn btn-msgr btn-lg" href="${esc(msgr)}" target="_blank" rel="noopener"><i class="fab fa-facebook-messenger"></i> ${t("btn_msgr")}</a>
      </div>
      <small>${t("dn_keep")}</small>
      <p style="margin-top:26px"><a class="back" href="#/"><i class="fas fa-angle-left"></i> ${t("dn_more")}</a></p>
    </div>`;
    window.scrollTo(0, 0);
    $("#copy").addEventListener("click", (e) => {
      const b = e.currentTarget;
      const ok = () => { b.innerHTML = `<i class="fas fa-check"></i> ${t("copied")}`; };
      if (navigator.clipboard) navigator.clipboard.writeText(msg).then(ok, () => selectMsg());
      else selectMsg();
    });
  }
  function selectMsg() { const r = document.createRange(); r.selectNodeContents($("#msg")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }

  function notFound() {
    view.innerHTML = banner([t("page_jobs")]) + `<div class="wrap"><p class="empty">${t("err_closed")}</p><p style="text-align:center"><a class="btn btn-line" href="#/">${t("btn_back")}</a></p></div>`;
  }

  /* ---------- ルーター ---------- */
  function route() {
    const h = location.hash.replace(/^#/, "") || "/";
    const m = h.match(/^\/(job|apply)\/([^/?#]+)/);
    $(".hd-nav").classList.remove("open");
    if (!(m && m[1] === "apply")) form = null;    // 応募画面から離れたら入力内容を消す
    if (h !== "/done") done = null;
    if (m && m[1] === "job") renderDetail(decodeURIComponent(m[2]));
    else if (m && m[1] === "apply") renderApply(decodeURIComponent(m[2]));
    else if (h === "/done") renderDone();
    else renderList();
    window.scrollTo(0, 0);
    view.focus({ preventScroll: true });
  }
  window.addEventListener("hashchange", route);

  applyStatic();
  route();
  loadJobs().then(route);
})();
