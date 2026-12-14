/* KODAWARI求人 — 公開画面（概要・会員登録・ログイン・求人一覧・詳細・応募）
   個人情報はこの画面の中だけで扱い、暗号化してから送る。ブラウザの保存領域には書かない
   （保存するのは 表示言語 と ログインの合図(会員ID・有効期限・署名) だけ）。 */
(function () {
  "use strict";
  const CFG = window.KJ_CONFIG || {};
  const TXT = window.KJ_TEXT;
  const PREF = window.KJ_PREF;
  const C = window.KJ_CRYPTO;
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
  const tPlain = (key, vars) => plain((TXT[lang][key] || TXT.vi[key] || "")).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? vars[k] : m));
  const yen = (n) => (lang === "vi" ? Number(n).toLocaleString("de-DE") : Number(n).toLocaleString("ja-JP"));
  const prefName = (p) => (PREF[p] ? rubify(esc(PREF[p][LI[lang]])) : esc(p));
  const fieldName = (f, names) => { const n = (names || DATA.fields)[f]; return n ? rubify(esc(n[LI[lang]])) : esc(f); };
  const jobTitle = (j) => esc(j.title[lang] || j.title.vi);
  const visaName = (v) => t(v === "gijinkoku" ? "visa_gijinkoku" : "visa_ssw");

  /* ---------- ログイン状態（合図だけ。個人情報は持たない） ---------- */
  let session = null;
  try {
    const s = JSON.parse(localStorage.getItem("kj_session") || "null");
    if (s && s.token && s.id && s.exp > Date.now()) session = s;
  } catch (e) { /* 無視 */ }
  function setSession(token, id) {
    session = { token, id, exp: parseInt(token.split(".")[1], 36) || 0 };
    try { localStorage.setItem("kj_session", JSON.stringify(session)); } catch (e) { /* 無視 */ }
    if (demo) { demo = false; DATA.jobs = []; DATA.loaded = false; try { sessionStorage.removeItem("kj_demo"); } catch (e) { /* 無視 */ } }
  }
  /* デモ：登録なしで中を見られる。応募は送らない。タブを閉じれば終わる */
  let demo = false;
  try { demo = !session && sessionStorage.getItem("kj_demo") === "1"; } catch (e) { /* 無視 */ }
  const inside = () => !!(session || demo);
  function startDemo() {
    demo = true; form = null; done = null;
    try { sessionStorage.setItem("kj_demo", "1"); } catch (e) { /* 無視 */ }
    DATA.loaded = false; DATA.error = false;
    authBox();
  }
  function endDemo() {
    demo = false; form = null; done = null;
    DATA.jobs = []; DATA.loaded = false; DATA.error = false;
    try { sessionStorage.removeItem("kj_demo"); } catch (e) { /* 無視 */ }
    authBox();
  }
  document.addEventListener("click", (e) => {
    const s = e.target.closest("[data-demo-start]"), x = e.target.closest("[data-demo-end]");
    if (s) { e.preventDefault(); startDemo(); location.hash = "#/jobs"; }
    else if (x) { e.preventDefault(); endDemo(); location.hash = "#/"; }
  });
  let welcome = null;        // 登録完了のお知らせ（登録直後の画面だけ）
  let flash = "";            // ログイン画面に出す一言（期限切れなど）
  let nextHash = "";         // ログイン後に戻る画面
  function endSession(msgKey) {
    session = null; form = null; done = null;
    DATA.jobs = []; DATA.loaded = false; DATA.error = false;
    try { localStorage.removeItem("kj_session"); } catch (e) { /* 無視 */ }
    flash = msgKey || "";
  }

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
    authBox();
  }
  function authBox() {
    $("#hdAuth").innerHTML = demo
      ? `<span class="hd-demo">${t("demo_badge")}</span><button type="button" class="hd-out" data-demo-end>${t("demo_end")}</button><a href="#/register" class="hd-reg">${t("hd_register")}</a>`
      : session
      ? `<span class="hd-id"><i class="fas fa-user-circle"></i> ${esc(session.id)}</span><button type="button" class="hd-out" id="logout">${t("hd_logout")}</button>`
      : `<a href="#/login" class="hd-in">${t("hd_login")}</a><a href="#/register" class="hd-reg">${t("hd_register")}</a>`;
    const out = $("#logout");
    if (out) out.addEventListener("click", () => { endSession(""); location.hash = "#/"; authBox(); });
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
  const DATA = { jobs: [], fields: {}, loaded: false, error: false, summary: null };
  function api(params, body) {
    const url = CFG.apiUrl + (params ? "?" + new URLSearchParams(params) : "");
    const opt = body ? { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) } : {};
    return fetch(url, Object.assign({ redirect: "follow", credentials: "omit", cache: "no-store" }, opt))
      .then((r) => { if (!r.ok) throw new Error("http " + r.status); return r.json(); });
  }
  let jobsLoading = null;
  function loadJobs() {
    if (!inside()) return Promise.resolve();
    if (DATA.loaded) return Promise.resolve();
    if (!jobsLoading) {
      DATA.error = false;
      jobsLoading = api(null, session ? { action: "jobs", token: session.token } : { action: "demo" }).then((d) => {
        if (!d.ok && (d.error === "auth" || d.error === "stopped")) {
          endSession(d.error === "stopped" ? "err_stopped" : "err_session");
          nextHash = location.hash; location.hash = "#/login"; authBox();
          return;
        }
        if (!d.ok) throw new Error(d.error || "ng");
        DATA.jobs = d.jobs; DATA.fields = d.fields || {}; DATA.loaded = true;
      }).catch(() => { DATA.error = true; }).finally(() => { jobsLoading = null; });
    }
    return jobsLoading;
  }
  function loadSummary() {
    if (DATA.summary) return Promise.resolve();
    return api({ action: "summary" }).then((d) => { if (d.ok) DATA.summary = d; }).catch(() => { /* 概要は出せなくても先へ進める */ });
  }
  const findJob = (id) => DATA.jobs.find((j) => j.id === id);

  function banner(crumbs, img) {
    const c = [`<a href="#/">${t("crumb_home")}</a>`].concat(crumbs).join('<span class="sep">/</span>');
    return `<div class="pb" style="background-image:url('img/${img || "recument.jpg"}')"><div class="pb-crumb"><div class="wrap">${c}</div></div></div>` + demoBar() + welcomeBar();
  }
  const demoBar = () => demo ? `<div class="demo-bar"><div class="wrap"><i class="fas fa-eye"></i><span>${t("demo_bar")}</span>
      <a href="#/register" class="btn btn-apply">${t("ov_btn_register")}</a><button type="button" class="btn btn-line" data-demo-end>${t("demo_end")}</button></div></div>` : "";
  const welcomeBar = () => welcome ? `<div class="wrap"><div class="welcome" role="status"><i class="fas fa-check-circle"></i>
      <div><b>${t("rg_done_t")}</b><p>${t("rg_done_d", { id: esc(welcome.id) })}</p></div></div></div>` : "";
  const jobsCrumb = () => `<a href="#/jobs">${t("page_jobs")}</a>`;
  function waitJobs(crumbs) {
    view.innerHTML = banner(crumbs) + `<div class="wrap"><p class="empty">${DATA.error ? t("load_err") : t("loading")}</p></div>`;
  }

  /* ---------- 概要（だれでも見られる） ---------- */
  function renderHome() {
    document.title = "KODAWARI | " + tPlain("ov_title");
    const S = DATA.summary;
    const stat = (n, key) => `<li><b>${n}</b><span>${t(key)}</span></li>`;
    const stats = S ? `<ul class="ov-stats">
        ${stat(Object.keys(S.fields).length, "ov_stat_fields")}
        ${stat(Object.keys(S.prefs).length, "ov_stat_prefs")}${S.salaryMax ? stat(yen(S.salaryMax) + '<small>' + (lang === "id" ? " yen" : lang === "vi" ? " yên" : "円") + "</small>", "ov_stat_salary") : ""}
      </ul>` : "";
    const go = inside() ? "#/jobs" : "#/register";
    const fields = S ? Object.keys(S.fields).sort((a, b) => S.fields[b].n - S.fields[a].n).map((f) => {
      const x = S.fields[f];
      return `<a class="ov-field" href="${go}">
        <span class="ph">${x.photo ? `<img src="${esc(x.photo)}" alt="" loading="lazy">` : ""}</span>
        <span class="nm">${fieldName(f, S.names)}</span><span class="n">${t("ov_fields_n", { n: x.n })}</span></a>`;
    }).join("") : "";
    const prefs = S ? Object.keys(S.prefs).sort((a, b) => S.prefs[b] - S.prefs[a]).map((p) =>
      `<span class="tag">${prefName(p)} ${S.prefs[p]}</span>`).join("") : "";
    const cta = inside()
      ? `<a class="btn btn-apply btn-lg" href="#/jobs"><i class="fas fa-search"></i> ${t("ov_btn_jobs")}</a>`
      : `<a class="btn btn-apply btn-lg" href="#/register"><i class="fas fa-user-plus"></i> ${t("ov_btn_register")}</a>
         <a class="btn btn-line btn-lg" href="#/login">${t("ov_btn_login")}</a>
         <a class="btn btn-demo btn-lg" href="#/demo" data-demo-start><i class="fas fa-eye"></i> ${t("demo_btn")}</a>`;
    const flow = [["fa-user-plus", "ov_f1"], ["fa-search", "ov_f2"], ["fa-paper-plane", "ov_f3"], ["fa-comments", "ov_f4"]].map(([ic, k]) =>
      `<li><i class="fas ${ic}"></i><div><b>${t(k + "_t")}</b><p>${t(k + "_d")}</p></div></li>`).join("");
    view.innerHTML = `
    <section class="ov-hero" style="background-image:url('img/jobbg.jpg')">
      <div class="wrap"><div class="ov-hero-box">
        ${S ? `<div class="ov-count">
          <div><span>${t("ov_cnt_members")}</span><b>${yen(S.members != null ? S.members : 0)}</b><small>${t("ov_cnt_members_u")}</small></div>
          <div><span>${t("ov_cnt_jobs")}</span><b>${yen(S.activeJobs != null ? S.activeJobs : S.total)}</b><small>${t("ov_cnt_jobs_u")}</small></div>
        </div>` : ""}
        <h1>${t("ov_title")}</h1>
        <p>${t("ov_lead")}</p>
        <div class="ov-cta">${cta}</div>
      </div></div>
    </section>
    <div class="wrap">
      ${stats}
      ${S ? `<section class="ov-sec">
        <h2 class="ov-h">${t("ov_fields_h")}</h2>
        <div class="ov-fields">${fields}</div>
        <div class="tags ov-prefs">${prefs}</div>
        ${inside() ? "" : `<p class="ov-lock"><i class="fas fa-lock"></i> ${t("ov_lock")}</p>`}
      </section>` : ""}
      <section class="ov-sec">
        <h2 class="ov-h">${t("ov_flow_h")}</h2>
        <ol class="ov-flow">${flow}</ol>
      </section>
      <section class="ov-sec ov-safe">
        <i class="fas fa-shield-alt"></i>
        <div><h2>${t("ov_safe_h")}</h2><p>${t("ov_safe_d")}</p></div>
      </section>
      <div class="ov-cta ov-cta-foot">${cta}</div>
    </div>`;
  }

  /* ---------- 会員登録・ログイン・パスワード再設定 ---------- */
  const STATUS = ["tokutei", "jisshu", "ryugaku", "gijinkoku", "other", "overseas"];
  const COUNTRY = ["jp", "vn", "id", "other"];
  const JP = ["N1", "N2", "N3", "N4", "N5", "jft", "none"];
  let auth = null;          // 入力中の内容（メモリだけ。画面を離れると消す）

  const fieldRow = (key, label, req, ctrl, hint) => `<div class="fm-row" data-f="${key}">
      <label for="f_${key}">${label}${req == null ? "" : `<span class="badge${req ? "" : " opt"}">${t(req ? "req" : "opt")}</span>`}</label>
      <div>${ctrl}${hint ? `<div class="hint">${hint}</div>` : ""}<div class="fm-err" role="alert"></div></div></div>`;
  const input = (st, key, type, attrs) => `<input type="${type}" id="f_${key}" name="${key}" value="${esc(st[key] || "")}" ${attrs || ""}>`;
  /* パスワード欄＋「見せる」。確認のための2回入力はしない */
  const pwInput = (st, key, ac) => input(st, key, "password", `maxlength="128" autocomplete="${ac}"`) +
    `<label class="pw-show"><input type="checkbox" data-pwshow="f_${key}"> ${t("pw_show")}</label>`;
  document.addEventListener("change", (e) => {
    const c = e.target.closest && e.target.closest("[data-pwshow]");
    if (c) { const el = document.getElementById(c.dataset.pwshow); if (el) el.type = c.checked ? "text" : "password"; }
  });
  const select = (st, key, opts) => `<select id="f_${key}" name="${key}"><option value="">${esc(tPlain("choose"))}</option>${
    opts.map(([v, l]) => `<option value="${v}"${st[key] === v ? " selected" : ""}>${esc(plain(l))}</option>`).join("")}</select>`;
  function bindForm(f, st) {
    const upd = (e) => {
      const el = e.target; if (!(el.name in st)) return;
      if (el.type === "checkbox" && Array.isArray(st[el.name])) st[el.name] = $$(`input[name="${el.name}"]:checked`, f).map((x) => x.value);
      else st[el.name] = el.type === "checkbox" ? el.checked : el.value;
    };
    f.addEventListener("input", upd); f.addEventListener("change", upd);
  }
  function checker(f) {
    let firstBad = null;
    const set = (key, msg) => {
      const box = $(`[data-f="${key}"]`, f);
      box.classList.toggle("is-bad", !!msg);
      $(".fm-err", box).innerHTML = msg || "";
      if (msg && !firstBad) firstBad = box;
    };
    set.done = () => {
      if (firstBad) { firstBad.scrollIntoView({ behavior: "smooth", block: "center" }); const c = $("input,select,textarea", firstBad); if (c) c.focus({ preventScroll: true }); }
      return !firstBad;
    };
    return set;
  }
  const emailOk = (e) => /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 120;
  const phoneOk = (p) => { const d = p.replace(/\D/g, ""); return /^[0-9+\-() ]+$/.test(p) && d.length >= 9 && d.length <= 15; };
  function busyBtn(btn, on, label) {
    btn.disabled = on;
    btn.innerHTML = on ? `<i class="fas fa-circle-notch fa-spin"></i> ${t("working")}` : label;
  }
  const alertBox = (key) => `<div class="alert"><i class="fas fa-exclamation-triangle"></i> ${t(key)}</div>`;
  const errKey = (e) => ({ exists: "err_exists", auth: "err_login", locked: "err_locked", stopped: "err_stopped", code: "err_code", busy: "err_busy" }[e] || "err_send");
  const afterLogin = () => { const h = nextHash && !/^#\/(login|register|forgot)?$/.test(nextHash) ? nextHash : "#/jobs"; nextHash = ""; location.hash = h; authBox(); };

  function renderRegister() {
    if (!auth || auth.kind !== "rg") auth = { kind: "rg", email: "", pw: "", name: "", fb: "", phone: "", status: "", country: "", ok: false };
    document.title = tPlain("rg_title") + " | KODAWARI";
    const privacy = (CFG.links && CFG.links.privacy) || "#";
    view.innerHTML = banner([t("rg_title")]) + `
    <div class="wrap ap">
      <h1 class="pg-title">${t("rg_title")}</h1>
      <p class="pg-lead">${t("rg_lead")}</p>
      <form id="rgf" novalidate>
        <h2 class="fm-sec">${t("sec_account")}</h2>
        <div class="fm">
          ${fieldRow("email", t("fld_email"), true, input(auth, "email", "email", 'maxlength="120" autocomplete="email" spellcheck="false" inputmode="email"'))}
          ${fieldRow("pw", t("fld_pw"), true, pwInput(auth, "pw", "new-password"), t("fld_pw_hint"))}
        </div>
        <h2 class="fm-sec">${t("sec_profile")}</h2>
        <div class="fm">
          ${fieldRow("name", t("fld_name"), true, input(auth, "name", "text", 'maxlength="80" autocapitalize="characters" spellcheck="false" autocomplete="off"'), t("fld_name_hint"))}
          ${fieldRow("fb", t("fld_fb"), true, input(auth, "fb", "text", 'maxlength="200" spellcheck="false" autocomplete="off"'), t("fld_fb_hint"))}
          ${fieldRow("phone", t("fld_phone"), false, input(auth, "phone", "tel", 'maxlength="24" inputmode="tel" autocomplete="off"'), t("fld_phone_hint"))}
          ${fieldRow("status", t("fld_status"), true, select(auth, "status", STATUS.map((s) => [s, TXT[lang]["st_" + s]])))}
          ${fieldRow("country", t("fld_country"), true, select(auth, "country", COUNTRY.map((c) => [c, TXT[lang]["co_" + c]])))}
        </div>
        <div class="hp" aria-hidden="true"><label>Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
        <div class="consent" data-f="ok"><label><input type="checkbox" name="ok"${auth.ok ? " checked" : ""}> <span>${t("consent", { url: esc(privacy) })}</span></label><div class="fm-err" role="alert"></div></div>
        <p class="secure"><i class="fas fa-lock"></i><span>${t("secure")}</span></p>
        <div id="sendErr"></div>
        <div class="ap-btns"><button class="btn btn-apply btn-lg" type="submit" id="go"><i class="fas fa-user-plus"></i> ${t("btn_register")}</button></div>
        <p class="auth-alt">${t("rg_have")} <a href="#/login">${t("btn_login")}</a></p>
        ${demo ? "" : `<p class="auth-alt"><a href="#/demo" data-demo-start><i class="fas fa-eye"></i> ${t("demo_btn")}</a></p>`}
      </form>
    </div>`;
    const f = $("#rgf");
    bindForm(f, auth);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (f.website.value) return;
      const a = auth;
      a.email = C.normEmail(a.email); a.name = a.name.trim().replace(/\s+/g, " "); a.phone = a.phone.trim(); a.fb = a.fb.trim();
      const set = checker(f);
      set("email", !a.email ? t("err_req") : emailOk(a.email) ? "" : t("err_email"));
      set("pw", !a.pw ? t("err_req") : a.pw.length >= 8 ? "" : t("err_pw_short"));
      set("name", a.name ? "" : t("err_req"));
      set("fb", a.fb ? "" : t("err_req"));
      set("phone", !a.phone || phoneOk(a.phone) ? "" : t("err_phone"));
      set("status", a.status ? "" : t("err_req"));
      set("country", a.country ? "" : t("err_req"));
      set("ok", a.ok ? "" : t("err_consent"));
      if (!set.done()) return;
      const btn = $("#go"), label = btn.innerHTML;
      busyBtn(btn, true); $("#sendErr").innerHTML = "";
      try {
        const [eh, pk] = await Promise.all([C.emailHash(a.email), C.passProof(a.email, a.pw)]);
        for (let i = 0; i < 3; i++) {
          const memberId = C.newMemberId();
          const enc = await C.seal({ v: 1, email: a.email, name: a.name, fb: a.fb, phone: a.phone, status: a.status, country: a.country, lang, at: new Date().toISOString() }, memberId + "|member");
          const r = await api(null, { action: "register", memberId, eh, pk, enc, lang, website: "" });
          if (r.ok) { auth = null; setSession(r.token, r.memberId); welcome = { id: r.memberId, hash: "" }; afterLogin(); welcome.hash = location.hash; return; }
          if (r.error !== "dup") throw new Error(r.error || "ng");
        }
        throw new Error("dup");
      } catch (err) {
        $("#sendErr").innerHTML = alertBox(errKey(err.message));
        busyBtn(btn, false, label);
      }
    });
  }

  function renderLogin() {
    if (!auth || auth.kind !== "lg") auth = { kind: "lg", email: "", pw: "" };
    document.title = tPlain("lg_title") + " | KODAWARI";
    view.innerHTML = banner([t("lg_title")]) + `
    <div class="wrap ap auth">
      <h1 class="pg-title">${t("lg_title")}</h1>
      <p class="pg-lead">${t("lg_lead")}</p>
      ${flash ? `<div class="notice"><i class="fas fa-info-circle"></i> ${t(flash)}</div>` : ""}
      <form id="lgf" novalidate>
        <div class="fm">
          ${fieldRow("email", t("fld_email"), null, input(auth, "email", "email", 'maxlength="120" autocomplete="email" spellcheck="false" inputmode="email"'))}
          ${fieldRow("pw", t("fld_pw"), null, pwInput(auth, "pw", "current-password"))}
        </div>
        <div id="sendErr"></div>
        <div class="ap-btns"><button class="btn btn-teal btn-lg" type="submit" id="go">${t("btn_login")}</button></div>
        <p class="auth-alt"><a href="#/forgot">${t("lg_forgot")}</a></p>
        <p class="auth-alt">${t("lg_new")} <a href="#/register">${t("hd_register")}</a></p>
      </form>
    </div>`;
    flash = "";
    const f = $("#lgf");
    bindForm(f, auth);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const a = auth; a.email = C.normEmail(a.email);
      const set = checker(f);
      set("email", !a.email ? t("err_req") : emailOk(a.email) ? "" : t("err_email"));
      set("pw", a.pw ? "" : t("err_req"));
      if (!set.done()) return;
      const btn = $("#go"), label = btn.innerHTML;
      busyBtn(btn, true); $("#sendErr").innerHTML = "";
      try {
        const [eh, pk] = await Promise.all([C.emailHash(a.email), C.passProof(a.email, a.pw)]);
        const r = await api(null, { action: "login", eh, pk });
        if (!r.ok) throw new Error(r.error || "ng");
        auth = null; setSession(r.token, r.memberId); afterLogin();
      } catch (err) {
        $("#sendErr").innerHTML = alertBox(errKey(err.message));
        busyBtn(btn, false, label);
      }
    });
  }

  function renderForgot() {
    if (!auth || auth.kind !== "fg") auth = { kind: "fg", email: "", code: "", pw: "", fin: false };
    document.title = tPlain("fg_title") + " | KODAWARI";
    const page = CFG.facebookPage || "vietnamtrading";
    const msgr = "https://m.me/" + encodeURIComponent(page) + "?ref=reset";
    if (auth.fin) {
      view.innerHTML = banner([t("fg_title")]) + `<div class="wrap ap auth"><h1 class="pg-title">${t("fg_title")}</h1>
        <div class="notice ok"><i class="fas fa-check"></i> ${t("fg_done")}</div>
        <div class="ap-btns"><a class="btn btn-teal btn-lg" href="#/login">${t("btn_login")}</a></div></div>`;
      auth = null; return;
    }
    view.innerHTML = banner([t("fg_title")]) + `
    <div class="wrap ap auth">
      <h1 class="pg-title">${t("fg_title")}</h1>
      <p class="pg-lead">${t("fg_lead")}</p>
      <div class="msg-box" id="msg">${esc(tPlain("fg_msg"))}<span id="msgMail">${esc(auth.email)}</span></div>
      <div class="ap-btns" style="margin:0 0 26px">
        <button class="btn btn-line" type="button" id="copy"><i class="far fa-copy"></i> ${t("btn_copy")}</button>
        <a class="btn btn-msgr" href="${esc(msgr)}" target="_blank" rel="noopener"><i class="fab fa-facebook-messenger"></i> ${t("btn_msgr")}</a>
      </div>
      <form id="fgf" novalidate>
        <div class="fm">
          ${fieldRow("email", t("fld_email"), null, input(auth, "email", "email", 'maxlength="120" autocomplete="email" spellcheck="false" inputmode="email"'))}
          ${fieldRow("code", t("fld_code"), null, input(auth, "code", "text", 'maxlength="12" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false"'), t("fld_code_hint"))}
          ${fieldRow("pw", t("fld_newpw"), null, pwInput(auth, "pw", "new-password"), t("fld_pw_hint"))}
        </div>
        <div id="sendErr"></div>
        <div class="ap-btns"><button class="btn btn-teal btn-lg" type="submit" id="go">${t("btn_reset")}</button></div>
        <p class="auth-alt"><a href="#/login"><i class="fas fa-angle-left"></i> ${t("btn_login")}</a></p>
      </form>
    </div>`;
    const f = $("#fgf");
    bindForm(f, auth);
    f.addEventListener("input", (e) => { if (e.target.name === "email") $("#msgMail").textContent = e.target.value.trim(); });
    $("#copy").addEventListener("click", (e) => copyText($("#msg").textContent, e.currentTarget));
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const a = auth; a.email = C.normEmail(a.email); a.code = a.code.toUpperCase().replace(/[\s-]/g, "");
      const set = checker(f);
      set("email", !a.email ? t("err_req") : emailOk(a.email) ? "" : t("err_email"));
      set("code", /^[2-9A-HJKMNP-Z]{8}$/.test(a.code) ? "" : t("err_code"));
      set("pw", !a.pw ? t("err_req") : a.pw.length >= 8 ? "" : t("err_pw_short"));
      if (!set.done()) return;
      const btn = $("#go"), label = btn.innerHTML;
      busyBtn(btn, true); $("#sendErr").innerHTML = "";
      try {
        const [eh, pk] = await Promise.all([C.emailHash(a.email), C.passProof(a.email, a.pw)]);
        const r = await api(null, { action: "reset", eh, pk, code: a.code });
        if (!r.ok) throw new Error(r.error || "ng");
        auth = { kind: "fg", fin: true }; renderForgot(); window.scrollTo(0, 0);
      } catch (err) {
        $("#sendErr").innerHTML = alertBox(errKey(err.message));
        busyBtn(btn, false, label);
      }
    });
  }

  /* ---------- 求人一覧（会員だけ） ---------- */
  const F = { kw: "", visa: [], field: [], pref: [], sal: 0, sort: "latest", page: 1, folded: true };
  const SORTS = {
    latest: (a, b) => String(b.updated || "").localeCompare(String(a.updated || "")) || a.id.localeCompare(b.id),
    salary: (a, b) => (b.salary || 0) - (a.salary || 0),
    code: (a, b) => a.id.localeCompare(b.id),
  };

  function filtered() {
    const kw = F.kw.trim().toLowerCase();
    let list = DATA.jobs.filter((j) =>
      (!F.visa.length || F.visa.includes(j.visa)) &&
      (!F.field.length || F.field.includes(j.field)) &&
      (!F.pref.length || F.pref.includes(j.pref)) &&
      (!F.sal || (j.salary || 0) >= F.sal) &&
      (!kw || [j.id, j.title.vi, j.title.ja, j.title.id].join(" ").toLowerCase().includes(kw)));
    list = list.slice().sort(SORTS[F.sort] || SORTS.latest);
    return list;
  }
  const count = (key, val) => DATA.jobs.filter((j) => j[key] === val).length;

  function renderList() {
    document.title = tPlain("page_jobs") + " | KODAWARI";
    if (!DATA.loaded) { waitJobs([t("page_jobs")]); return; }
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
          <option value="latest"${F.sort === "latest" ? " selected" : ""}>${esc(tPlain("sort_latest"))}</option>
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
    if (!DATA.loaded) { waitJobs([jobsCrumb()]); return; }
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
    view.innerHTML = banner([jobsCrumb(), esc(j.id)]) + `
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
          <a class="back" href="#/jobs"><i class="fas fa-angle-left"></i> ${t("btn_back")}</a>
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

  /* ---------- 応募（会員だけ・登録した情報に詳しい情報を足す） ---------- */
  const GENDER = ["m", "f", "o"];
  const TESTS = ["jft", "ssw", "jisshu2", "license"];
  const EDU = ["jh", "hs", "voc", "univ"];
  const START = ["now", "1m", "3m", "later", "talk"];
  const MARITAL = ["single", "married"];
  const SP_COUNTRY = ["jp", "vn", "other"];
  const HOME = ["no", "yes", "undecided"];
  const MAX_WORKS = 8;
  const emptyWork = () => ({ from: "", to: "", job: "", company: "", place: "" });
  const ym = (v) => String(v || "").replace("-", "/");
  const workLine = (w) => `${ym(w.from)}〜${w.to ? ym(w.to) : tPlain("wk_now")}　${w.job}${w.company ? "　" + w.company : ""}${w.place ? "（" + w.place + "）" : ""}`;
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
  const today = () => new Date().toISOString().slice(0, 10);
  const memberNote = () => demo
    ? `<p class="notice demo"><i class="fas fa-eye"></i> ${t("demo_ap")}</p>`
    : `<p class="notice"><i class="fas fa-user-circle"></i> ${t("ap_member", { id: esc(session.id) })}</p>`;

  function renderApply(id) {
    if (!DATA.loaded) { waitJobs([jobsCrumb()]); return; }
    const j = findJob(id);
    if (!j) { notFound(); return; }
    if (!form || form.job !== id) form = { job: id, birth: "", gender: "", marital: "", sp_country: "", sp_area: "", sp_company: "", expiry: "", jp: "", tests: [], test_note: "",
      edu: "", major: "", works: [emptyWork()], start: "", home: "", home_from: "", home_to: "", home_reason: "", salary_wish: "", wish_place: "", note: "", ok: false };
    document.title = tPlain("ap_title") + " | KODAWARI";
    const privacy = (CFG.links && CFG.links.privacy) || "#";
    const tests = `<div class="chk">${TESTS.map((k) => `<label><input type="checkbox" name="tests" value="${k}"${form.tests.includes(k) ? " checked" : ""}> ${t("ts_" + k)}</label>`).join("")}</div>`;
    view.innerHTML = banner([jobsCrumb(), `<a href="#/job/${encodeURIComponent(j.id)}">${esc(j.id)}</a>`, t("ap_title")]) + `
    <div class="wrap ap">
      <h1 class="pg-title">${t("ap_title")}</h1>
      ${steps(1)}
      ${apJob(j)}
      ${memberNote()}
      <form id="apf" novalidate autocomplete="off">
        <h2 class="fm-sec">${t("sec_basic")}</h2>
        <div class="fm">
          ${fieldRow("birth", t("fld_birth"), true, input(form, "birth", "date", `min="1950-01-01" max="${today()}"`))}
          ${fieldRow("gender", t("fld_gender"), true, select(form, "gender", GENDER.map((g) => [g, TXT[lang]["g_" + g]])))}
          ${fieldRow("marital", t("fld_marital"), true, select(form, "marital", MARITAL.map((v) => [v, TXT[lang]["ms_" + v]])))}
          <div class="sub-fm" id="spBox"${form.marital === "married" ? "" : " hidden"}>
            ${fieldRow("sp_country", t("fld_sp_country"), true, select(form, "sp_country", SP_COUNTRY.map((v) => [v, TXT[lang]["spc_" + v]])))}
            ${fieldRow("sp_area", t("fld_sp_area"), false, input(form, "sp_area", "text", 'maxlength="60"'), t("fld_sp_area_hint"))}
            ${fieldRow("sp_company", t("fld_sp_company"), false, input(form, "sp_company", "text", 'maxlength="80"'), t("fld_sp_company_hint"))}
          </div>
          ${fieldRow("expiry", t("fld_expiry"), false, input(form, "expiry", "date", 'min="2020-01-01" max="2040-12-31"'), t("fld_expiry_hint"))}
        </div>
        <h2 class="fm-sec">${t("sec_skill")}</h2>
        <div class="fm">
          ${fieldRow("jp", t("fld_jp"), true, select(form, "jp", JP.map((v) => [v, v === "none" ? TXT[lang].jp_none : v === "jft" ? "JFT-Basic" : v])))}
          ${fieldRow("tests", t("fld_tests"), false, tests)}
          ${fieldRow("test_note", t("fld_test_note"), false, input(form, "test_note", "text", `maxlength="200" placeholder="${esc(tPlain("fld_test_note_ph"))}"`))}
        </div>
        <h2 class="fm-sec">${t("sec_career")}</h2>
        <div class="fm">
          ${fieldRow("edu", t("fld_edu"), true, select(form, "edu", EDU.map((v) => [v, TXT[lang]["ed_" + v]])))}
          ${fieldRow("major", t("fld_major"), false, input(form, "major", "text", 'maxlength="80"'))}
          ${fieldRow("works", t("fld_work"), false, worksBox(), t("fld_work_hint"))}
        </div>
        <h2 class="fm-sec">${t("sec_wish")}</h2>
        <div class="fm">
          ${fieldRow("start", t("fld_start"), true, select(form, "start", START.map((v) => [v, TXT[lang]["sw_" + v]])))}
          ${fieldRow("home", t("fld_home"), true, select(form, "home", HOME.map((v) => [v, TXT[lang]["hm_" + v]])), t("fld_home_hint"))}
          <div class="sub-fm" id="hmBox"${form.home === "yes" ? "" : " hidden"}>
            ${fieldRow("home_from", t("fld_home_period"), true, `<div class="ym2">${input(form, "home_from", "month", 'min="2026-01" max="2030-12"')}<span>〜</span>${input(form, "home_to", "month", 'min="2026-01" max="2030-12"')}</div>`)}
            ${fieldRow("home_reason", t("fld_home_reason"), false, input(form, "home_reason", "text", `maxlength="100" placeholder="${esc(tPlain("fld_home_reason_ph"))}"`))}
          </div>
          ${fieldRow("salary_wish", t("fld_salary_wish"), false, input(form, "salary_wish", "text", 'maxlength="9" inputmode="numeric"'))}
          ${fieldRow("wish_place", t("fld_wish_place"), false, input(form, "wish_place", "text", 'maxlength="80"'), t("fld_wish_place_hint"))}
          ${fieldRow("note", t("fld_note"), false, `<textarea id="f_note" name="note" maxlength="600" placeholder="${esc(tPlain("fld_note_ph"))}">${esc(form.note)}</textarea>`)}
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
    bindForm(f, form);
    f.addEventListener("change", (e) => {
      if (e.target.name === "marital") $("#spBox").hidden = e.target.value !== "married";
      if (e.target.name === "home") $("#hmBox").hidden = e.target.value !== "yes";
    });
    // 職歴の行（期間・職種・会社名・勤務地）
    f.addEventListener("input", (e) => {
      const w = e.target.dataset.w; if (!w) return;
      const [i, k] = w.split(":"); form.works[Number(i)][k] = e.target.value;
    });
    f.addEventListener("click", (e) => {
      const add = e.target.closest("[data-wadd]"), del = e.target.closest("[data-wdel]");
      if (!add && !del) return;
      e.preventDefault();
      if (add && form.works.length < MAX_WORKS) form.works.push(emptyWork());
      if (del) { form.works.splice(Number(del.dataset.wdel), 1); if (!form.works.length) form.works.push(emptyWork()); }
      const y = window.scrollY; renderApply(j.id); window.scrollTo(0, y);
      if (add) { const r = $$(".wk-row"); const last = r[r.length - 1]; if (last) $("input", last).focus({ preventScroll: true }); }
    });
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      if (f.website.value) return;          // ボット対策（人には見えない欄）
      if (validate(f)) renderConfirm(j);
    });
  }

  function worksBox() {
    const rows = form.works.map((w, i) => `<div class="wk-row">
        <div class="wk-term"><label><span>${t("wk_from")}</span><input type="month" data-w="${i}:from" value="${esc(w.from)}" min="1990-01" max="2030-12"></label>
          <label><span>${t("wk_to")}</span><input type="month" data-w="${i}:to" value="${esc(w.to)}" min="1990-01" max="2030-12"></label></div>
        <label><span>${t("wk_job")}</span><input type="text" data-w="${i}:job" value="${esc(w.job)}" maxlength="60" placeholder="${esc(tPlain("wk_job_ph"))}"></label>
        <label><span>${t("wk_company")}</span><input type="text" data-w="${i}:company" value="${esc(w.company)}" maxlength="60" placeholder="${esc(tPlain("wk_company_ph"))}"></label>
        <label><span>${t("wk_place")}</span><input type="text" data-w="${i}:place" value="${esc(w.place)}" maxlength="40" placeholder="${esc(tPlain("wk_place_ph"))}"></label>
        <button type="button" class="wk-del" data-wdel="${i}" aria-label="${esc(tPlain("wk_del"))}"><i class="fas fa-times"></i></button>
        <div class="fm-err" data-werr="${i}" role="alert"></div>
      </div>`).join("");
    return `<div class="wk">${rows}</div>${form.works.length < MAX_WORKS ? `<button type="button" class="lnk wk-add" data-wadd><i class="fas fa-plus"></i> ${t("wk_add")}</button>` : ""}`;
  }

  function validate(f) {
    const a = form;
    ["test_note", "major", "sp_area", "sp_company", "home_reason", "wish_place", "note"].forEach((k) => { a[k] = String(a[k] || "").trim(); });
    a.works.forEach((w) => { Object.keys(w).forEach((k) => { w[k] = String(w[k] || "").trim(); }); });
    a.salary_wish = String(a.salary_wish || "").replace(/[^\d]/g, "");
    const set = checker(f);
    const by = Number(String(a.birth).slice(0, 4)), nowY = new Date().getFullYear();
    set("birth", !a.birth ? t("err_req") : (/^\d{4}-\d{2}-\d{2}$/.test(a.birth) && by >= 1950 && by <= nowY - 14) ? "" : t("err_birth"));
    set("gender", a.gender ? "" : t("err_req"));
    set("marital", a.marital ? "" : t("err_req"));
    set("sp_country", a.marital !== "married" || a.sp_country ? "" : t("err_req"));
    // 職歴：空の行は無視。書いた行は「いつから」と「職種」が要る
    let wbad = "";
    a.works.forEach((w, i) => {
      const used = w.from || w.to || w.job || w.company || w.place;
      const msg = !used ? "" : !w.from || !w.job ? t("err_work_row") : (w.to && w.to < w.from) ? t("err_period") : "";
      const box = $(`[data-werr="${i}"]`, f); if (box) box.innerHTML = msg;
      if (msg && !wbad) wbad = msg;
    });
    set("works", wbad ? " " : "");
    set("home", a.home ? "" : t("err_req"));
    set("home_from", a.home !== "yes" ? "" : !a.home_from || !a.home_to ? t("err_req") : a.home_to < a.home_from ? t("err_period") : "");
    set("expiry", "");
    set("jp", a.jp ? "" : t("err_req"));
    set("edu", a.edu ? "" : t("err_req"));
    set("start", a.start ? "" : t("err_req"));
    set("ok", a.ok ? "" : t("err_consent"));
    return set.done();
  }

  const works = (a) => a.works.filter((w) => w.from && w.job);
  function renderConfirm(j) {
    const a = form, dash = "—";
    const rows = [
      [t("fld_birth"), esc(a.birth)], [t("fld_gender"), t("g_" + a.gender)],
      [t("fld_marital"), t("ms_" + a.marital) + (a.marital === "married" ? "<br>" + [t("spc_" + a.sp_country), esc(a.sp_area), esc(a.sp_company)].filter(String).join(" / ") : "")],
      [t("fld_expiry"), esc(a.expiry) || dash],
      [t("fld_jp"), jpLabel(a.jp)], [t("fld_tests"), a.tests.length ? a.tests.map((k) => t("ts_" + k)).join("<br>") : t("none_mark")],
      [t("fld_test_note"), esc(a.test_note) || dash], [t("fld_edu"), t("ed_" + a.edu)], [t("fld_major"), esc(a.major) || dash],
      [t("fld_work"), works(a).length ? works(a).map((w) => esc(workLine(w))).join("<br>") : dash], [t("fld_start"), t("sw_" + a.start)],
      [t("fld_home"), t("hm_" + a.home) + (a.home === "yes" ? `<br>${esc(ym(a.home_from))}〜${esc(ym(a.home_to))}${a.home_reason ? "　" + esc(a.home_reason) : ""}` : "")],
      [t("fld_salary_wish"), a.salary_wish ? yen(a.salary_wish) : dash], [t("fld_wish_place"), esc(a.wish_place) || dash], [t("fld_note"), esc(a.note) || dash],
    ].map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("");
    view.innerHTML = banner([jobsCrumb(), esc(j.id), t("ap_title")]) + `
    <div class="wrap ap">
      <h1 class="pg-title">${t("ap_title")}</h1>
      ${steps(2)}
      ${apJob(j)}
      <p>${t("cf_lead")}</p>
      ${memberNote()}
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
    const label = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = `<i class="fas fa-circle-notch fa-spin"></i> ${t("sending")}`;
    $("#sendErr").innerHTML = "";
    if (demo) {                               // デモ：どこにも送らない
      await new Promise((r) => setTimeout(r, 600));
      form = null;
      done = { code: "DEMO-" + Math.random().toString(36).slice(2, 6).toUpperCase(), job: j.id, demo: true };
      location.hash = "#/done";
      return;
    }
    const a = form;
    const married = a.marital === "married", home = a.home === "yes";
    const personal = { v: 2, member: session.id, birth: a.birth, gender: a.gender,
      marital: a.marital, sp_country: married ? a.sp_country : "", sp_area: married ? a.sp_area : "", sp_company: married ? a.sp_company : "",
      expiry: a.expiry, jp: a.jp, tests: a.tests, test_note: a.test_note, edu: a.edu, major: a.major, works: works(a),
      start: a.start, home: a.home, home_from: home ? a.home_from : "", home_to: home ? a.home_to : "", home_reason: home ? a.home_reason : "",
      salary_wish: a.salary_wish ? Number(a.salary_wish) : "",
      wish_place: a.wish_place, note: a.note, job: j.id, lang, at: new Date().toISOString() };
    try {
      for (let i = 0; i < 3; i++) {
        const appId = C.newApplyId();
        const enc = await C.seal(personal, appId + "|" + j.id);
        const r = await api(null, { action: "apply", token: session.token, appId, jobId: j.id, lang, enc, website: "" });
        if (r.ok) {
          form = null;                         // 入力内容を消す
          done = { code: appId, job: j.id };
          location.hash = "#/done";
          return;
        }
        if (r.error === "auth" || r.error === "stopped") {
          endSession(r.error === "stopped" ? "err_stopped" : "err_session");
          nextHash = "#/job/" + encodeURIComponent(j.id); location.hash = "#/login"; authBox();
          return;
        }
        if (r.error === "closed") throw new Error("closed");
        if (r.error !== "dup") throw new Error(r.error || "ng");
      }
      throw new Error("dup");
    } catch (err) {
      $("#sendErr").innerHTML = alertBox(err.message === "closed" ? "err_closed" : err.message === "busy" ? "err_busy" : "err_send");
      btn.disabled = false; btn.innerHTML = label;
    }
  }

  function renderDone() {
    if (!done) { location.replace("#/jobs"); return; }
    const j = findJob(done.job);
    const msg = tPlain("dn_msg", { job: done.job, code: done.code });
    const page = (CFG.facebookPage || "vietnamtrading");
    const msgr = "https://m.me/" + encodeURIComponent(page) + "?ref=" + encodeURIComponent(done.code);
    document.title = tPlain("dn_title") + " | KODAWARI";
    view.innerHTML = banner([jobsCrumb(), t("step3")]) + `
    <div class="wrap dn">
      ${steps(3)}
      <div class="dn-ok"><i class="fas fa-check"></i></div>
      <h2>${t("dn_title")}</h2>
      ${j ? apJob(j) : ""}
      <div class="dn-code"><div class="k">${t("dn_code")}</div><div class="v">${esc(done.code)}</div></div>
      ${done.demo ? `<p class="notice demo"><i class="fas fa-eye"></i> ${t("demo_done")}</p>` : ""}
      <p class="dn-lead">${t("dn_lead")}</p>
      <ol class="dn-steps"><li>${t("dn_s1")}</li><li>${t("dn_s2")}</li><li>${t("dn_s3")}</li></ol>
      <div class="msg-box" id="msg">${esc(msg)}</div>
      <div class="ap-btns">
        <button class="btn btn-line btn-lg" type="button" id="copy"><i class="far fa-copy"></i> ${t("btn_copy")}</button>
        <a class="btn btn-msgr btn-lg"${done.demo ? ' aria-disabled="true" tabindex="-1"' : ` href="${esc(msgr)}" target="_blank" rel="noopener"`}><i class="fab fa-facebook-messenger"></i> ${t("btn_msgr")}</a>
      </div>
      <small>${t("dn_keep")}</small>
      <p style="margin-top:26px"><a class="back" href="#/jobs"><i class="fas fa-angle-left"></i> ${t("dn_more")}</a></p>
    </div>`;
    window.scrollTo(0, 0);
    $("#copy").addEventListener("click", (e) => copyText(msg, e.currentTarget));
  }
  function copyText(text, b) {
    const ok = () => { b.innerHTML = `<i class="fas fa-check"></i> ${t("copied")}`; };
    const sel = () => { const r = document.createRange(); r.selectNodeContents($("#msg")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, sel); else sel();
  }

  function notFound() {
    view.innerHTML = banner([jobsCrumb()]) + `<div class="wrap"><p class="empty">${t("err_closed")}</p><p style="text-align:center"><a class="btn btn-line" href="#/jobs">${t("btn_back")}</a></p></div>`;
  }

  /* ---------- ルーター ---------- */
  const MEMBER_ONLY = /^\/(jobs|job\/|apply\/|done)/;
  function route() {
    const h = location.hash.replace(/^#/, "") || "/";
    const m = h.match(/^\/(job|apply)\/([^/?#]+)/);
    $(".hd-nav").classList.remove("open");
    if (session && session.exp <= Date.now()) { endSession("err_session"); authBox(); }
    if (h === "/demo") { if (!session) startDemo(); location.replace("#/jobs"); return; }
    if (MEMBER_ONLY.test(h) && !inside()) { nextHash = "#" + h; location.replace("#/register"); return; }
    if (session && /^\/(login|register|forgot)$/.test(h)) { location.replace("#/jobs"); return; }
    if (!(m && m[1] === "apply")) form = null;    // 応募画面から離れたら入力内容を消す
    if (h !== "/done") done = null;
    if (welcome && welcome.hash && location.hash !== welcome.hash) welcome = null;
    const authPage = { "/register": "rg", "/login": "lg", "/forgot": "fg" }[h];
    if (!authPage || (auth && auth.kind !== authPage)) auth = null;   // 登録・ログイン画面から離れたら入力内容を消す
    $$(".hd-nav [data-nav]").forEach((a) => a.classList.toggle("is-on", a.dataset.nav === (h === "/" ? "home" : MEMBER_ONLY.test(h) ? "jobs" : "")));

    if (h === "/") { renderHome(); if (!DATA.summary) loadSummary().then(() => { if ((location.hash || "#/") === "#/" || location.hash === "") renderHome(); }); }
    else if (h === "/register") renderRegister();
    else if (h === "/login") renderLogin();
    else if (h === "/forgot") renderForgot();
    else if (m && m[1] === "job") renderDetail(decodeURIComponent(m[2]));
    else if (m && m[1] === "apply") renderApply(decodeURIComponent(m[2]));
    else if (h === "/done") renderDone();
    else if (h === "/jobs") renderList();
    else { location.replace("#/"); return; }
    if (MEMBER_ONLY.test(h) && inside() && !DATA.loaded && !DATA.error) loadJobs().then(() => { if (location.hash.replace(/^#/, "") === h) route(); });
    window.scrollTo(0, 0);
    view.focus({ preventScroll: true });
  }
  window.addEventListener("hashchange", route);

  applyStatic();
  route();
})();
