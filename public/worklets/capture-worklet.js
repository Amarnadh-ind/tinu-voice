// Runs on the audio thread. Takes the mic at whatever rate the device uses
// (usually 48 kHz), averages it down to 16 kHz, converts to 16-bit PCM and
// posts ~32 ms chunks with their loudness, which drives Tinu's face and the
// local end-of-speech timer.
class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.acc = 0;
    this.accCount = 0;
    this.phase = 0;
    this.out = new Int16Array(512);
    this.outIdx = 0;
    this.sumSq = 0;
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    for (let i = 0; i < channel.length; i++) {
      const s = channel[i];
      this.sumSq += s * s;
      this.acc += s;
      this.accCount++;
      this.phase += 1;
      if (this.phase >= this.ratio) {
        this.phase -= this.ratio;
        const v = Math.max(-1, Math.min(1, this.acc / this.accCount));
        this.out[this.outIdx++] = v < 0 ? v * 0x8000 : v * 0x7fff;
        this.acc = 0;
        this.accCount = 0;
        if (this.outIdx === this.out.length) {
          const rms = Math.sqrt(this.sumSq / (this.out.length * this.ratio));
          const pcm = this.out.slice().buffer;
          this.port.postMessage({ pcm, rms }, [pcm]);
          this.outIdx = 0;
          this.sumSq = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor("capture-processor", CaptureProcessor);
