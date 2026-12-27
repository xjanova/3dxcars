// Small synthesised sounds; nothing plays before the first user gesture.
let ac = null, out = null, noise = null, idle = null;
export const sfx = {
  on: true,
  unlock() { if (ac) { if (ac.state === 'suspended') ac.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = this.on ? .5 : 0; out.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; },
  mute(m) { this.on = !m; if (out) out.gain.setTargetAtTime(m ? 0 : .5, ac.currentTime, .05); },
};
const env = (g, t, a, p, d) => { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
function hiss(f, q, p, a, d, type = 'lowpass', when = 0) { if (!ac) return; const t = ac.currentTime + when, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q; env(g, t, a, p, d); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * .5, a + d + .05); }
function tone(type, f0, f1, p, a, d, when = 0) { if (!ac) return; const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + a + d); env(g, t, a, p, d); o.connect(g).connect(out); o.start(t); o.stop(t + a + d + .05); }
Object.assign(sfx, {
  open() { hiss(2600, 2, .22, .004, .06, 'bandpass'); hiss(700, .7, .10, .05, .30); },
  shut() { hiss(420, .8, .75, .003, .16); tone('sine', 92, 48, .55, .004, .20); hiss(2400, 2, .16, .002, .05, 'bandpass', .02); },
  servo() { tone('triangle', 150, 210, .045, .12, 1.1); hiss(900, 3, .03, .2, 1.0, 'bandpass'); },
  tap() { tone('sine', 1250, 1500, .05, .003, .07); },
  step(v) { hiss(1900, 1.4, .13 * v, .002, .045, 'bandpass'); tone('sine', 165, 90, .10 * v, .002, .05); },
  lift() { tone('sine', 70, 130, .16, .3, 1.6); hiss(500, .8, .05, .3, 1.6); },
  chime() { [523, 784, 1046].forEach((f, i) => tone('sine', f, f, .12, .01, .7, i * .11)); },
  engine(on, diesel) {
    if (idle) { const k = idle; idle = null; k.g.gain.setTargetAtTime(0, ac.currentTime, .12); setTimeout(() => k.n.forEach((x) => { try { x.stop(); } catch { /* already stopped */ } }), 700); }
    if (!on) return; if (!diesel || !ac) { this.chime(); return; }
    const t = ac.currentTime, g = ac.createGain(), lp = ac.createBiquadFilter(), o = ac.createOscillator(), o2 = ac.createOscillator(), n = ac.createBufferSource(), am = ac.createGain(), ng = ac.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 210; o.type = 'sawtooth'; o.frequency.setValueAtTime(12, t); o.frequency.linearRampToValueAtTime(30, t + .9); o2.type = 'square'; o2.frequency.setValueAtTime(6, t); o2.frequency.linearRampToValueAtTime(15, t + .9);
    n.buffer = noise; n.loop = true; ng.gain.value = .10; am.gain.value = 0; o2.connect(am.gain); n.connect(ng).connect(am).connect(lp); o.connect(lp); o2.connect(lp); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.30, t + .5); g.gain.linearRampToValueAtTime(.17, t + 1.6);
    lp.connect(g).connect(out); [o, o2, n].forEach((x) => x.start(t)); idle = { g, n: [o, o2, n] };
  },
});

/** Thai speech when the device has a Thai voice; otherwise the text on screen is the only output. */
export const voice = {
  on: true, v: null, ready: false,
  init() { if (!('speechSynthesis' in window)) return; const f = () => { const l = speechSynthesis.getVoices().filter((x) => /^th/i.test(x.lang)); this.v = l.find((x) => /premwadee|kanya|achara|female|google/i.test(x.name)) || l[0] || null; this.ready = !!this.v; }; f(); speechSynthesis.onvoiceschanged = f; },
  say(t, end) { this.stop(); if (!this.on || !this.ready) return false; const u = new SpeechSynthesisUtterance(t.replace(/[“”"•]/g, ' ')); u.voice = this.v; u.lang = 'th-TH'; u.rate = 1.03; u.pitch = 1.12; u.onend = u.onerror = () => end?.(); speechSynthesis.speak(u); return true; },
  stop() { if ('speechSynthesis' in window) speechSynthesis.cancel(); },
};
