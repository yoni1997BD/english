// Privacy check before every push to the public repo: `node tools/check-publish.mjs` (exit code 1 = do not push).
// It checks what git will publish (the index), not the working folder. Generic patterns only: no personal details here.
import { execFileSync } from "node:child_process";

const git = (...args) => execFileSync("git", args, { encoding: "buffer", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] });
const lines = (buf) => buf.toString("utf8").split("\n").filter(Boolean);

const ALLOWED = [
  /^(\.gitignore|README\.md|index\.html|styles\.css|app\.js|deck\.js|db\.js|content\.js|sw\.js|manifest\.webmanifest)$/,
  /^(icons|vendor|tools|tests|audio)\/[^/].*$/,
];
const TEXT = /\.(html|css|js|mjs|md|py|webmanifest|txt|svg)$|^\.gitignore$/;
const SECRETS = [
  ["email address", /[A-Z0-9._%+-]+@[A-Z0-9-]+(\.[A-Z0-9-]+)*\.[A-Z]{2,}/i],
  ["GitHub token", /\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/],
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["cloud access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["hard-coded secret", /\b(api[_-]?key|secret|password|passwd|token)\b\s*[:=]\s*["'][^"'\s]{8,}["']/i],
  ["exported learning data", /"format"\s*:\s*"english-iphone-study\/export"|"typed"\s*:\s*"/],
];
const MAX_BYTES = 5 << 20;

const problems = [];
const files = lines(git("ls-files", "--cached"));
if (!files.length) problems.push("nothing is staged or tracked");

for (const path of files) {
  if (!ALLOWED.some((re) => re.test(path))) problems.push(`${path}: not on the allowlist`);
  if (/\.json$/i.test(path) || /(^|\/)exports\//.test(path)) problems.push(`${path}: looks like exported data`);
  const blob = git("show", `:${path}`);
  if (blob.length > MAX_BYTES) problems.push(`${path}: larger than 5 MB`);
  if (!TEXT.test(path)) continue;
  const text = blob.toString("utf8");
  for (const [what, re] of SECRETS) {
    const m = text.match(re);
    if (m) problems.push(`${path}: contains a ${what} (${m[0].slice(0, 12)}…)`);
  }
}

const noreply = /@users\.noreply\.github\.com$|^noreply@github\.com$/;
const configured = (() => { try { return git("config", "user.email").toString().trim(); } catch { return ""; } })();
if (!noreply.test(configured)) problems.push(`git user.email for this repo is not a GitHub noreply address`);
let authors = [];
try { authors = [...new Set(lines(git("log", "--format=%ae%n%ce")))]; } catch { /* no commits yet */ }
for (const a of authors) if (!noreply.test(a)) problems.push(`a commit author or committer is not a noreply address`);

if (problems.length) {
  console.error(`✖ Do not publish. ${problems.length} problem(s):\n  - ${[...new Set(problems)].join("\n  - ")}`);
  process.exit(1);
}
console.log(`✔ OK to publish: ${files.length} files, all on the allowlist; no personal data, secrets or exports found; authors use noreply.`);
