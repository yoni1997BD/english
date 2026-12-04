// Pure learning logic: cards from content, replaying the review log, the queue, answer checks, import merge.
// No DOM and no storage here, so node --test covers all of it (tests/deck.test.mjs).
import { DefaultScheduler, Rating, State } from "./vendor/fsrs.js";

export { Rating, State };
export const MODES = ["meaning", "recall", "situation"];
export const SETTINGS = { retention: 0.9, learningSteps: ["10m"], relearningSteps: ["10m"], newPerDay: 10, dayStartHour: 4, learnAheadMin: 20 };
export const fsrs = await DefaultScheduler({
  version: "FSRS-6", desiredRetention: SETTINGS.retention,
  learningSteps: SETTINGS.learningSteps, relearningSteps: SETTINGS.relearningSteps, enableFuzz: false,
});

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;

// ---- content → cards and audio clips ----
export const cardsOf = (expressions) =>
  expressions.filter((e) => !e.retired).flatMap((e) => MODES.map((mode) => ({ id: `${e.id}:${mode}`, mode, expr: e })));

/** The 3 clips of an expression. The file name carries rev, so changed text gets a new file (and a fresh cache). */
export const clipsOf = (e) => [
  { key: "expr", text: e.en },
  { key: "ex1", text: e.example.en },
  { key: "resp", text: e.situation.response.en },
].map((c) => ({ ...c, path: `audio/${e.id}.r${e.rev}.${c.key}.m4a` }));

// ---- days start at 04:00 local time ----
const dayKey = (t) => {
  const d = new Date(+t - SETTINGS.dayStartHour * HOUR);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export function nextDayStart(now) {
  const d = new Date(+now - SETTINGS.dayStartHour * HOUR);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 1);
  return new Date(+d + SETTINGS.dayStartHour * HOUR);
}

// ---- replay: card states are derived from the log, never stored ----
const byTime = (a, b) => (a.ratedAt < b.ratedAt ? -1 : a.ratedAt > b.ratedAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Map card id → { card (ts-fsrs), first, last } after replaying every review in ratedAt order. */
export function replay(reviews) {
  const states = new Map();
  for (const r of [...reviews].sort(byTime)) {
    const now = new Date(r.ratedAt);
    const s = states.get(r.card) ?? { card: fsrs.newCard({ cardId: r.card, now }), first: r.ratedAt };
    s.card = fsrs.review({ card: s.card, grade: r.rating, now }).card;
    s.last = r.ratedAt;
    states.set(r.card, s);
  }
  return states;
}

export const recall = (card, now) => (card.lastReviewAt ? fsrs.model.forgettingCurve(card, Math.max(0, (+now - +card.lastReviewAt) / DAY)) : 0);

/**
 * What to show next. Order: due learning steps → due reviews (lowest predicted recall first) → new cards
 * (≤ newPerDay a day, meaning → recall → situation, each unlocked a day after the previous one) → a learning step
 * due within learnAheadMin. A card whose sibling (same expression, other mode) was rated today waits until tomorrow.
 * Returns { next, left, nextAt }: next = { id, mode, expr, state } or null.
 */
export function queue(expressions, reviews, now = new Date()) {
  const states = replay(reviews);
  const today = dayKey(now);
  const ratedToday = new Map(); // expression id → card ids rated today
  for (const r of reviews) if (dayKey(new Date(r.ratedAt)) === today) {
    const set = ratedToday.get(r.expr) ?? new Set();
    set.add(r.card);
    ratedToday.set(r.expr, set);
  }
  const buried = (c) => [...(ratedToday.get(c.expr.id) ?? [])].some((id) => id !== c.id);
  const startedToday = [...states.values()].filter((s) => dayKey(new Date(s.first)) === today).length;

  const learning = [], due = [], ahead = [], fresh = [];
  let nextAt = null;
  const later = (t) => { if (!nextAt || t < nextAt) nextAt = t; };
  const tomorrow = nextDayStart(now);
  for (const c of cardsOf(expressions)) {
    const s = states.get(c.id);
    if (!s) { fresh.push(c); continue; }
    const item = { ...c, state: s.card };
    const dueAt = s.card.dueAt;
    const isLearning = s.card.state === State.Learning || s.card.state === State.Relearning;
    if (isLearning) {
      if (dueAt <= now) learning.push(item);
      else { later(dueAt); if (+dueAt - +now <= SETTINGS.learnAheadMin * MIN) ahead.push(item); }
    } else if (buried(c)) later(dueAt > tomorrow ? dueAt : tomorrow);
    else if (dueAt <= now) due.push(item);
    else later(dueAt);
  }
  learning.sort((a, b) => a.state.dueAt - b.state.dueAt);
  due.sort((a, b) => recall(a.state, now) - recall(b.state, now));
  ahead.sort((a, b) => a.state.dueAt - b.state.dueAt);

  // New cards: per expression, the first mode not started yet, if the previous mode was first rated before today.
  const newOk = [];
  const room = Math.max(0, SETTINGS.newPerDay - startedToday);
  for (const e of expressions.filter((x) => !x.retired)) {
    const mode = MODES.find((m) => !states.has(`${e.id}:${m}`));
    if (!mode) continue;
    const prev = MODES[MODES.indexOf(mode) - 1];
    const card = fresh.find((c) => c.id === `${e.id}:${mode}`);
    if (prev && dayKey(new Date(states.get(`${e.id}:${prev}`).first)) === today) { later(tomorrow); continue; }
    if (buried(card) || newOk.length >= room) { later(tomorrow); continue; }
    newOk.push({ ...card, state: null });
  }

  const ready = [...learning, ...due, ...newOk];
  const next = ready[0] ?? ahead[0] ?? null;
  return { next, left: ready.length || (next ? 1 : 0), nextAt };
}

/** Next due time for each rating, for the buttons. */
export function preview(item, now = new Date()) {
  const card = item.state ?? fsrs.newCard({ cardId: item.id, now });
  return [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy].map((grade) => {
    const next = fsrs.review({ card, grade, now }).card;
    return { grade, dueAt: next.dueAt, card: next };
  });
}

export function intervalLabel(ms) {
  const m = Math.round(ms / MIN);
  if (m < 60) return `${m} דק׳`;
  const h = Math.round(ms / HOUR);
  if (h < 24) return `${h} שע׳`;
  const d = Math.round(ms / DAY);
  if (d === 1) return "יום";
  if (d < 60) return `${d} ימים`;
  if (d < 365) return `${Math.round(d / 30)} חוד׳`;
  return `${(d / 365).toFixed(d < 3650 ? 1 : 0).replace(/\.0$/, "")} שנים`;
}

// ---- typed answers: string comparison only, never a model (capitals, punctuation, spaces, curly apostrophes ignored) ----
export const normalize = (s) => (s ?? "")
  .toLowerCase()
  .replace(/[‘’ʼ`´]/g, "'")
  .replace(/[“”]/g, '"')
  .replace(/\s+/g, " ")
  .trim()
  .replace(/[\s.,!?;:…"]+$/u, "")
  .trim();
const words = (s) => normalize(s).replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();

/** recall: "exact" | "none". situation: "contains" | "none" (does the reply contain the expression?). */
export function check(mode, typed, expr) {
  const targets = [expr.en, ...(expr.accept ?? [])];
  if (!normalize(typed)) return "none";
  if (mode === "recall") return targets.some((t) => words(t) === words(typed)) ? "exact" : "none";
  const reply = ` ${words(typed)} `;
  return targets.some((t) => reply.includes(` ${words(t)} `)) ? "contains" : "none";
}

// ---- import: add by id, never delete or overwrite ----
export const EXPORT_FORMAT = "english-iphone-study/export";
export const EXPORT_VERSION = 1;

const isIso = (s) => typeof s === "string" && !Number.isNaN(Date.parse(s));
export const validReview = (r) => r && typeof r.id === "string" && typeof r.card === "string" && /^exp-\d{4}:(meaning|recall|situation)$/.test(r.card)
  && Number.isInteger(r.rating) && r.rating >= 1 && r.rating <= 4 && isIso(r.ratedAt);
export const validReport = (r) => r && typeof r.id === "string" && typeof r.card === "string" && Array.isArray(r.kinds) && isIso(r.createdAt);

/** Throws on a file that isn't an export. Returns { reviews, reports } with only the valid records. */
export function parseExport(data) {
  if (!data || data.format !== EXPORT_FORMAT) throw new Error("הקובץ אינו גיבוי של האפליקציה");
  if (data.formatVersion > EXPORT_VERSION) throw new Error("הגיבוי נוצר בגרסה חדשה יותר. עדכנו את האפליקציה קודם");
  return {
    reviews: (Array.isArray(data.reviews) ? data.reviews : []).filter(validReview),
    reports: (Array.isArray(data.reports) ? data.reports : []).filter(validReport),
  };
}

export const makeId = (prefix, now = Date.now()) => `${prefix}_${now}_${Math.random().toString(36).slice(2, 6)}`;
