// Two sources: an original garba-style loop made in the browser, and official
// uploads played through YouTube's own embedded player. No songs are copied into this project.
export const SONGS = [
  ['STkJ41iKvlQ', 'Zankaar 4.0 — Geeta Rabari'], ['EgLkO8sXmtY', 'Koi Kejo Kana Na Kan Maa — Geeta Rabari'],
  ['5nYoea1fdro', 'Tran Tran Vaar Taali Pade — Geeta Rabari'], ['ITw7Hjo_33A', 'Moj Karo Moj — Geeta Rabari'],
  ['zYCiZidm_jY', 'Garbe Haal — Geeta Rabari'], ['rH9D6EErmWw', 'Jantar Vage — Kirtidan Gadhvi']
];

let ctx, out, timer, step = 0, next = 0;
const BPM = 116, TICK = 60 / BPM / 2;
// Original 4-bar tune, written for this project (semitones above D4; null = rest).
const TUNE = [0, 2, 4, 7, 7, null, 4, 7, 9, 7, 4, 2, 4, null, 0, null, 7, 9, 12, 9, 7, 4, 7, null, 4, 2, 0, 2, 0, null, null, null];
function tone(freq, t, len, type, vol, bend) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (bend) o.frequency.exponentialRampToValueAtTime(bend, t + len);
  g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + .02);
}
function clap(t, vol) {
  const b = ctx.createBuffer(1, 2400, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = 1700; g.gain.value = vol;
  s.connect(f).connect(g).connect(out); s.start(t);
}
function schedule() {
  while (next < ctx.currentTime + .25) {
    const beat = step % 8;
    if (beat === 0 || beat === 3 || beat === 6) tone(120, next, .22, 'sine', .5, 55); // dhol bass
    if (beat === 2 || beat === 5) tone(300, next, .09, 'triangle', .18, 220); // dhol rim
    if (beat === 4 || beat === 7) clap(next, .35);
    if (step % 2 === 0) tone(73.4, next, .4, 'sine', .12);
    const note = TUNE[step % TUNE.length];
    if (note !== null) tone(293.66 * 2 ** (note / 12), next, TICK * 1.6, 'triangle', .14);
    next += TICK; step++;
  }
}
export function beat(on) {
  clearInterval(timer); timer = null;
  if (!on) return ctx?.suspend();
  ctx ||= new AudioContext(); ctx.resume();
  if (!out) { out = ctx.createGain(); out.gain.value = .5; out.connect(ctx.destination); }
  next = ctx.currentTime + .05; schedule(); timer = setInterval(schedule, 80);
}

let player, loading, index = 0, fails = 0;
function api() {
  return loading ||= new Promise((ok, no) => {
    if (window.YT?.Player) return ok();
    window.onYouTubeIframeAPIReady = ok;
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { loading = null; no(); };
    document.head.append(s);
  });
}
export const preload = () => { api().catch(() => {}); }; // so the first tap on a song can start it at once
export async function radio(i, onTitle) {
  index = (i + SONGS.length) % SONGS.length; const [id, title] = SONGS[index]; onTitle(title);
  try { await api(); } catch { return onTitle('YouTube is unreachable. Try the garba beat.'); }
  if (player?.loadVideoById) return player.loadVideoById(id);
  if (!player) player = new window.YT.Player('yt', {
    width: 200, height: 200, videoId: id, playerVars: { autoplay: 1, playsinline: 1, rel: 0 },
    events: {
      onReady: e => e.target.playVideo(),
      onStateChange: e => { if (e.data === 0) radio(index + 1, onTitle); if (e.data === 1) fails = 0; },
      onError: () => { if (++fails < SONGS.length) radio(index + 1, onTitle); else onTitle('These videos cannot play here. Try the garba beat.'); }
    }
  });
}
export function stopRadio() { player?.pauseVideo?.(); }
export const current = () => index;
