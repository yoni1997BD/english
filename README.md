# English iPhone Study

A small personal app for practising English expressions on an iPhone. It is a static PWA (plain HTML, CSS and JavaScript, no build step, no backend). Learning progress lives only on the phone, in IndexedDB, and can be exported as JSON.

Status: **Stage 1, voice test.** The app screens are not built yet. `tools/voice-probe.html` lists the phone's English voices and plays every expression and example in `content.js`.

## Files

| Path | What it is |
|---|---|
| `content.js` | The only content source: 10 expressions, each with examples, a situation and a suggested reply. Ids are permanent; a text change bumps `rev`; a removed expression stays as `retired: true`. |
| `vendor/fsrs.js` | FSRS-6 scheduler: ts-fsrs 6.0.0 + srs-kit 1.0.0 packed into one ES module (generated, licences inside). |
| `tests/fsrs.test.mjs` | Checks `vendor/fsrs.js` against the worked FSRS-6 intervals from py-fsrs 6.3.2, plus transitions and edge cases. |
| `tools/voice-probe.html` | iPhone voice and content check. |
| `tools/check-publish.mjs` | Privacy check, run before every push. |
| `tools/fsrs-entry.mjs` | Entry file used to regenerate `vendor/fsrs.js`. |

## Run locally

```sh
python -m http.server 8931      # then open http://127.0.0.1:8931/tools/voice-probe.html
node --test                      # unit tests, no dependencies
```

## Publish (GitHub Pages)

Only what git tracks is published. `.gitignore` is an allowlist: everything is ignored unless listed, and `*.json` (exports) is always ignored.

```sh
git add -A
node tools/check-publish.mjs     # must print "OK to publish"; exit code 1 means stop
git commit -m "..." && git push
```

The check stops a push if a file is outside the allowlist, a JSON or `exports/` file is tracked, a file contains an email address, token, key or exported learning data, or a commit author is not a GitHub noreply address.

## Regenerate `vendor/fsrs.js`

From the platform's `web/` folder (it has ts-fsrs and rolldown installed):

```sh
./node_modules/.bin/rolldown "../ENGLISH IPHONE STUDY APP/tools/fsrs-entry.mjs" --file fsrs.body.js --format esm --minify --no-codeSplitting
```

Then put the existing licence header from the top of `vendor/fsrs.js` above the new body, and run `node --test`. If a reference value fails, stop: never edit the expected numbers to fit.
