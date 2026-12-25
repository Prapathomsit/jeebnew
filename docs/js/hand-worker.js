// Hand tracking off the main thread, so a slow detection never holds up drawing.
// Classic worker on purpose: MediaPipe loads its wasm glue with importScripts.
let model;
onmessage = async ({ data: m }) => {
  if (m.init) {
    try {
      const mod = await import(m.base + 'vision_bundle.mjs');
      const files = { wasmLoaderPath: m.base + 'vision_wasm_internal.js', wasmBinaryPath: URL.createObjectURL(new Blob([m.wasm], { type: 'application/wasm' })) };
      const make = delegate => mod.HandLandmarker.createFromOptions(files, { ...m.options, baseOptions: { modelAssetBuffer: m.model.slice(), delegate } });
      try { model = await make('GPU'); } catch { model = await make('CPU'); }
      const c = new OffscreenCanvas(64, 48); c.getContext('2d').fillRect(0, 0, 64, 48);
      model.detectForVideo(c.transferToImageBitmap(), 1); // warm up: also proves this browser can really do it here
      postMessage({ ready: true });
    } catch (e) { postMessage({ failed: String(e) }); }
    return;
  }
  let lm = null;
  try { lm = model.detectForVideo(m.frame, m.ts).landmarks?.[0] || null; } catch (e) { console.error(e); }
  m.frame.close();
  postMessage({ lm, shot: m.shot, ar: m.ar });
};
