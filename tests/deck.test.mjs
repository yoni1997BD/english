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
  ["I see where you're coming from", "אני מבין את נקודת המבט שלך / אני מבין למה אתה חושב כך."],
  ["You have a point", "יש משהו במה שאתה אומר / יש צדק בדבריך."],
  ["That's a fair point", "זו נקודה מוצדקת / זה טיעון הגיוני / יש משהו במה שאתה אומר."],
  ["I couldn't agree more", "אני מסכים איתך לחלוטין / אני לא יכול להסכים יותר מזה."],
  ["I wouldn't go that far", "לא הייתי מרחיק לכת עד כדי כך / לא הייתי מגזים עד כדי כך."],
  ["That's one way to look at it", "זו דרך אחת להסתכל על זה / זו נקודת מבט אפשרית."],
  ["As far as I'm concerned", "מבחינתי / בכל הנוגע אליי / לדעתי."],
  ["Now that you mention it", "עכשיו כשאתה מזכיר את זה / כשאתה אומר את זה, אני נזכר."],
  ["I wouldn't necessarily say that", "לא בהכרח הייתי אומר את זה / אני לא בטוח שהייתי מנסח זאת כך."],
  ["That makes sense", "זה הגיוני / עכשיו אני מבין."],
  ["Fair enough", "מקובל / מובן / זו עמדה סבירה."],
  ["I figured as much", "תיארתי לעצמי / זה מה שחשבתי שיקרה."],
  ["I thought so", "ככה חשבתי / בדיוק כפי שחשבתי."],
  ["Tell me about it", "לגמרי / אני מכיר את זה טוב מדי / אין לך מושג עד כמה אני מזדהה."],
  ["Go figure", "לך תבין / מוזר, נכון?"],
  ["You don't say!", "באמת?! / מה אתה אומר! / נו, באמת! (בטון ציני)."],
  ["I wouldn't be surprised", "זה לא יפתיע אותי / לא הייתי מתפלא."],
  ["So much for that", "אז הלכה התוכנית הזאת / טוב, כנראה שזה כבר לא יקרה."],
  ["I didn't see that coming", "לא צפיתי שזה יקרה / זה תפס אותי בהפתעה."],
  ["What I'm getting at is...", "מה שאני מנסה לומר זה... / הנקודה שאני מנסה להגיע אליה היא..."],
  ["The way I see it...", "כפי שאני רואה את הדברים... / מנקודת המבט שלי..."],
  ["Don't get me wrong", "שלא תבין אותי לא נכון / שלא תהיה אי־הבנה."],
  ["Let me put it this way", "תן לי לנסח את זה ככה / אנסה להסביר את זה בצורה אחרת."],
  ["That's beside the point", "זה לא העניין / זה לא רלוונטי לנקודה המרכזית."],
  ["That's not what I meant", "לא לזה התכוונתי / זו לא הייתה הכוונה שלי."],
  ["What it comes down to is...", "בסופו של דבר, העניין הוא... / מה שקובע בסוף הוא..."],
  ["If anything...", "אם כבר, אז דווקא... / אם יש שינוי, הוא דווקא בכיוון ההפוך."],
  ["For what it's worth...", "אם זה עוזר... / אם יש לזה ערך כלשהו... / רק אשתף את דעתי."],
  ["Just so we're clear", "רק כדי שיהיה ברור / רק כדי לוודא שאנחנו מבינים אותו הדבר."],
  ["As far as I know", "עד כמה שאני יודע / לפי מה שידוע לי."],
  ["I wouldn't count on it", "לא הייתי בונה על זה / לא הייתי מסתמך על כך."],
  ["I wouldn't rule it out", "לא הייתי פוסל את האפשרות / זה עדיין יכול לקרות."],
  ["It's hard to tell", "קשה לדעת / קשה לקבוע."],
  ["Your guess is as good as mine", "אין לי יותר מושג ממך / אני יכול רק לנחש בדיוק כמוך."],
  ["I have mixed feelings about it", "יש לי רגשות מעורבים לגבי זה / אני רואה בזה גם יתרונות וגם חסרונות."],
  ["I wouldn't put it past him", "לא אתפלא אם הוא יעשה דבר כזה / זה בהחלט מתאים לו."],
  ["It remains to be seen", "נותר לראות מה יקרה / עוד מוקדם לדעת."],
  ["I wouldn't read too much into it", "לא הייתי מייחס לזה יותר מדי משמעות / לא הייתי מסיק מזה יותר מדי."],
  ["For all I know", "יכול להיות ש... / אין לי דרך לדעת, וייתכן אפילו ש..."],
  ["I take it that...", "אני מניח ש... / אם הבנתי נכון, אז..."],
  ["It just so happens that...", "במקרה יצא ש... / מסתבר שבדיוק..."],
  ["Come to think of it", "עכשיו כשאני חושב על זה / בעצם, כשאני חושב על זה שוב."],
  ["That's easier said than done", "קל יותר לומר מאשר לעשות / זה יותר קל בדיבורים מאשר במעשים."],
  ["It is what it is", "זה המצב / אין מה לעשות, צריך לקבל את זה."],
  ["I'm all for it", "אני לגמרי בעד / אני תומך בזה לחלוטין."],
  ["Whatever works for you", "מה שנוח לך / מה שמתאים לך."],
  ["No hard feelings", "בלי כעסים / בלי טינה / אין בינינו משקעים."],
  ["I can live with that", "אני יכול לקבל את זה / אני יכול להסתדר עם זה."],
  ["I wouldn't know where to begin", "לא הייתי יודע מאיפה להתחיל / אין לי מושג איפה הייתי מתחיל."],
  ["To say the least", "בלשון המעטה / וזה עוד ניסוח עדין."],
  ["Not necessarily", "לא בהכרח / זה לא חייב להיות כך."],
  ["To some extent", "במידה מסוימת / עד גבול מסוים."],
  ["Having said that", "עם זאת / למרות מה שאמרתי עכשיו."],
  ["For the most part", "לרוב / ברוב המקרים / באופן כללי, עם כמה יוצאים מן הכלל."],
  ["It's not like...", "זה לא כאילו... / הרי זה לא ש..."],
  ["I can't help but wonder", "אני לא יכול שלא לתהות / אני לא מפסיק לשאול את עצמי."],
  ["That being said", "עם זאת / למרות זאת / אחרי כל מה שנאמר."],
  ["It's one thing to say it, and another to do it", "דבר אחד לומר משהו, ודבר אחר לעשות אותו / יש פער בין דיבורים למעשים."],
];

const ACTIVE = EXPRESSIONS.filter((e) => !e.retired);
const CATS = Object.keys((await import("../content.js")).CATEGORIES);

test("content: the 58 approved expressions and meanings (english_conversation_cards.md), complete entries", () => {
  assert.deepEqual(ACTIVE.map((e) => [e.en, e.he]), APPROVED);
  for (const e of ACTIVE) {
    assert.ok(CATS.includes(e.category), e.id);
    assert.ok(Number.isInteger(e.rev) && e.rev >= 1, e.id);
    assert.ok(e.use && e.example.en && e.example.he && e.situation.he && e.situation.response.en && e.situation.response.he, e.id);
    assert.equal(e.examples, undefined, `${e.id}: one example only`);
    // The source's example for "Not necessarily" says "doesn't necessarily", which is fine as an example.
    if (e.en !== "Not necessarily") assert.equal(deck.check("situation", e.example.en, e), "contains", `${e.id}: the example uses the expression`);
    assert.equal(deck.check("situation", e.situation.response.en, e), "contains", `${e.id}: the reply uses the expression`);
    const prompt = ` ${e.he} ${e.hint ?? ""} `.toLowerCase();
    assert.ok(!prompt.includes(e.en.replace(/\.\.\.$/, "").toLowerCase()), `${e.id}: the recall prompt doesn't show the answer`);
    assert.ok(!/[a-z]{3,}/i.test(e.hint ?? ""), `${e.id}: the hint has no English`);
  }
  assert.equal(deck.cardsOf(EXPRESSIONS).length, 58 * 3);
  for (const [name, list] of Object.entries(Object.groupBy(ACTIVE, (e) => e.category))) assert.ok(list.length >= 9, name);
});

test("ids: kept for the 9 expressions that stayed (rev 2), retired I beg to differ, new ids never reuse it", () => {
  assert.equal(new Set(EXPRESSIONS.map((e) => e.id)).size, EXPRESSIONS.length);
  const kept = { "exp-0001": "I see where you're coming from", "exp-0002": "You have a point", "exp-0003": "That's a fair point",
    "exp-0004": "I couldn't agree more", "exp-0005": "I wouldn't go that far", "exp-0006": "That's one way to look at it",
    "exp-0007": "As far as I'm concerned", "exp-0008": "Now that you mention it", "exp-0010": "I wouldn't necessarily say that" };
  for (const [id, en] of Object.entries(kept)) {
    const e = EXPRESSIONS.find((x) => x.id === id);
    assert.equal(e.en, en);
    assert.equal(e.rev, 2, id);
  }
  const old = EXPRESSIONS.find((x) => x.id === "exp-0009");
  assert.equal(old.en, "I beg to differ");
  assert.equal(old.retired, true);
  assert.ok(!deck.cardsOf(EXPRESSIONS).some((c) => c.expr.id === "exp-0009"));
  const fresh = ACTIVE.filter((e) => !kept[e.id]).map((e) => +e.id.slice(4));
  assert.deepEqual(fresh, Array.from({ length: 49 }, (_, i) => 11 + i));
});

test("audio: 3 clips per expression, one file each, and sw.js caches exactly those plus every app file", () => {
  const clips = ACTIVE.flatMap(deck.clipsOf);
  assert.equal(clips.length, 58 * 3);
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
  const long = EXPRESSIONS.find((x) => x.en.startsWith("It's one thing"));
  assert.equal(deck.check("recall", "it's one thing to say it and another to do it", long), "exact", "inner punctuation ignored");
  const open = EXPRESSIONS.find((x) => x.en === "What I'm getting at is...");
  assert.equal(deck.check("recall", "What I'm getting at is", open), "exact", "the trailing ... isn't typed");
  assert.equal(deck.check("recall", "can't help but wonder", EXPRESSIONS.find((x) => x.en === "I can't help but wonder")), "none");
  assert.equal(deck.check("recall", "I cannot help but wonder", EXPRESSIONS.find((x) => x.en === "I can't help but wonder")), "exact");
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
