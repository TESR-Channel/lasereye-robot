// รอฟังชื่อเรียกในเครื่องเอง ทำงานแยกจากหน้าจอ ไม่ส่งเสียงออกไปไหน
/* global importScripts, Module, createKws */
importScripts('sherpa.js', 'sherpa-kws.js');
let ears, stream;

async function load(keywords) {
  const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error(`${f} ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
  const names = ['encoder.onnx', 'decoder.onnx', 'joiner.onnx', 'tokens.txt'];
  const [wasmBinary, ...files] = await Promise.all(['sherpa.wasm', ...names].map(get));
  const engine = { wasmBinary, print() {}, printErr() {} };
  await Module(engine);
  names.forEach((n, i) => engine.FS_createDataFile('/', n, files[i], true, false, true));
  ears = createKws(engine, {
    featConfig: { samplingRate: 16000, featureDim: 80 },
    modelConfig: {
      transducer: { encoder: '/encoder.onnx', decoder: '/decoder.onnx', joiner: '/joiner.onnx' },
      tokens: '/tokens.txt', provider: 'cpu', numThreads: 1, debug: 0, modelType: '',
    },
    maxActivePaths: 8, numTrailingBlanks: 1, keywordsScore: 1.5, keywordsThreshold: .1,
    keywords: '', keywordsBuf: keywords, keywordsBufSize: new TextEncoder().encode(keywords).length,
  });
}

onmessage = async ({ data }) => {
  if (data.keywords) {
    try { await load(data.keywords); postMessage({ ready: true }); } catch (e) { postMessage({ error: String(e?.message || e) }); }
    return;
  }
  if (!ears) return;
  if (data.fresh) { stream?.free(); stream = ears.createStream(); return; }
  if (!stream) return;
  stream.acceptWaveform(data.rate, data.sound);
  while (ears.isReady(stream)) {
    ears.decode(stream);
    const { keyword } = ears.getResult(stream);
    if (keyword) { ears.reset(stream); postMessage({ keyword }); }
  }
};
