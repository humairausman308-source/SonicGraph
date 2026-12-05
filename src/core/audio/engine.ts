import type { Tone } from './cues';

let ctx: AudioContext | null = null;
let master: GainNode;
let active: { bus: GainNode; oscs: OscillatorNode[] } | null = null;
let level = 0.7;

export async function enableAudio(): Promise<string> {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = level;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 12;
    master.connect(limiter).connect(ctx.destination);
  }
  await ctx.resume();
  return ctx.state;
}

export function setVolume(volume: number, muted: boolean) {
  level = muted ? 0 : Math.max(0, Math.min(volume, 1));
  if (ctx) master.gain.setTargetAtTime(level, ctx.currentTime, 0.01);
}

export function stopSound() {
  if (!ctx || !active) return;
  const now = ctx.currentTime;
  active.bus.gain.setTargetAtTime(0, now, 0.005);
  active.oscs.forEach(o => o.stop(now + 0.03));
  active = null;
}

// base is multiplied by each tone's ratio
export function play(tones: Tone[], base: number, pan: number, volume: number, speed: number): boolean {
  if (!ctx || ctx.state !== 'running') return false;
  stopSound(); // only one cue at a time
  const bus = ctx.createGain();
  bus.gain.value = volume;
  bus.connect(master);
  let left = tones.length;

  const oscs = tones.map(tone => {
    const start = ctx!.currentTime + 0.01 + tone.at / speed;
    const end = start + tone.dur / speed;
    const osc = ctx!.createOscillator(), gain = ctx!.createGain();
    const panner = ctx!.createStereoPanner(), filter = ctx!.createBiquadFilter();
    osc.type = tone.wave;
    osc.frequency.setValueAtTime(base * tone.ratio, start);
    if (tone.end) osc.frequency.linearRampToValueAtTime(base * tone.end, end);
    filter.type = 'lowpass';
    filter.frequency.value = 3000;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(tone.vol, start + 0.01);
    gain.gain.linearRampToValueAtTime(0, end);
    panner.pan.value = Math.max(-1, Math.min(pan + (tone.pan ?? 0), 1));
    osc.connect(filter).connect(gain).connect(panner).connect(bus);
    osc.onended = () => {
      [osc, filter, gain, panner].forEach(n => n.disconnect());
      if (--left === 0) bus.disconnect();
    };
    osc.start(start);
    osc.stop(end + 0.01);
    return osc;
  });
  active = { bus, oscs };
  return true;
}