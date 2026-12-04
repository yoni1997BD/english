// Queue rules, answer checks, import parsing, content integrity, audio and offline-cache lists.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { EXPRESSIONS } from "../content.js";
import * as deck from "../deck.js";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const MIN = 60_000, DAY = 86_400_000;
const at = (day, h, m = 0) => new Date(2026, 0, 4 + day, h, m); // local time, so the 04:00 day start is exact
let n = 0;
const r = (card, rating, when) => ({ id: `r_${++n}`, card, expr: card.split(":")[0], rating, ratedAt: when.toISOString() });
const withSettings = (patch, fn) => { const old = { ...deck.SETTINGS }; Object.assign(deck.SETTINGS, patch); try { fn(); } finally { Object.assign(deck.SETTINGS, old); } };
const { Again, Hard, Good } = deck.Rating;

// ---- content ----
const APPROVED = [
  ["I see where you're coming from", "אני מבין מאיפה אתה מגיע"],
  ["You have a point", "יש משהו במה שאתה אומר"],
  ["That's a fair point", "זאת נקודה לגיטימית"],
  ["I couldn't agree more", "אני מסכים איתך לחלוטין"],
  ["I wouldn't go that far", "לא הייתי מרחיק לכת עד כדי כך"],
  ["That's one way to look at it", "זו דרך אחת להסתכל על זה"],
  ["As far as I'm concerned", "מבחינתי"],
  ["Now that you mention it", "עכשיו כשאתה מזכיר את זה"],
  ["I beg to differ", "אני דווקא לא מסכים"],
  ["I wouldn't necessarily say that", "לא בהכרח הייתי אומר את זה"],
];

test("content: the 10 approved expressions and meanings, unique permanent ids, complete entries", () => {
  assert.deepEqual(EXPRESSIONS.map((e) => [e.en, e.he]), APPROVED);
  assert.equal(new Set(EXPRESSIONS.map((e) => e.id)).size, EXPRESSIONS.length);
  for (const e of EXPRESSIONS) {
    assert.match(e.id, /^exp-\d{4}$/);
    assert.ok(Number.isInteger(e.rev) && e.rev >= 1, e.id);
    assert.equal(e.examples.length, 2, e.id);
    for (const x of [...e.examples, e.situation.response]) assert.ok(x.en && x.he, e.id);
    assert.ok(e.situation.he, e.id);
    assert.ok(e.examples.every((x) => deck.check("situation", x.en, e) === "contains"), `${e.id}: every example uses the expression`);
    assert.equal(deck.check("situation", e.situation.response.en, e), "contains", `${e.id}: the reply uses the expression`);
  }
  assert.equal(deck.cardsOf(EXPRESSIONS).length, 30);
});

test("audio: 40 clips, one file each, and sw.js caches exactly those plus every app file", () => {
  const clips = EXPRESSIONS.filter((e) => !e.retired).flatMap(deck.clipsOf);
  assert.equal(clips.length, 40);
  for (const c of clips) assert.ok(existsSync(new URL(c.path, ROOT)), `missing ${c.path}: run tools/make-audio.py`);
  const sw = read("sw.js");
  const audio = JSON.parse(sw.match(/const AUDIO = (\[[\s\S]*?\]);/)[1].replace(/,\s*\]$/, "]"));
  assert.deepEqual(audio, clips.map((c) => c.path), "sw.js audio list is out of date: run tools/make-audio.py");
  const app = JSON.parse(sw.match(/const APP = (\[[\s\S]*?\]);/)[1].replace(/\s+/g, " "));
  for (const p of app.filter((p) => p !== "./")) assert.ok(existsSync(new URL(p, ROOT)), `sw.js caches a missing file: ${p}`);
  assert.match(read("tools/make-audio.py"), /^VOICE, SPEED, LANG = "am_fenrir"/m, "one voice for every clip: Fenrir");
});

test("version: sw.js and app.js agree", () => {
  const v = (f) => read(f).match(/const VERSION = "([^"]+)"/)[1];
  assert.equal(v("sw.js"), v("app.js"));
});

// ---- answers ----
test("recall check: ignores capitals, end punctuation, extra spaces and curly apostrophes; accepts listed variants", () => {
  const e = EXPRESSIONS.find((x) => x.id === "exp-0004");
  for (const typed of ["I couldn't agree more", "i couldn’t agree more.", "  I  couldn't agree   more!! ", "I could not agree more"]) {
    assert.equal(deck.check("recall", typed, e), "exact", typed);
  }
  for (const typed of ["I can't agree more", "couldn't agree more", "", "   "]) assert.equal(deck.check("recall", typed, e), "none", typed);
});

test("situation check: the reply contains the expression as whole words", () => {
  const e = EXPRESSIONS.find((x) => x.id === "exp-0005");
  assert.equal(deck.check("situation", "Hmm, I wouldn’t go that far — they're just busy.", e), "contains");
  assert.equal(deck.check("situation", "Well I would not go that far", e), "contains");
  assert.equal(deck.check("situation", "I wouldn't go that farther", e), "none");
  assert.equal(deck.check("situation", "I don't think so.", e), "none");
});

// ---- queue ----
test("empty log: the first card is exp-0001 meaning, 10 new meaning cards today", () => {
  const q = deck.queue(EXPRESSIONS, [], at(1, 10));
  assert.equal(q.next.id, "exp-0001:meaning");
  assert.equal(q.left, 10);
  assert.equal(q.next.state, null);
});

test("new cards: unlock one mode per day (meaning → recall → situation), siblings wait until tomorrow", () => {
  const log = [r("exp-0001:meaning", Good, at(1, 10))];
  let q = deck.queue(EXPRESSIONS, log, at(1, 10, 1));
  assert.equal(q.next.id, "exp-0002:meaning", "recall of exp-0001 is locked today");
  assert.ok(+q.nextAt <= +at(2, 4), "something is due by tomorrow 04:00");
  q = deck.queue(EXPRESSIONS, log, at(2, 3, 59));
  assert.equal(q.next.id, "exp-0002:meaning", "03:59 still belongs to day 1");
  q = deck.queue(EXPRESSIONS, log, at(2, 4, 0));
  assert.equal(q.next.id, "exp-0001:recall", "unlocked at 04:00 the next day");
  log.push(r("exp-0001:recall", Good, at(2, 9)));
  q = deck.queue(EXPRESSIONS.slice(0, 1), log, at(2, 9, 1));
  assert.equal(q.next, null, "situation locked until tomorrow; meaning (due day 3) waits too");
  q = deck.queue(EXPRESSIONS.slice(0, 1), log, at(3, 9));
  assert.ok(q.next, "day 3 has a card");
  const first = q.next.id;
  log.push(r(first, Good, at(3, 9)));
  q = deck.queue(EXPRESSIONS.slice(0, 1), log, at(3, 9, 1));
  assert.equal(q.next, null, `after ${first} the sibling waits until tomorrow`);
  q = deck.queue(EXPRESSIONS.slice(0, 1), log, at(4, 9));
  assert.ok(q.next && q.next.id !== first, "the sibling comes back the next day");
});

test("new-card limit per day", () => {
  withSettings({ newPerDay: 3 }, () => {
    const log = ["exp-0001", "exp-0002", "exp-0003"].map((id, i) => r(`${id}:meaning`, Good, at(1, 10, i)));
    const q = deck.queue(EXPRESSIONS, log, at(1, 11));
    assert.equal(q.next, null);
    assert.equal(+q.nextAt, +at(2, 4));
    assert.equal(deck.queue(EXPRESSIONS, log, at(2, 4, 1)).next.id, "exp-0001:recall");
  });
});

test("learning steps come first; learn-ahead only within the limit", () => {
  withSettings({ newPerDay: 1 }, () => {
    const log = [r("exp-0001:meaning", Again, at(1, 10))];
    assert.equal(deck.queue(EXPRESSIONS, log, at(1, 10, 1)).next.id, "exp-0001:meaning", "learn ahead: due in 9 min");
    withSettings({ learnAheadMin: 5 }, () => {
      const q = deck.queue(EXPRESSIONS, log, at(1, 10, 1));
      assert.equal(q.next, null);
      assert.equal(+q.nextAt, +at(1, 10, 10));
    });
  });
  const log = [r("exp-0001:meaning", Again, at(1, 10))];
  assert.equal(deck.queue(EXPRESSIONS, log, at(1, 10, 1)).next.id, "exp-0002:meaning", "new cards before learn-ahead");
  assert.equal(deck.queue(EXPRESSIONS, log, at(1, 10, 10)).next.id, "exp-0001:meaning", "a due step comes before new cards");
});

test("due reviews: lowest predicted recall first", () => {
  const log = [r("exp-0001:meaning", Good, at(1, 10)), r("exp-0002:meaning", Hard, at(1, 10, 1)), r("exp-0002:meaning", Good, at(1, 10, 20))];
  const now = at(9, 10);
  const q = deck.queue(EXPRESSIONS.slice(0, 2), log, now);
  const states = deck.replay(log);
  const [a, b] = ["exp-0001:meaning", "exp-0002:meaning"].map((id) => deck.recall(states.get(id).card, now));
  assert.equal(q.next.id, a < b ? "exp-0001:meaning" : "exp-0002:meaning");
});

test("replay: same log twice and shuffled give identical states", () => {
  const log = [];
  let t = at(1, 10);
  for (const g of [Good, Again, Good, Hard, Good, Good]) { log.push(r("exp-0003:recall", g, t)); t = new Date(+t + 3 * DAY); }
  const key = (m) => JSON.stringify([...m].map(([id, s]) => [id, s.card.stability, s.card.difficulty, +s.card.dueAt, s.card.lapses]));
  const once = key(deck.replay(log));
  assert.equal(key(deck.replay(log)), once);
  assert.equal(key(deck.replay([...log].reverse())), once);
});

test("button previews equal what a rating schedules; interval labels", () => {
  const item = { id: "exp-0001:meaning", state: null };
  const now = at(1, 10);
  const p = deck.preview(item, now);
  assert.deepEqual(p.map((x) => deck.intervalLabel(+x.dueAt - +now)), ["10 דק׳", "15 דק׳", "2 ימים", "8 ימים"]);
  const states = deck.replay([r("exp-0001:meaning", Good, now)]);
  assert.equal(+states.get("exp-0001:meaning").card.dueAt, +p[2].dueAt);
  assert.equal(deck.intervalLabel(DAY), "יום");
  assert.equal(deck.intervalLabel(90 * DAY), "3 חוד׳");
  assert.equal(deck.intervalLabel(500 * DAY), "1.4 שנים");
});

// ---- import ----
test("import: only app exports, only valid records", () => {
  assert.throws(() => deck.parseExport({ hello: 1 }));
  assert.throws(() => deck.parseExport({ format: deck.EXPORT_FORMAT, formatVersion: 99 }));
  const good = r("exp-0001:meaning", Good, at(1, 10));
  const out = deck.parseExport({ format: deck.EXPORT_FORMAT, formatVersion: 1,
    reviews: [good, { ...good, id: "x", rating: 7 }, { ...good, id: "y", card: "<img>" }, { ...good, id: "z", ratedAt: "nope" }],
    reports: [{ id: "p1", card: "exp-0001:meaning", kinds: ["audio"], createdAt: at(1, 10).toISOString() }, { id: "p2" }] });
  assert.deepEqual(out.reviews.map((x) => x.id), [good.id]);
  assert.deepEqual(out.reports.map((x) => x.id), ["p1"]);
});
