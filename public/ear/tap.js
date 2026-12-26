// รวบเสียงจากไมค์เป็นก้อนละราว 0.1 วินาทีแล้วส่งต่อ
registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(Math.ceil(sampleRate / 1280) * 128); this.n = 0; }
  process([[input]]) {
    if (input) {
      this.buf.set(input, this.n); this.n += input.length;
      if (this.n >= this.buf.length) { this.port.postMessage(this.buf.slice()); this.n = 0; }
    }
    return true;
  }
});
