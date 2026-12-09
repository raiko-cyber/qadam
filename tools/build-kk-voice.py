# Озвучивает казахские фразы Қадам голосом ISSAI (Piper, женский голос 5) -> media/kk/<hash>.mp3 + media/kk/index.json
# usage: <venv python> tools/build-kk-voice.py <voice-tools dir>
import sys, json, wave, os, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
from piper import PiperVoice, SynthesisConfig
VT = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
texts = json.load(open(os.path.join(ROOT, 'tools', 'kk-texts.json'), encoding='utf-8'))
def fnv(s):
    h = 0x811c9dc5
    for c in s:
        h ^= ord(c); h = (h * 0x01000193) & 0xffffffff
    return format(h, '08x')
out = os.path.join(ROOT, 'media', 'kk'); os.makedirs(out, exist_ok=True)
voice = PiperVoice.load(os.path.join(VT, 'kk_KZ-issai-high.onnx'))
tmp = tempfile.mkdtemp(); pool = ThreadPoolExecutor(4); futs = []; manifest = {}
def enc(w, mp3):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, '-ac', '1', '-b:a', '48k', mp3], check=True); os.remove(w)
for t in texts:
    h = fnv('kk|' + t); manifest[t] = h
    mp3 = os.path.join(out, h + '.mp3')
    if os.path.exists(mp3): continue
    w = os.path.join(tmp, h + '.wav')
    with wave.open(w, 'wb') as wf:
        voice.synthesize_wav(t, wf, syn_config=SynthesisConfig(speaker_id=5, length_scale=(1.45 if 'әрпі' in t else 1.1)))
    futs.append(pool.submit(enc, w, mp3))
for f in futs: f.result()
json.dump(manifest, open(os.path.join(out, 'index.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('done', len(manifest))
