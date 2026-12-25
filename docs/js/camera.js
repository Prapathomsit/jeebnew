// Webcam + MediaPipe Hand Landmarker. Video never leaves the device.
const V = new URL('../vendor/mediapipe/', import.meta.url).href;

async function fetchBytes(url, onPart) {
  const r = await fetch(url).catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(/^(localhost|127\.)/.test(location.hostname) ? 'ตัวเกมบน Mac ปิดอยู่ ดับเบิลคลิก เปิดเกม.command แล้วกดลองอีกครั้ง' : 'โหลดตัวจับมือไม่สำเร็จ ลองเช็กอินเทอร์เน็ตแล้วกดลองอีกครั้ง'), { load: true });
  if (!r.body) return new Uint8Array(await r.arrayBuffer());
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onPart(value.length); }
  const out = new Uint8Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

function inWorker(wasm, model, options) {
  return new Promise((ok, no) => {
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') throw new Error('no OffscreenCanvas');
    const w = new Worker(new URL('hand-worker.js', import.meta.url)), quit = e => { clearTimeout(late); w.terminate(); no(e); };
    const late = setTimeout(() => quit(new Error('worker too slow to start')), 20000);
    w.onerror = e => quit(new Error(e.message || 'worker error'));
    w.onmessage = ({ data }) => { if (data.ready) { clearTimeout(late); w.onerror = console.error; ok({ worker: w }); } else quit(new Error(data.failed)); };
    w.postMessage({ init: true, base: V, wasm, model, options });
  });
}

let loading;
export function loadHandModel(onProgress = () => {}) {
  loadHandModel.cb = onProgress;
  return loading ||= (async () => {
    const TOTAL = 13793926 + 7819105; let got = 0;
    const part = n => { got += n; loadHandModel.cb(Math.min(1, got / TOTAL)); };
    const [wasm, model] = await Promise.all([
      fetchBytes(V + 'vision_wasm_internal.wasm', part), fetchBytes(V + 'hand_landmarker.task', part)]);
    const options = { runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 };
    try { return await inWorker(wasm, model, options); } catch (e) { console.warn('hand tracking stays on the main thread', e); }
    const mod = await import(V + 'vision_bundle.mjs');
    const files = { wasmLoaderPath: V + 'vision_wasm_internal.js', wasmBinaryPath: URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })) };
    const make = delegate => mod.HandLandmarker.createFromOptions(files, { ...options, baseOptions: { modelAssetBuffer: model.slice(), delegate } });
    try { return await make('GPU'); } catch (e) { console.warn('GPU delegate failed, using CPU', e); return make('CPU'); }
  })().catch(e => { loading = null; throw e; });
}

export class HandCamera {
  constructor(video) { this.video = video; this.onHand = null; this.fps = 0; this.lastTs = 1; }
  async start(onProgress) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('เบราว์เซอร์นี้เปิดกล้องไม่ได้ ลองเปิดใน Safari หรือ Chrome โดยตรง (ไม่ใช่ในแอป LINE/IG)');
    const model = loadHandModel(onProgress);
    model.catch(() => {});
    if (!this.stream?.active) {
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60, min: 15 } } });
      } catch (e) {
        if (e.name === 'NotAllowedError') throw new Error('ยังไม่ได้อนุญาตให้ใช้กล้อง กดไอคอนข้างช่อง address แล้วเปิดสิทธิ์กล้อง จากนั้นลองใหม่');
        if (e.name === 'NotFoundError') throw new Error('ไม่พบกล้องในเครื่องนี้');
        if (e.name === 'NotReadableError') throw new Error('กล้องถูกแอปอื่นใช้อยู่ ปิดแอปนั้นแล้วลองใหม่');
        throw new Error('เปิดกล้องไม่ได้: ' + e.message);
      }
      this.video.srcObject = this.stream;
      await this.video.play();
    }
    this.model = await model;
    if (this.model.worker) this.model.worker.onmessage = ({ data }) => { this.busy = false; const q = this.queued; if (this.running && q != null) this.frame(q, true); this.result(data.lm, data.shot, data.ar); };
    if (!this.running) { this.running = true; this.busy = false; this.queued = null; this.next(); }
  }
  next() {
    if (!this.running) return;
    if (this.video.requestVideoFrameCallback) this.video.requestVideoFrameCallback((now, m) => this.frame(m.captureTime));
    else requestAnimationFrame(() => (this.video.currentTime !== this.vt ? (this.vt = this.video.currentTime, this.frame()) : this.next()));
  }
  frame(capture, again) {
    const now = performance.now();
    // when the browser reports the real shutter time use it, otherwise assume a typical webcam delay
    const shot = capture && now - capture > 0 && now - capture < 400 ? capture : now - 60;
    const ts = this.lastTs = Math.max(this.lastTs + 1, now), ar = this.video.videoWidth / this.video.videoHeight || 4 / 3;
    if (this.model.worker) { // one frame in the worker at a time; the newest one that arrives meanwhile goes next
      if (!again) this.next();
      if (this.busy) { this.queued = capture || 0; return; }
      this.send(ts, shot, ar);
      return;
    }
    let lm = null;
    try { lm = this.model.detectForVideo(this.video, ts).landmarks?.[0]; } catch (e) { console.error(e); }
    this.result(lm, shot, ar); this.next();
  }
  send(ts, shot, ar) {
    this.busy = true; this.queued = null;
    createImageBitmap(this.video).then(frame => this.model.worker.postMessage({ frame, ts, shot, ar }, [frame]), () => { this.busy = false; });
  }
  result(lm, shot, ar) {
    if (!this.running) return;
    const now = performance.now(), dt = now - (this.pf || now); this.pf = now;
    if (dt > 0) this.fps += (1000 / dt - this.fps) * 0.05;
    // mirrored, in units of video height
    this.onHand?.(lm ? lm.map(p => ({ x: (1 - p.x) * ar, y: p.y, z: p.z * ar })) : null, shot, ar);
  }
  stop() { this.running = false; this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.video.srcObject = null; }
}
