// Камера + MediaPipe Pose прямо в браузере. Видео никуда не отправляется и не сохраняется.
import { FilesetResolver, PoseLandmarker, FaceLandmarker } from '../vendor/tasks-vision/vision_bundle.mjs';

const WASM = new URL('../vendor/tasks-vision/wasm', import.meta.url).href;
const MODEL = new URL('../vendor/pose_landmarker_lite.task', import.meta.url).href;
const FACE_MODEL = new URL('../vendor/face_landmarker.task', import.meta.url).href;
let landmarkerP = null, faceP = null, filesetP = null;
const fileset = () => (filesetP ||= FilesetResolver.forVisionTasks(WASM));

/** Модель лица (для заданий «Эмоции»): даёт коэффициенты мимики, например mouthSmileLeft. */
export function loadFace() {
  if (!faceP) {
    faceP = (async () => {
      const fs = await fileset();
      const opts = (delegate) => ({ baseOptions: { modelAssetPath: FACE_MODEL, delegate }, runningMode: 'VIDEO', numFaces: 1,
        outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.4, minFacePresenceConfidence: 0.4, minTrackingConfidence: 0.4 });
      try { return await FaceLandmarker.createFromOptions(fs, opts('GPU')); }
      catch { return await FaceLandmarker.createFromOptions(fs, opts('CPU')); }
    })();
    faceP.catch(() => { faceP = null; });
  }
  return faceP;
}

export function loadPose() {
  if (!landmarkerP) {
    landmarkerP = (async () => {
      const fs = await fileset();
      const opts = (delegate) => ({
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: 'VIDEO', numPoses: 1,
        // мягкие пороги — лучше при плохом свете
        minPoseDetectionConfidence: 0.4, minPosePresenceConfidence: 0.4, minTrackingConfidence: 0.4,
      });
      try { return await PoseLandmarker.createFromOptions(fs, opts('GPU')); }
      catch { return await PoseLandmarker.createFromOptions(fs, opts('CPU')); }
    })();
    landmarkerP.catch(() => { landmarkerP = null; });
  }
  return landmarkerP;
}

export class CamError extends Error { constructor(code) { super(code); this.code = code; } }

export async function startCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new CamError('unsupported');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
    });
  } catch (e) {
    const n = e?.name;
    throw new CamError(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied'
      : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'nocamera'
      : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'unsupported');
  }
  video.muted = true; video.playsInline = true; video.srcObject = stream;
  await video.play();
  return stream;
}
export function stopCamera(stream, video) {
  stream?.getTracks().forEach((t) => t.stop());
  if (video) video.srcObject = null;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const vis = (p, min = 0.4) => p && (p.visibility ?? 1) >= min && p.x > 0.01 && p.x < 0.99 && p.y > -0.02 && p.y < 1.0;

/**
 * Проверка кадра: свет, человек в кадре, расстояние. issue — код подсказки.
 * req: {arms, headroom, face} — что нужно для конкретного задания (по умолчанию — всё для движений).
 */
export function analyzeFrame(lm, brightness, req = { arms: true, headroom: true }) {
  const checks = { light: brightness == null || brightness >= 40, body: false, head: false, dist: false };
  let issue = null;
  if (!checks.light) issue = 'dark';
  if (!lm) return { ok: false, issue: issue || 'nobody', checks };
  const ls = lm[11], rs = lm[12], nose = lm[0];
  if (req.face) {
    // для лица достаточно, чтобы лицо было в кадре; близко к планшету — можно
    checks.body = vis(nose, 0.3) && vis(lm[9], 0.3) && vis(lm[10], 0.3);
    checks.head = checks.dist = checks.body;
    if (!issue && !checks.body) issue = 'face';
  } else {
    // сидя за столом: локти и руки могут быть скрыты столом, ребёнок ближе к планшету
    const sit = !!req.sit;
    const maxSw = sit ? 0.7 : 0.5, minHead = sit ? 0.08 : 0.14;
    const shoulders = vis(ls) && vis(rs) && vis(nose, 0.3);
    const arms = vis(lm[13], 0.3) || vis(lm[14], 0.3) || vis(lm[15], 0.3) || vis(lm[16], 0.3);
    checks.body = shoulders && (sit || !req.arms || arms);
    const sw = shoulders ? dist(ls, rs) : 0;
    checks.dist = sw >= 0.09 && sw <= maxSw;
    checks.head = shoulders && (!req.headroom || nose.y > minHead);
    if (!issue) {
      if (!shoulders) issue = 'notinframe';
      else if (!checks.body) issue = 'arms';
      else if (sw < 0.09) issue = 'far';
      else if (sw > maxSw) issue = 'close';
      else if (!checks.head) issue = 'headroom';
    }
  }
  const ok = !issue;
  return { ok, issue: ok && brightness != null && brightness < 70 ? 'dim' : issue, checks };
}

/**
 * Детекторы с мягким порогом. step(lm, {blend, now}) → {done, progress, active}
 * active = ребёнок сейчас делает движение (таймер «нет действия» не тикает).
 */
const vv = (p, m = 0.3) => (p?.visibility ?? 1) > m;
const range = (a) => (a.length ? Math.max(...a) - Math.min(...a) : 0);

const DETECTORS = {
  // поднятая рука: запястье выше плеча (при плохом свете — локоть)
  raise() {
    let hold = 0;
    return (lm) => {
      const sw = Math.max(dist(lm[11], lm[12]), 0.05);
      let lift = -2;
      for (const [w, e, s] of [[15, 13, 11], [16, 14, 12]]) {
        if (vv(lm[w])) lift = Math.max(lift, (lm[s].y - lm[w].y) / sw);
        else if (vv(lm[e])) lift = Math.max(lift, (lm[s].y - lm[e].y) / sw + 0.3);
      }
      hold = lift > 0 ? hold + 1 : 0;
      return { done: hold >= 4, progress: Math.max(0, Math.min(1, (lift + 1.3) / 1.4)), active: lift > -0.5 };
    };
  },
  // хлопок: руки были разведены, затем сошлись
  clap() {
    let hold = 0, wasApart = false;
    return (lm) => {
      const ls = lm[11], rs = lm[12], L = lm[15], R = lm[16];
      const sw = Math.max(dist(ls, rs), 0.05);
      if (!vv(L, 0.2) || !vv(R, 0.2)) { hold = 0; return { done: false, progress: wasApart ? 0.3 : 0 }; }
      const d = dist(L, R) / sw;
      if (d > 0.9) wasApart = true;
      const hipY = Math.max(ls.y, rs.y) + 2.6 * sw;
      const together = d < 0.6 && (L.y + R.y) / 2 < hipY;
      hold = together && wasApart ? hold + 1 : 0;
      const prog = Math.max(0, Math.min(1, (1.5 - d) / 0.9));
      return { done: hold >= 1, progress: wasApart ? prog : prog * 0.4, active: d < 1.0 };
    };
  },
  // помахать: кисть поднята и 2 раза меняет направление влево-вправо
  wave() {
    let dir = 0, ext = null, changes = 0;
    return (lm) => {
      const sw = Math.max(dist(lm[11], lm[12]), 0.05);
      let best = null;
      for (const [w, s] of [[15, 11], [16, 12]]) {
        if (!vv(lm[w])) continue;
        const lift = (lm[s].y - lm[w].y) / sw;
        if (!best || lift > best.lift) best = { lift, x: lm[w].x / sw };
      }
      if (!best || best.lift < -0.3) { ext = null; dir = 0; return { done: false, progress: changes * 0.33 }; }
      const x = best.x;
      if (ext == null) ext = x;
      const dx = x - ext;
      if (dir >= 0 && dx < -0.2) { if (dir > 0) changes++; dir = -1; ext = x; }
      else if (dir <= 0 && dx > 0.2) { if (dir < 0) changes++; dir = 1; ext = x; }
      else if ((dir > 0 && x > ext) || (dir < 0 && x < ext)) ext = x;
      return { done: changes >= 2, progress: Math.min(1, 0.25 + changes * 0.38), active: true };
    };
  },
  // чистка зубов: кисть у рта и двигается; копим 6 секунд
  brush() { return durationDetector(6000, (lm, sw) => {
    const M = { x: (lm[9].x + lm[10].x) / 2, y: (lm[9].y + lm[10].y) / 2 };
    let best = null;
    for (const [i, w] of [[19, 15], [20, 16]]) {
      const H = vv(lm[i]) ? lm[i] : lm[w];
      if (!vv(H, 0.2)) continue;
      const d = dist(H, M) / sw;
      if (!best || d < best.d) best = { d, H };
    }
    return best && best.d < 0.8 ? best.H : null;
  }); },
  // мытьё рук: ладони близко, ниже плеч, трутся; копим 6 секунд
  wash() { return durationDetector(6000, (lm, sw) => {
    const L = lm[15], R = lm[16];
    if (!vv(L, 0.2) || !vv(R, 0.2)) return null;
    const close = dist(L, R) / sw < 0.8;
    const low = (L.y + R.y) / 2 > Math.min(lm[11].y, lm[12].y);
    return close && low ? L : null;
  }); },
  // улыбка: коэффициенты мимики mouthSmileLeft/Right
  smile() {
    let hold = 0;
    return (lm, { blend } = {}) => {
      if (!blend) { hold = 0; return { done: false, progress: 0 }; }
      const s = ((blend.mouthSmileLeft || 0) + (blend.mouthSmileRight || 0)) / 2;
      hold = s > 0.4 ? hold + 1 : 0;
      return { done: hold >= 6, progress: Math.min(1, s / 0.4), active: s > 0.2 };
    };
  },
};

/** Общий детектор «делай N секунд»: point(lm, sw) → точка руки в нужной зоне или null; нужна ещё и подвижность. */
function durationDetector(needMs, point) {
  let acc = 0, last = null, hist = [];
  return (lm, { now = performance.now() } = {}) => {
    const sw = Math.max(dist(lm[11], lm[12]), 0.05);
    const dt = last ? Math.min(now - last, 200) : 0; last = now;
    const p = point(lm, sw);
    if (!p) { hist = []; return { done: false, progress: acc / needMs, active: false }; }
    hist.push({ t: now, x: p.x / sw, y: p.y / sw });
    hist = hist.filter((h) => now - h.t < 700);
    const moving = Math.max(range(hist.map((h) => h.x)), range(hist.map((h) => h.y))) > 0.07;
    if (moving) acc += dt;
    return { done: acc >= needMs, progress: Math.min(1, acc / needMs), active: moving };
  };
}

export function makeDetector(taskId) { return DETECTORS[taskId](); }

/** Цикл распознавания: кадр → поза → onFrame({lm, quality}). Рисует скелет поверх видео. */
export class Tracker {
  constructor(video, canvas, onFrame, { face = false, req } = {}) {
    this.video = video; this.canvas = canvas; this.onFrame = onFrame; this.useFace = face; this.req = req;
    this.running = false; this.lastTime = -1; this.brightness = null; this.n = 0;
    this.small = document.createElement('canvas'); this.small.width = 32; this.small.height = 24;
  }
  async start() {
    this.landmarker = await loadPose();
    if (this.useFace) this.face = await loadFace();
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      const v = this.video;
      if (v.readyState >= 2 && v.currentTime !== this.lastTime) {
        this.lastTime = v.currentTime;
        if (this.n++ % 15 === 0) this.measureLight();
        let lm = null, blend = null;
        const ts = performance.now();
        try { lm = this.landmarker.detectForVideo(v, ts).landmarks?.[0] || null; } catch (e) { console.warn(e); }
        if (this.face) {
          try {
            const cats = this.face.detectForVideo(v, ts).faceBlendshapes?.[0]?.categories;
            if (cats) { blend = {}; for (const c of cats) blend[c.categoryName] = c.score; }
          } catch (e) { console.warn(e); }
        }
        let quality = analyzeFrame(lm, this.brightness, this.req);
        // для лица главное — модель лица: ребёнок может быть близко, и тело не найдётся
        if (this.req?.face && quality.issue !== 'dark') {
          quality = blend ? { ok: true, issue: quality.issue === 'dim' ? 'dim' : null, checks: { ...quality.checks, body: true, head: true, dist: true } }
                          : { ok: false, issue: 'face', checks: quality.checks };
        }
        this.draw(lm, quality.ok);
        this.onFrame({ lm, blend, quality, now: ts });
      }
      this.raf = requestAnimationFrame(loop);
    };
    loop();
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  measureLight() {
    try {
      const c = this.small.getContext('2d', { willReadFrequently: true });
      c.drawImage(this.video, 0, 0, 32, 24);
      const d = c.getImageData(0, 0, 32, 24).data;
      let s = 0;
      for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      this.brightness = s / (d.length / 4);
    } catch {}
  }
  draw(lm, ok) {
    const c = this.canvas; if (!c) return;
    const w = (c.width = this.video.videoWidth || 640), h = (c.height = this.video.videoHeight || 480);
    const g = c.getContext('2d'); g.clearRect(0, 0, w, h);
    if (!lm || document.body.dataset.skeleton === 'off') return;   // линии можно скрыть в настройках
    g.lineWidth = 6; g.lineCap = 'round'; g.strokeStyle = ok ? '#4CAF8A' : '#9C8CC9'; g.fillStyle = '#ffffff';
    for (const [a, b] of [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]]) {
      if ((lm[a].visibility ?? 1) < 0.3 || (lm[b].visibility ?? 1) < 0.3) continue;
      g.beginPath(); g.moveTo(lm[a].x * w, lm[a].y * h); g.lineTo(lm[b].x * w, lm[b].y * h); g.stroke();
    }
    for (const i of [0, 15, 16]) {
      if ((lm[i].visibility ?? 1) < 0.3) continue;
      g.beginPath(); g.arc(lm[i].x * w, lm[i].y * h, 9, 0, 7); g.fill(); g.stroke();
    }
  }
}
