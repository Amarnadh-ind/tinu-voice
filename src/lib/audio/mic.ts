export interface MicChunk {
  pcm: ArrayBuffer; // Int16, 16 kHz, mono
  rms: number;
}

export interface Mic {
  stop(): void;
}

// Echo cancellation matters more than usual here: without it Tinu hears its
// own voice through the speaker and "interrupts" itself.
export async function openMic(onChunk: (c: MicChunk) => void): Promise<Mic> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  });
  const ctx = new AudioContext();
  await ctx.audioWorklet.addModule("/worklets/capture-worklet.js");
  const source = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, "capture-processor");
  node.port.onmessage = (e: MessageEvent<MicChunk>) => onChunk(e.data);
  source.connect(node);
  // The worklet must be pulled by the graph to run; a muted gain keeps the
  // mic out of the speakers.
  const sink = ctx.createGain();
  sink.gain.value = 0;
  node.connect(sink).connect(ctx.destination);
  if (ctx.state === "suspended") await ctx.resume();

  return {
    stop() {
      node.port.onmessage = null;
      source.disconnect();
      node.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
    },
  };
}

export function bytesToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

// Tracks when the person last made sound, using a noise floor that adapts
// to the room so a fan or a TV in the background doesn't count as talking.
export class SpeechClock {
  private floor = 0.004;
  lastVoiceAt = 0;
  speaking = false;

  feed(rms: number, now: number): "start" | "end" | null {
    if (!this.speaking) this.floor = this.floor * 0.97 + rms * 0.03;
    const threshold = Math.max(0.012, this.floor * 3.2);
    if (rms > threshold) {
      this.lastVoiceAt = now;
      if (!this.speaking) {
        this.speaking = true;
        return "start";
      }
    } else if (this.speaking && now - this.lastVoiceAt > 260) {
      this.speaking = false;
      return "end";
    }
    return null;
  }
}
