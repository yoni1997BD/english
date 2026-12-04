// Offline cache. Raise VERSION on every release (and in app.js); the phone then downloads the new files in the background.
// Only caches are replaced here: IndexedDB (your progress) is never touched.
const VERSION = "1.0.0";
const CACHE = `english-${VERSION}`;
const APP = ["./", "index.html", "styles.css", "app.js", "deck.js", "db.js", "content.js", "vendor/fsrs.js", "manifest.webmanifest",
  "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];
// AUDIO: written by tools/make-audio.py, do not edit by hand
const AUDIO = [
  "audio/exp-0001.r1.expr.m4a",
  "audio/exp-0001.r1.ex1.m4a",
  "audio/exp-0001.r1.ex2.m4a",
  "audio/exp-0001.r1.resp.m4a",
  "audio/exp-0002.r1.expr.m4a",
  "audio/exp-0002.r1.ex1.m4a",
  "audio/exp-0002.r1.ex2.m4a",
  "audio/exp-0002.r1.resp.m4a",
  "audio/exp-0003.r1.expr.m4a",
  "audio/exp-0003.r1.ex1.m4a",
  "audio/exp-0003.r1.ex2.m4a",
  "audio/exp-0003.r1.resp.m4a",
  "audio/exp-0004.r1.expr.m4a",
  "audio/exp-0004.r1.ex1.m4a",
  "audio/exp-0004.r1.ex2.m4a",
  "audio/exp-0004.r1.resp.m4a",
  "audio/exp-0005.r1.expr.m4a",
  "audio/exp-0005.r1.ex1.m4a",
  "audio/exp-0005.r1.ex2.m4a",
  "audio/exp-0005.r1.resp.m4a",
  "audio/exp-0006.r1.expr.m4a",
  "audio/exp-0006.r1.ex1.m4a",
  "audio/exp-0006.r1.ex2.m4a",
  "audio/exp-0006.r1.resp.m4a",
  "audio/exp-0007.r1.expr.m4a",
  "audio/exp-0007.r1.ex1.m4a",
  "audio/exp-0007.r1.ex2.m4a",
  "audio/exp-0007.r1.resp.m4a",
  "audio/exp-0008.r1.expr.m4a",
  "audio/exp-0008.r1.ex1.m4a",
  "audio/exp-0008.r1.ex2.m4a",
  "audio/exp-0008.r1.resp.m4a",
  "audio/exp-0009.r1.expr.m4a",
  "audio/exp-0009.r1.ex1.m4a",
  "audio/exp-0009.r1.ex2.m4a",
  "audio/exp-0009.r1.resp.m4a",
  "audio/exp-0010.r1.expr.m4a",
  "audio/exp-0010.r1.ex1.m4a",
  "audio/exp-0010.r1.ex2.m4a",
  "audio/exp-0010.r1.resp.m4a",
];
// /AUDIO

self.addEventListener("install", (e) => {
  // ?v= skips the phone's HTTP cache and GitHub's 10-minute cache, so an old file can't end up in the new version.
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all([...APP, ...AUDIO].map(async (path) => {
    const res = await fetch(`${path}?v=${VERSION}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    await c.put(path, res);
  }))));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("english-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("message", (e) => { if (e.data === "skip-waiting") self.skipWaiting(); });

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(e.request, { ignoreSearch: true })) ?? fetch(e.request)));
});
