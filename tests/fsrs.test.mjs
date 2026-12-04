// vendor/fsrs.js against the reference values in research/engineering-learning/01_anki_fsrs.md §2.9
// (computed there with py-fsrs 6.3.2: FSRS-6 defaults, retention 0.9, steps 1m 10m, relearning 10m, fuzz off).
// If one of these fails, stop and report: never edit the expected numbers to fit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DefaultScheduler, Rating, State } from "../vendor/fsrs.js";

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const T0 = new Date("2026-01-01T08:00:00Z");
const research = (desiredRetention = 0.9) =>
  DefaultScheduler({ version: "FSRS-6", desiredRetention, learningSteps: ["1m", "10m"], relearningSteps: ["10m"], enableFuzz: false });
const f = await research();

const at = (ms) => new Date(+T0 + ms);
const days = (card) => Math.round((+card.dueAt - +card.lastReviewAt) / DAY);
const rate = (s, card, grade, now) => s.review({ card, grade, now }).card;

/** Rate `learning` grades in turn, each when the card is due, then `after` on every due review. Returns the card and the review intervals (days). */
function walk(s, learning, after, reviews) {
  let card = s.newCard({ cardId: "c", now: T0 });
  for (const g of learning) card = rate(s, card, g, card.dueAt);
  assert.equal(card.state, State.Review, "graduated after the learning grades");
  const intervals = [days(card)];
  for (let i = 0; i < reviews; i++) {
    card = rate(s, card, after, card.dueAt);
    intervals.push(days(card));
  }
  return { card, intervals };
}
const close = (actual, expected, tol, what) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${what}: ${actual} is not within ${tol} of ${expected}`);

test("defaults are the FSRS-6 parameters from research 01 §2.3", () => {
  assert.deepEqual(f.config.weights, [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542]);
  assert.equal(f.config.maximumInterval, 36500);
});

test("A: always Good → 2 → 11 → 46 → 163 → 498 → 1348", () => {
  const first = rate(f, f.newCard({ cardId: "a", now: T0 }), Rating.Good, T0);
  close(first.stability, 2.31, 0.01, "S after first Good");
  close(first.difficulty, 2.12, 0.01, "D after first Good");
  assert.equal(+first.dueAt - +T0, 10 * MIN, "first Good goes to the 10-minute step");
  const { intervals } = walk(f, [Rating.Good, Rating.Good], Rating.Good, 5);
  assert.deepEqual(intervals, [2, 11, 46, 163, 498, 1348]);
});

test("B: Again on time after the 163-day interval → S 4.72, D 7.39, then 5 → 12 → 28 → 59", () => {
  let { card } = walk(f, [Rating.Good, Rating.Good], Rating.Good, 3);
  assert.equal(days(card), 163);
  close(card.difficulty, 2.09, 0.01, "D before the lapse");
  card = rate(f, card, Rating.Again, card.dueAt);
  assert.equal(card.state, State.Relearning);
  close(card.stability, 4.72, 0.01, "S after the lapse");
  close(card.difficulty, 7.39, 0.01, "D after the lapse");
  assert.equal(card.lapses, 1);
  const intervals = [];
  for (let i = 0; i < 4; i++) {
    card = rate(f, card, Rating.Good, card.dueAt);
    intervals.push(days(card));
  }
  assert.deepEqual(intervals, [5, 12, 28, 59]);
});

test("C: first rating Again (S 0.21, D 6.41) → 1 → 2 → 7 → 19 → 48", () => {
  const first = rate(f, f.newCard({ cardId: "c", now: T0 }), Rating.Again, T0);
  close(first.stability, 0.21, 0.005, "S after Again");
  close(first.difficulty, 6.41, 0.01, "D after Again");
  const { intervals } = walk(f, [Rating.Again, Rating.Good, Rating.Good], Rating.Good, 4);
  assert.deepEqual(intervals, [1, 2, 7, 19, 48]);
});

test("D: Hard on every review after graduation → 8 → 19 → 36 → 57 → 81, D 4.75 → 8.94", () => {
  let card = walk(f, [Rating.Good, Rating.Good], Rating.Good, 0).card;
  const intervals = [];
  const ds = [];
  for (let i = 0; i < 5; i++) {
    card = rate(f, card, Rating.Hard, card.dueAt);
    intervals.push(days(card));
    ds.push(card.difficulty);
  }
  assert.deepEqual(intervals, [8, 19, 36, 57, 81]);
  close(ds[0], 4.75, 0.01, "D after the first Hard");
  close(ds[4], 8.94, 0.01, "D after the fifth Hard");
});

test("E: first rating Easy (S 8.30, D 1.0) then Good → 8 → 39 → 153 → 510", () => {
  const { card, intervals } = walk(f, [Rating.Easy], Rating.Good, 3);
  assert.deepEqual(intervals, [8, 39, 153, 510]);
  const first = rate(f, f.newCard({ cardId: "e", now: T0 }), Rating.Easy, T0);
  close(first.stability, 8.30, 0.01, "S after Easy");
  assert.equal(first.difficulty, 1);
  assert.ok(card.difficulty >= 1);
});

test("F: retention 0.80 → 8 → 76 → 525 → 2781; retention 0.95 → 1 → 3 → 8 → 19 → 43 → 89", async () => {
  const low = await research(0.8);
  const high = await research(0.95);
  assert.deepEqual(walk(low, [Rating.Good, Rating.Good], Rating.Good, 3).intervals, [8, 76, 525, 2781]);
  assert.deepEqual(walk(high, [Rating.Good, Rating.Good], Rating.Good, 5).intervals, [1, 3, 8, 19, 43, 89]);
});

test("G: the 46-day review done 30 days late (R 0.863) → S 210 instead of 163", () => {
  const { card } = walk(f, [Rating.Good, Rating.Good], Rating.Good, 2);
  assert.equal(days(card), 46);
  close(card.stability, 46.3, 0.05, "S before");
  close(f.model.forgettingCurve(card, 76), 0.863, 0.001, "R 30 days late");
  const late = rate(f, card, Rating.Good, new Date(+card.dueAt + 30 * DAY));
  close(late.stability, 210, 1, "S after the late Good");
  const onTime = rate(f, card, Rating.Good, card.dueAt);
  close(onTime.stability, 163, 1, "S after an on-time Good");
});

test("transitions: new → learning → review → relearning → review; Again in learning resets the step; Easy graduates", () => {
  let card = f.newCard({ cardId: "t", now: T0 });
  assert.equal(card.state, State.New);
  card = rate(f, card, Rating.Good, T0);
  assert.equal(card.state, State.Learning);
  assert.equal(card.learningStep, 1);
  const reset = rate(f, card, Rating.Again, card.dueAt);
  assert.equal(reset.state, State.Learning);
  assert.equal(reset.learningStep, 0);
  assert.equal(+reset.dueAt - +card.dueAt, MIN, "back to the 1-minute step");
  card = rate(f, card, Rating.Good, card.dueAt);
  assert.equal(card.state, State.Review);
  card = rate(f, card, Rating.Again, card.dueAt);
  assert.equal(card.state, State.Relearning);
  card = rate(f, card, Rating.Good, card.dueAt);
  assert.equal(card.state, State.Review);
  assert.equal(rate(f, f.newCard({ cardId: "e", now: T0 }), Rating.Easy, T0).state, State.Review);
});

test("a same-day Good adds no stability once S ≥ ~2.12 days", () => {
  const step = rate(f, f.newCard({ cardId: "s", now: T0 }), Rating.Good, T0);
  const graduated = rate(f, step, Rating.Good, step.dueAt);
  assert.equal(graduated.stability, step.stability);
});

test("after a lapse, S never exceeds about 0.95 × the old S", () => {
  const cap = Math.exp(-f.config.weights[17] * f.config.weights[18]);
  for (const reviews of [0, 1, 2, 3, 4]) {
    for (const late of [0, 5, 40]) {
      const { card } = walk(f, [Rating.Good, Rating.Good], Rating.Good, reviews);
      const lapsed = rate(f, card, Rating.Again, new Date(+card.dueAt + late * DAY));
      assert.ok(lapsed.stability <= card.stability * cap + 1e-9, `S ${lapsed.stability} after ${card.stability}`);
    }
  }
});

test("D stays in [1, 10] and review intervals stay between 1 day and the maximum", () => {
  let hard = walk(f, [Rating.Good, Rating.Good], Rating.Good, 0).card;
  for (let i = 0; i < 12; i++) {
    hard = rate(f, hard, Rating.Again, hard.dueAt);
    hard = rate(f, hard, Rating.Good, hard.dueAt);
    assert.ok(hard.difficulty <= 10 && hard.difficulty >= 1);
    assert.ok(days(hard) >= 1);
  }
  let easy = walk(f, [Rating.Easy], Rating.Easy, 0).card;
  for (let i = 0; i < 12; i++) {
    easy = rate(f, easy, Rating.Easy, easy.dueAt);
    assert.ok(easy.difficulty >= 1);
    assert.ok(days(easy) <= 36500);
  }
});

test("on review cards Hard < Good < Easy", () => {
  for (const reviews of [0, 1, 3]) {
    const { card } = walk(f, [Rating.Good, Rating.Good], Rating.Good, reviews);
    const by = Object.fromEntries([...f.preview({ card, now: card.dueAt })].map((i) => [i.grade, days(i.card)]));
    assert.ok(by[Rating.Hard] < by[Rating.Good] && by[Rating.Good] < by[Rating.Easy], JSON.stringify(by));
  }
});

test("the app's settings (one 10-minute step): button previews equal what review() schedules", async () => {
  const app = await DefaultScheduler({ version: "FSRS-6", desiredRetention: 0.9, learningSteps: ["10m"], relearningSteps: ["10m"], enableFuzz: false });
  let card = app.newCard({ cardId: "p", now: T0 });
  const grades = [Rating.Good, Rating.Good, Rating.Hard, Rating.Again, Rating.Good, Rating.Easy];
  for (const g of grades) {
    const now = card.dueAt;
    for (const item of app.preview({ card, now })) {
      assert.deepEqual(item.card, app.review({ card, grade: item.grade, now }).card);
    }
    card = app.review({ card, grade: g, now }).card;
  }
  // With one step, that step is the last one: Good graduates at once, Again repeats the step,
  // Hard waits 1.5 × the step (research 01 §2.1, "With only one step, Hard gives 1.5× that step").
  const fresh = () => app.newCard({ cardId: "q", now: T0 });
  const good = app.review({ card: fresh(), grade: Rating.Good, now: T0 }).card;
  assert.equal(good.state, State.Review);
  assert.equal(days(good), 2);
  assert.equal(+app.review({ card: fresh(), grade: Rating.Again, now: T0 }).card.dueAt - +T0, 10 * MIN);
  assert.equal(+app.review({ card: fresh(), grade: Rating.Hard, now: T0 }).card.dueAt - +T0, 15 * MIN);
});
