// Screens and session flow. Logic lives in deck.js, storage in db.js, content in content.js.
import { EXPRESSIONS, CONTENT_VERSION } from "./content.js";
import * as deck from "./deck.js";
import * as db from "./db.js";

const VERSION = "1.0.0"; // keep equal to VERSION in sw.js (tests/deck.test.mjs checks)
const VOICE = "Fenrir (Kokoro-82M am_fenrir)";
const DAY = 86_400_000;
const MODE_LABEL = { meaning: "הבנת ביטוי", recall: "שליפה פעילה", situation: "תרגול מצבים" };
const RATINGS = [
  { grade: 1, name: "Again", he: "לא שלפתי" },
  { grade: 2, name: "Hard", he: "במאמץ" },
  { grade: 3, name: "Good", he: "שלפתי" },
  { grade: 4, name: "Easy", he: "מיידי" },
];
const REPORT_KINDS = [
  ["unclear-translation", "תרגום לא ברור"],
  ["unnatural-example", "דוגמה לא טבעית"],
  ["confusing-situation", "מצב מבלבל"],
  ["audio", "בעיה בשמע"],
  ["other", "אחר"],
];
const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

const $app = document.getElementById("app");
const S = { reviews: [], reports: [], meta: {}, card: null, timer: 0 };

// ---- tiny DOM helper: text always goes through textContent ----
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== "list" && k !== "form") el[k] = v;
    else if (v !== false) el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}
const en = (text, cls = "") => h("p", { className: `en ${cls}`, lang: "en-US", dir: "ltr", textContent: text });
const he = (text, cls = "") => h("p", { className: `he ${cls}`, dir: "rtl", textContent: text });

// ---- audio: pre-generated clips, fetched into blobs (avoids iOS range requests on cached files) ----
const player = new Audio();
const ready = new Map(); // path → object URL
const loading = new Map();
function load(path) {
  if (!loading.has(path)) loading.set(path, fetch(path).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
    .then((b) => { const url = URL.createObjectURL(b); ready.set(path, url); return url; })
    .catch((e) => { loading.delete(path); throw e; }));
  return loading.get(path);
}
async function play(path) {
  player.pause();
  const url = ready.get(path) ?? await load(path).catch(() => null); // ready → play inside the tap (iOS)
  if (!url) return;
  player.src = url;
  player.currentTime = 0;
  player.play().catch(() => {});
}
const SPEAKER = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
function speaker(expr, key) {
  const clip = deck.clipsOf(expr).find((c) => c.key === key);
  const b = h("button", { type: "button", className: "play", ariaLabel: "השמעה", onclick: () => {
    if (S.card) { S.card.audio[key]++; if (!S.card.revealed) S.card.audio.beforeReveal++; }
    play(clip.path);
  } });
  b.innerHTML = SPEAKER;
  return b;
}
const line = (expr, key, text, cls) => h("div", { className: "line" }, en(text, cls), speaker(expr, key));

// ---- card session ----
function startCard(item) {
  const now = Date.now();
  S.card = { item, shownAt: now, hiddenMs: 0, hiddenSince: document.hidden ? now : 0, interrupted: false,
    revealed: false, revealedAt: 0, typed: "", match: "none", alsoValid: false,
    audio: { expr: 0, ex1: 0, ex2: 0, resp: 0, beforeReveal: 0 } };
  for (const c of deck.clipsOf(item.expr)) load(c.path).catch(() => {});
}
document.addEventListener("visibilitychange", () => {
  const c = S.card;
  if (document.hidden) { if (c && !c.revealed) c.hiddenSince = Date.now(); return; }
  if (c?.hiddenSince) { c.hiddenMs += Date.now() - c.hiddenSince; c.hiddenSince = 0; c.interrupted = true; }
  if (!S.card) render(); // finished screen: something may be due now
});

function reveal(typed = "") {
  const c = S.card;
  c.typed = typed.trim();
  c.match = c.item.mode === "meaning" ? "none" : deck.check(c.item.mode, c.typed, c.item.expr);
  c.revealed = true;
  c.revealedAt = Date.now();
  document.activeElement?.blur(); // closes the iPhone keyboard so the answer and ratings show
  render();
  scrollTo({ top: 0 });
}

async function rate(grade) {
  const c = S.card;
  if (!c || c.saving) return;
  c.saving = true;
  const now = new Date();
  const { item } = c;
  const before = item.state;
  const after = deck.preview(item, now).find((p) => p.grade === grade).card;
  const rec = {
    id: deck.makeId("r", +now), v: 1, app: VERSION, content: CONTENT_VERSION,
    card: item.id, expr: item.expr.id, rev: item.expr.rev, mode: item.mode,
    shownAt: new Date(c.shownAt).toISOString(), revealedAt: new Date(c.revealedAt).toISOString(), ratedAt: now.toISOString(),
    activeMs: Math.max(0, c.revealedAt - c.shownAt - c.hiddenMs), interrupted: c.interrupted,
    typed: c.typed, expected: item.expr.en, match: c.match, alsoValid: c.alsoValid, rating: grade,
    audio: c.audio,
    sched: {
      before: before ? deck.State[before.state] ?? before.state : "New",
      elapsedDays: before?.lastReviewAt ? +((+now - +before.lastReviewAt) / DAY).toFixed(3) : 0,
      R: before ? +deck.recall(before, now).toFixed(4) : null,
      S: +after.stability.toFixed(4), D: +after.difficulty.toFixed(4),
      scheduledDays: +((+after.dueAt - +now) / DAY).toFixed(3), due: after.dueAt.toISOString(),
    },
  };
  try {
    await db.add("reviews", rec);
    S.reviews.push(rec);
    S.card = null;
  } catch {
    c.saving = false;
    toast("השמירה נכשלה. נסו שוב");
    return;
  }
  render();
}

// ---- screens ----
function header(item) {
  const left = item ? deck.queue(EXPRESSIONS, S.reviews).left : 0;
  return h("header", { className: "top" },
    h("button", { type: "button", className: "icon", ariaLabel: "תפריט", textContent: "⋯", onclick: openMenu }),
    item ? h("span", { className: "mode", textContent: MODE_LABEL[item.mode] }) : h("span"),
    h("span", { className: "left" }, item ? `עוד ${left}` : "",
      item ? h("button", { type: "button", className: "icon flag", ariaLabel: "דיווח על בעיה בכרטיס", textContent: "⚑", onclick: openReport }) : null),
  );
}

function render() {
  clearTimeout(S.timer);
  if (!S.card) {
    const { next, nextAt } = deck.queue(EXPRESSIONS, S.reviews);
    if (next) startCard(next);
    else return show(finished(nextAt));
  }
  const c = S.card;
  show(h("article", { className: "card" }, c.revealed ? back(c) : front(c)), c.item);
  if (!c.revealed) document.querySelector("[data-autofocus]")?.focus({ preventScroll: true });
}
function show(content, item) {
  $app.replaceChildren(...[header(item), installHint(), content].filter(Boolean));
}

function answerForm(c, multiline) {
  const field = multiline
    ? h("textarea", { rows: 3, className: "answer", lang: "en-US", dir: "ltr", placeholder: "Type your reply…", "data-autofocus": true,
        autocomplete: "off", autocorrect: "off", autocapitalize: "off", spellcheck: false, enterkeyhint: "done",
        onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); reveal(field.value); } } })
    : h("input", { type: "text", className: "answer", lang: "en-US", dir: "ltr", placeholder: "Type in English…", "data-autofocus": true,
        autocomplete: "off", autocorrect: "off", autocapitalize: "off", spellcheck: false, enterkeyhint: "done" });
  return h("form", { className: "answer-form", onsubmit: (e) => { e.preventDefault(); reveal(field.value); } },
    field,
    h("button", { type: "submit", className: "primary", textContent: "בדיקה" }),
    h("button", { type: "button", className: "link", textContent: c.item.mode === "recall" ? "לא זוכר · הצג" : "לא יודע · הצג", onclick: () => reveal("") }),
  );
}

function front(c) {
  const e = c.item.expr;
  if (c.item.mode === "recall") return [he(e.he, "prompt"), answerForm(c, false)];
  if (c.item.mode === "meaning") return [
    line(e, "expr", e.en, "prompt"),
    he("מה המשמעות?", "ask"),
    h("button", { type: "button", className: "primary", textContent: "הצג פירוש", onclick: () => reveal("") }),
  ];
  return [he(e.situation.he, "situation"), he("התגובה שלך באנגלית:", "ask"), answerForm(c, true)];
}

function yourAnswer(c) {
  const badge = c.item.mode === "recall"
    ? (c.match === "exact" ? ["ok", "✓ מדויק"] : ["no", "✗ שונה"])
    : (c.match === "contains" ? ["ok", "✓ הביטוי מופיע בתשובה"] : ["no", "○ הביטוי לא נמצא בתשובה"]);
  return h("div", { className: "yours" },
    h("span", { className: "label", textContent: "התשובה שלך" }),
    c.typed ? en(c.typed, "typed") : he("—", "typed"),
    h("span", { className: `badge ${badge[0]}`, textContent: badge[1] }));
}

function back(c) {
  const e = c.item.expr;
  const examples = h("div", { className: "examples" },
    e.examples.map((x, i) => h("div", { className: "example" }, line(e, `ex${i + 1}`, x.en), he(x.he))));
  const alsoValid = c.typed && c.match === "none" && c.item.mode !== "meaning"
    ? h("label", { className: "also" }, h("input", { type: "checkbox", checked: c.alsoValid, onchange: (ev) => { c.alsoValid = ev.target.checked; } }), "התשובה שלי גם נכונה")
    : null;
  const parts = [];
  if (c.item.mode === "recall") parts.push(he(e.he, "context"), yourAnswer(c), line(e, "expr", e.en, "target"));
  else if (c.item.mode === "meaning") parts.push(line(e, "expr", e.en, "target"), he(e.he, "meaning"));
  else parts.push(he(e.situation.he, "context"), yourAnswer(c),
    h("p", { className: "label", textContent: "תגובה טבעית" }), line(e, "resp", e.situation.response.en, "target"), he(e.situation.response.he),
    h("p", { className: "label", textContent: "הביטוי" }), line(e, "expr", e.en));
  parts.push(h("hr"), examples, alsoValid, ratingBar(c));
  return parts;
}

function ratingBar(c) {
  const now = new Date();
  const previews = deck.preview(c.item, now);
  return h("div", { className: "ratings", role: "group", ariaLabel: "דירוג" },
    RATINGS.map((r) => {
      const p = previews.find((x) => x.grade === r.grade);
      return h("button", { type: "button", className: `rate g${r.grade}`, onclick: () => rate(r.grade) },
        h("span", { className: "name", lang: "en", textContent: r.name }),
        h("span", { className: "ivl", textContent: deck.intervalLabel(+p.dueAt - +now) }),
        h("span", { className: "mean", textContent: r.he }));
    }));
}

function when(t) {
  const d = new Date(t);
  const hm = d.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit", hour12: false });
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - +today) / DAY);
  if (days === 0) return `היום ב-${hm}`;
  if (days === 1) return `מחר ב-${hm}`;
  return `ב-${d.toLocaleDateString("he-IL", { day: "numeric", month: "numeric" })} ב-${hm}`;
}
const backupAge = () => {
  const last = S.meta.lastExportAt ?? S.meta.createdAt;
  return last ? Math.floor((Date.now() - Date.parse(last)) / DAY) : 0;
};

function finished(nextAt) {
  if (nextAt && +nextAt - Date.now() < 2 * 3600_000) S.timer = setTimeout(render, Math.max(1000, +nextAt - Date.now() + 500));
  const age = backupAge();
  return h("section", { className: "done" },
    h("h1", { textContent: "אין כרגע מה לתרגל" }),
    nextAt ? he(`הכרטיס הבא ${when(nextAt)}`, "next") : null,
    S.reviews.length && age >= 14 ? h("p", { className: "backup" }, `הגיבוי האחרון לפני ${age} ימים · `,
      h("button", { type: "button", className: "link", textContent: "ייצוא", onclick: async () => { toast(await exportData()); render(); } })) : null);
}

function installHint() {
  if (standalone || !/iPhone|iPad|iPod/.test(navigator.userAgent)) return null;
  return h("p", { className: "install" }, "להתקנה: שיתוף ← הוספה למסך הבית, ומתרגלים רק מהאייקון.");
}

let toastTimer;
function toast(text) {
  let t = document.querySelector(".toast");
  if (!t) document.body.append(t = h("div", { className: "toast", role: "status" }));
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}

// ---- report sheet (⚑) ----
function openReport() {
  const c = S.card;
  if (!c) return;
  const comment = h("textarea", { rows: 3, placeholder: "הערה (לא חובה)", dir: "auto" });
  const boxes = REPORT_KINDS.map(([kind, label]) => h("label", { className: "check" }, h("input", { type: "checkbox", value: kind }), label));
  const dlg = h("dialog", { className: "sheet", onclose: () => dlg.remove() },
    h("form", { method: "dialog", onsubmit: async (e) => {
      if (e.submitter?.value !== "save") return;
      const kinds = boxes.map((b) => b.firstChild).filter((i) => i.checked).map((i) => i.value);
      if (!kinds.length && !comment.value.trim()) { e.preventDefault(); toast("בחרו סוג בעיה או כתבו הערה"); return; }
      const now = new Date();
      const rec = { id: deck.makeId("p", +now), v: 1, app: VERSION, content: CONTENT_VERSION,
        card: c.item.id, expr: c.item.expr.id, rev: c.item.expr.rev, mode: c.item.mode,
        stage: c.revealed ? "after-reveal" : "before-reveal", kinds, comment: comment.value.trim(), voice: VOICE, createdAt: now.toISOString() };
      try { await db.add("reports", rec); S.reports.push(rec); toast("הדיווח נשמר"); } catch { toast("השמירה נכשלה"); }
    } },
      h("h2", { textContent: "דיווח על בעיה בכרטיס" }),
      h("div", { className: "checks" }, boxes),
      comment,
      h("div", { className: "row" },
        h("button", { type: "submit", value: "save", className: "primary", textContent: "שמירה" }),
        h("button", { type: "submit", value: "cancel", textContent: "ביטול" }))));
  document.body.append(dlg);
  dlg.showModal();
}

// ---- menu: export, import, version, updates ----
function openMenu() {
  const status = h("p", { className: "status", role: "status" });
  const fileInput = h("input", { type: "file", accept: "application/json,.json", hidden: true, onchange: () => importData(fileInput, status) });
  const updStatus = h("p", { className: "status", role: "status" });
  const restart = h("button", { type: "button", className: "primary", hidden: true, textContent: "הפעלה מחדש לעדכון", onclick: applyUpdate });
  const last = S.meta.lastExportAt ? new Date(S.meta.lastExportAt).toLocaleDateString("he-IL") : "עדיין לא";
  const dlg = h("dialog", { className: "sheet", onclose: () => dlg.remove() },
    h("h2", { textContent: "תפריט" }),
    h("div", { className: "row" },
      h("button", { type: "button", textContent: "ייצוא נתונים", onclick: async () => { status.textContent = await exportData(); } }),
      h("button", { type: "button", textContent: "ייבוא גיבוי", onclick: () => fileInput.click() })),
    fileInput, status,
    h("p", { className: "meta" }, `גיבוי אחרון: ${last} · ${S.reviews.length} חזרות · ${S.reports.length} דיווחים`),
    h("hr"),
    h("div", { className: "row" },
      h("span", { className: "version", textContent: `גרסה ${VERSION}` }),
      h("button", { type: "button", textContent: "בדיקת עדכונים", onclick: () => checkUpdates(updStatus, restart) })),
    updStatus, restart,
    h("p", { className: "meta" }, `תוכן ${CONTENT_VERSION} · קול: `, h("bdi", { textContent: "Fenrir" })),
    h("form", { method: "dialog" }, h("button", { className: "close", textContent: "סגירה" })));
  document.body.append(dlg);
  dlg.showModal();
  navigator.serviceWorker?.getRegistration().then((reg) => { if (reg?.waiting) { updStatus.textContent = "גרסה חדשה מוכנה"; restart.hidden = false; } });
}

function snapshot() {
  const states = deck.replay(S.reviews);
  return {
    format: deck.EXPORT_FORMAT, formatVersion: deck.EXPORT_VERSION, exportedAt: new Date().toISOString(),
    app: VERSION, contentVersion: CONTENT_VERSION,
    device: { standalone, persisted: S.meta.persisted ?? null, deviceId: S.meta.deviceId, createdAt: S.meta.createdAt, voice: VOICE },
    settings: { ...deck.SETTINGS, weights: deck.fsrs.config.weights, maximumInterval: deck.fsrs.config.maximumInterval, fuzz: false },
    contentSnapshot: EXPRESSIONS,
    cards: [...states].map(([id, s]) => ({ id, state: deck.State[s.card.state] ?? s.card.state, S: s.card.stability, D: s.card.difficulty,
      due: s.card.dueAt.toISOString(), reps: s.card.reps, lapses: s.card.lapses, first: s.first, last: s.last })),
    reviews: S.reviews, reports: S.reports,
  };
}

async function exportData() {
  const date = new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
  const file = new File([JSON.stringify(snapshot(), null, 1)], `english-study-${date}.json`, { type: "application/json" });
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else {
      const a = h("a", { href: URL.createObjectURL(file), download: file.name });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    }
  } catch (e) {
    return e?.name === "AbortError" ? "הייצוא בוטל" : "הייצוא נכשל";
  }
  const at = new Date().toISOString();
  await db.setMeta("lastExportAt", at);
  S.meta.lastExportAt = at;
  return `יוצא הקובץ ${file.name}`;
}

async function importData(input, status) {
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const { reviews, reports } = deck.parseExport(JSON.parse(await file.text()));
    const addedR = await db.addMany("reviews", reviews);
    const addedP = await db.addMany("reports", reports);
    S.reviews = await db.all("reviews");
    S.reports = await db.all("reports");
    status.textContent = `נוספו ${addedR} חזרות (${reviews.length - addedR} כבר היו) ו-${addedP} דיווחים.`;
    if (!S.card?.revealed) { S.card = null; render(); }
  } catch (e) {
    status.textContent = e instanceof SyntaxError ? "הקובץ אינו JSON תקין" : e.message || "הייבוא נכשל";
  }
}

let reloading = false;
async function checkUpdates(status, restart) {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) { status.textContent = "העדכונים פועלים רק מהקישור באינטרנט"; return; }
  if (!navigator.onLine) { status.textContent = "אין חיבור לרשת"; return; }
  status.textContent = "בודק…";
  try { await reg.update(); } catch { status.textContent = "אין חיבור לרשת"; return; }
  const sw = reg.installing ?? reg.waiting;
  if (!sw) { status.textContent = "הגרסה עדכנית"; return; }
  status.textContent = "מוריד עדכון…";
  if (sw.state !== "installed") await new Promise((res) => sw.addEventListener("statechange", () => { if (sw.state === "installed" || sw.state === "redundant") res(); }));
  if (!reg.waiting) { status.textContent = "העדכון נכשל. נסו שוב מאוחר יותר"; return; }
  status.textContent = "גרסה חדשה מוכנה";
  restart.hidden = false;
}
async function applyUpdate() {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg?.waiting) return location.reload();
  reloading = true;
  reg.waiting.postMessage("skip-waiting");
}
navigator.serviceWorker?.addEventListener("controllerchange", () => { if (reloading) location.reload(); });

// ---- desktop keys: Space reveals, 1–4 rate (Enter submits the form natively) ----
document.addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]") || e.metaKey || e.ctrlKey || e.altKey) return;
  const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName);
  const c = S.card;
  if (!c || typing) return;
  if (!c.revealed && e.key === " " && c.item.mode === "meaning") { e.preventDefault(); reveal(""); }
  if (c.revealed && /^[1-4]$/.test(e.key)) rate(+e.key);
});

// ---- start ----
async function start() {
  try {
    S.meta = await db.initMeta();
    [S.reviews, S.reports] = await Promise.all([db.all("reviews"), db.all("reports")]);
  } catch {
    $app.replaceChildren(h("section", { className: "done" }, h("h1", { textContent: "האחסון במכשיר לא זמין" }),
      he("פתחו את האפליקציה מהאייקון במסך הבית או ב-Safari רגיל (לא בגלישה פרטית).")));
    return;
  }
  render();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
start();
