"""Make the audio clips for content.js with Kokoro-82M, offline on this PC, and list them in sw.js.

Every clip uses one voice, Fenrir (am_fenrir), approved on the iPhone on 2026-12-04. Never change it per clip:
new expressions must sound like the old ones. Clip names carry the expression's rev, so text changes
(rev + 1) get new files; existing files are never regenerated.

Setup (once, outside this repo):
  %LOCALAPPDATA%\\kokoro-tts\\venv     python -m venv venv; venv\\Scripts\\pip install kokoro-onnx==0.6.1 soundfile
  %LOCALAPPDATA%\\kokoro-tts\\models   kokoro-v1.0.onnx, voices-v1.0.bin (github.com/thewh1teagle/kokoro-onnx, release model-files-v1.0)
Run (from the repo root, ffmpeg on PATH):
  %LOCALAPPDATA%\\kokoro-tts\\venv\\Scripts\\python tools\\make-audio.py           make missing clips, update sw.js
  ... tools\\make-audio.py --prune   also delete clips no expression uses any more (old revs)
"""
import json, os, re, subprocess, sys, tempfile
from pathlib import Path

VOICE, SPEED, LANG = "am_fenrir", 1.0, "en-us"
ROOT = Path(__file__).resolve().parent.parent
MODELS = Path(os.environ["LOCALAPPDATA"]) / "kokoro-tts" / "models"

# The clip list comes from deck.js (clipsOf), the same code the app uses to find the files.
JS = ("const {pathToFileURL}=await import('node:url');"
      "const {EXPRESSIONS}=await import(pathToFileURL('content.js'));"
      "const {clipsOf}=await import(pathToFileURL('deck.js'));"
      "console.log(JSON.stringify(EXPRESSIONS.filter(e=>!e.retired).flatMap(clipsOf)));")
clips = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", JS], cwd=ROOT, text=True, encoding="utf-8"))

missing = [c for c in clips if not (ROOT / c["path"]).exists()]
if missing:
    from kokoro_onnx import Kokoro
    import soundfile as sf
    tts = Kokoro(str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin"))
    for c in missing:
        audio, rate = tts.create(c["text"], voice=VOICE, speed=SPEED, lang=LANG)
        out = ROOT / c["path"]
        out.parent.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / "clip.wav"
            sf.write(wav, audio, rate)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-c:a", "aac", "-b:a", "64k",
                            "-metadata", f"comment=Kokoro-82M {VOICE}", str(out)], check=True)
        print(f"made {c['path']}  ({len(audio) / rate:.1f}s)  {c['text']}")

wanted = {c["path"] for c in clips}
orphans = sorted(p for p in (ROOT / "audio").glob("*.m4a") if f"audio/{p.name}" not in wanted)
for p in orphans:
    if "--prune" in sys.argv:
        p.unlink()
        print(f"deleted {p.name}")
    else:
        print(f"unused (run with --prune to delete): {p.name}")

sw = ROOT / "sw.js"
listing = "const AUDIO = [\n" + "".join(f'  "{c["path"]}",\n' for c in clips) + "];"
text = sw.read_text(encoding="utf-8")
new = re.sub(r"const AUDIO = \[.*?\];", lambda _: listing, text, count=1, flags=re.S)
if new != text:
    sw.write_text(new, encoding="utf-8", newline="\n")
    print("sw.js audio list updated: raise VERSION in sw.js and app.js before publishing")
print(f"{len(clips)} clips, {len(missing)} new, voice {VOICE}")
