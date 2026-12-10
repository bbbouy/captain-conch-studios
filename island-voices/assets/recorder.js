// Records raw microphone audio (no compression) and makes a 16-bit WAV file.
const WORKLET = `class Cap extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor('cap',Cap);`;

export class Recorder {
  constructor(onLevel) { this.onLevel = onLevel || (() => {}); this.chunks = []; this.on = false; }
  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const AC = window.AudioContext || window.webkitAudioContext;
    try { this.ctx = new AC({ sampleRate: 48000 }); } catch { this.ctx = new AC(); }
    this.src = this.ctx.createMediaStreamSource(this.stream);
    this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024; this.src.connect(this.an);
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    await this.ctx.audioWorklet.addModule(url);
    this.node = new AudioWorkletNode(this.ctx, 'cap');
    this.node.port.onmessage = e => { if (this.on) this.chunks.push(e.data); };
    const mute = this.ctx.createGain(); mute.gain.value = 0;
    this.src.connect(this.node); this.node.connect(mute); mute.connect(this.ctx.destination);
    const buf = new Float32Array(this.an.fftSize);
    const tick = () => { this.an.getFloatTimeDomainData(buf); let p = 0; for (const v of buf) p = Math.max(p, Math.abs(v)); this.onLevel(p); this.raf = requestAnimationFrame(tick); };
    tick();
    return this.ctx.sampleRate;
  }
  async start() { if (this.ctx.state === 'suspended') await this.ctx.resume(); this.chunks = []; this.on = true; }
  stop() {
    this.on = false;
    const len = this.chunks.reduce((a, c) => a + c.length, 0), out = new Float32Array(len);
    let o = 0; for (const c of this.chunks) { out.set(c, o); o += c.length; }
    this.chunks = [];
    return out;
  }
  close() { cancelAnimationFrame(this.raf); this.stream?.getTracks().forEach(t => t.stop()); this.ctx?.close(); }
}

export function toWav(samples, rate) {
  const b = new ArrayBuffer(44 + samples.length * 2), v = new DataView(b);
  const w = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([b], { type: 'audio/wav' });
}

// Automatic quality checks. Returns { ok, checks:[{level,msg}], stats }
export function qualityCheck(s, rate, kind) {
  const dur = s.length / rate, frame = Math.round(rate * 0.05), rms = [];
  let clip = 0, peak = 0;
  for (let i = 0; i < s.length; i++) { const a = Math.abs(s[i]); if (a > peak) peak = a; if (a > 0.985) clip++; }
  for (let i = 0; i + frame <= s.length; i += frame) { let e = 0; for (let j = i; j < i + frame; j++) e += s[j] * s[j]; rms.push(Math.sqrt(e / frame)); }
  const sorted = [...rms].sort((a, b) => a - b), q = p => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] || 0;
  const noise = Math.max(q(0.1), 1e-5), speech = Math.max(q(0.9), 1e-5);
  const snr = 20 * Math.log10(speech / noise), db = x => 20 * Math.log10(Math.max(x, 1e-6));
  const voiced = rms.filter(r => r > noise * 3 && r > 0.01).length / Math.max(rms.length, 1);
  const min = kind === 'question' ? 8 : 2, max = kind === 'question' ? 180 : 30;
  const checks = [];
  const add = (level, msg) => checks.push({ level, msg });
  dur < min ? add('fail', `Too short (${dur.toFixed(1)}s). ${kind === 'question' ? 'Talk for at least 8 seconds.' : 'Read the whole sentence.'}`)
    : dur > max ? add('fail', `Too long (${dur.toFixed(0)}s). Keep it under ${max} seconds.`) : add('pass', `Length ${dur.toFixed(1)}s`);
  peak < 0.03 ? add('fail', 'We could barely hear you. Move closer to the mic and speak up.') : voiced < 0.15 ? add('fail', 'We couldn\'t pick out your voice clearly. Speak the whole time, in a quiet spot.') : add('pass', 'Voice detected');
  clip / s.length > 0.001 ? add('fail', 'Too loud: the sound is distorting. Move the mic a little further away.') : clip > 0 ? add('warn', 'A little loud in places.') : add('pass', 'No distortion');
  snr < 15 ? add('fail', 'Too much background noise. Find a quieter spot (no TV, fan or traffic).') : snr < 25 ? add('warn', 'Some background noise. A quieter room would be better.') : add('pass', 'Quiet background');
  return { ok: !checks.some(c => c.level === 'fail'), checks, stats: { duration: +dur.toFixed(2), peak_db: +db(peak).toFixed(1), noise_db: +db(noise).toFixed(1), snr_db: +snr.toFixed(1), voiced: +voiced.toFixed(2), rate } };
}
