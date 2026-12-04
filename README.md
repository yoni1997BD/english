# English iPhone Study

A small personal app for practising English expressions on an iPhone. It is a static PWA (plain HTML, CSS and JavaScript, no build step, no backend). Learning progress lives only on the phone, in IndexedDB, and can be exported as JSON.

Link: https://yoni1997bd.github.io/english/ (keep the account and repo names: the phone's data belongs to this origin).

## How it works

- 58 expressions in 6 categories (source: `english_conversation_cards.md`), × 3 cards: **הבנת ביטוי** (English + audio → meaning), **שליפה פעילה** (Hebrew → type the English), **תרגול מצבים** (a situation → type a reply).
- FSRS-6 (ts-fsrs, retention 0.9, one 10-minute step, fuzz off). Card states are never stored: they are rebuilt by replaying the review log.
- Queue: due steps → due reviews (lowest predicted recall first) → up to 10 new cards a day (meaning → recall → situation, one mode unlocked per day) → a step due within 20 minutes. After one card of an expression is rated, its siblings wait until tomorrow. Days start at 04:00.
- Typed answers are checked by string comparison only (capitals, end punctuation, spaces and curly apostrophes ignored; `accept` lists variants). Situations only check that the reply contains the expression.
- After the answer: the expression 🔊, its meaning, when it's used, and one example 🔊 with its translation. Recall cards whose meanings are close show a short Hebrew hint (`hint`).
- Audio: 3 pre-generated clips per expression (174), one voice for everything (Kokoro-82M **Fenrir**, `am_fenrir`), cached for offline use.

## Files

| Path | What it is |
|---|---|
| `content.js` | The only content source. Ids are permanent; a text change bumps `rev`; a removed expression stays as `retired: true`. |
| `index.html`, `styles.css`, `app.js` | The page, its styles, the screens and session flow. `VERSION` lives in `app.js` and `sw.js`. |
| `deck.js` | Pure logic: cards, clips, replay, queue, answer check, import parsing. |
| `db.js` | IndexedDB `english-iphone-study` (`reviews`, `reports`, `meta`); the only persistence boundary. Never deletes. |
| `sw.js` | Offline cache of every app and audio file. |
| `audio/` | `exp-0001.r2.expr.m4a` = expression, `ex1` = the example, `resp` = situation reply. Made by `tools/make-audio.py`. |
| `vendor/fsrs.js` | ts-fsrs 6.0.0 + srs-kit 1.0.0 packed into one ES module (generated, licences inside). |
| `tests/` | `fsrs.test.mjs` (reference values), `deck.test.mjs` (rules, content, audio, versions), `browser_check.py` (Edge). |
| `tools/check-publish.mjs` | Privacy check, run before every push. |
| `tools/make-audio.py` | Makes missing clips with Kokoro (offline, this PC) and updates the list in `sw.js`. |
| `tools/fsrs-entry.mjs` | Entry file used to regenerate `vendor/fsrs.js`. |

## Run and test

```sh
python -m http.server 8931       # then open http://127.0.0.1:8931/
node --test                      # unit tests, no dependencies
python tests/browser_check.py    # Playwright + Edge: modes, audio, reload, offline, report, export/import, update
```

## Adding or changing an expression

1. Edit `content.js` (next new id after the highest one, or `rev + 1` for a text change; never reuse a retired id such as `exp-0009`). Update the approved list in `tests/deck.test.mjs`.
2. `%LOCALAPPDATA%\kokoro-tts\venv\Scripts\python tools\make-audio.py` makes only the missing clips, always with Fenrir, and rewrites the audio list in `sw.js`. Add `--prune` to delete clips of old revs. (Setup of the Kokoro folder is in the script's header.)
3. Raise `VERSION` in `sw.js` and `app.js`, run the tests, then publish.

## Publish (GitHub Pages)

Only what git tracks is published. `.gitignore` is an allowlist: everything is ignored unless listed, and `*.json` (exports) is always ignored.

```sh
git add -A
node tools/check-publish.mjs     # must print "OK to publish"; exit code 1 means stop
git commit -m "..." && git push
```

The check stops a push if a file is outside the allowlist, a JSON or `exports/` file is tracked, a file contains an email address, token, key or exported learning data, or a commit author is not a GitHub noreply address. On the phone, the update arrives the next time the app opens online; Menu → בדיקת עדכונים applies it at once.

## Analysis

Menu → ייצוא נתונים shares `english-study-YYYY-MM-DD.json` (every review, ⚑ report, card state, settings and the content as the app had it). Put it in `exports/` (never published) and ask for an analysis. Import adds records by id, so importing the same file twice changes nothing.

## בדיקה באייפון (כ-15 דקות)

1. פותחים את הקישור מוואטסאפ. אם נפתח בתוך וואטסאפ, "פתיחה ב-Safari". שיתוף ← הוספה למסך הבית, ומעכשיו פותחים רק מהאייקון.
2. 🔊 בשלושת המצבים: עם מתג השקט פתוח וסגור, ועם אוזניות.
3. מצב טיסה: פותחים את האפליקציה, מתרגלים ומשמיעים.
4. מקלדת: אנגלית, בלי תיקון אוטומטי, השדה נשאר גלוי מעל המקלדת, והחריץ והפס התחתון לא מסתירים כלום.
5. סוגרים את האפליקציה באמצע כרטיס ופותחים שוב.
6. מסמנים כרטיס אחד ב-⚑ עם הערה, מייצאים ל-Files ולוואטסאפ, ומייבאים בחזרה.
7. בדיקת עדכון: אני מפרסם 1.0.1, ואתם בתפריט ← בדיקת עדכונים ← הפעלה מחדש. בודקים שהגרסה השתנתה ושמספר החזרות והדיווחים נשאר.

## Regenerate `vendor/fsrs.js`

From the platform's `web/` folder (it has ts-fsrs and rolldown installed):

```sh
./node_modules/.bin/rolldown "../ENGLISH IPHONE STUDY APP/tools/fsrs-entry.mjs" --file fsrs.body.js --format esm --minify --no-codeSplitting
```

Then put the existing licence header from the top of `vendor/fsrs.js` above the new body, and run `node --test`. If a reference value fails, stop: never edit the expected numbers to fit.
