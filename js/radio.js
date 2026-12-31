// A small FM-style radio. Station 0 is the built-in garba beat; the others are live internet
// streams listed by the free community directory radio-browser.info, played as plain audio.
import { beat } from './music.js';

const HOSTS = ['https://de1.api.radio-browser.info', 'https://de2.api.radio-browser.info', 'https://fi1.api.radio-browser.info'];
const QUERIES = ['language=gujarati&limit=60', 'countrycode=IN&tag=bollywood&limit=40', 'countrycode=IN&language=hindi&tag=music&limit=30'];
const SKIP = /jesus|christ|gospel|bible|quran|islam|sermon|news|talk/i;
export const stations = [{ name: 'Garba Beat (offline)', beat: true }];

const audio = new Audio();
audio.preload = 'none';
let index = 0, on = false, fails = 0, timer, notify = () => {};
const hls = !!audio.canPlayType('application/vnd.apple.mpegurl');

export async function loadStations() {
  for (const host of HOSTS) {
    try {
      const lists = await Promise.all(QUERIES.map(q => fetch(`${host}/json/stations/search?${q}&hidebroken=true&order=clickcount&reverse=true`, { signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : Promise.reject())));
      const seen = new Set();
      for (const s of lists.flat()) {
        const url = s.url_resolved || '', name = (s.name || '').trim().slice(0, 40), key = name.toLowerCase();
        if (!url.startsWith('https://') || (s.hls && !hls) || !name || seen.has(url) || seen.has(key) || SKIP.test(name + ' ' + s.tags)) continue;
        seen.add(url); seen.add(key); stations.push({ name, url });
      }
      break;
    } catch { /* try the next server */ }
  }
  return stations.length - 1;
}

const report = status => notify({ index, name: stations[index].name, status, on });
function failed() {
  if (!on || stations[index].beat) return;
  clearTimeout(timer);
  if (++fails >= 6) { fails = 0; return tune(0); } // nothing is reachable: fall back to the beat
  tune(index + 1);
}
export function tune(i) {
  index = (i + stations.length) % stations.length; on = true; clearTimeout(timer);
  const s = stations[index];
  if (s.beat) { audio.pause(); audio.removeAttribute('src'); beat(true); return report('Playing'); }
  beat(false); audio.src = s.url; report('Tuning…');
  timer = setTimeout(failed, 12000);
  audio.play().catch(e => { if (e.name === 'NotAllowedError') { on = false; clearTimeout(timer); report('Tap ▶ to play'); } });
}
audio.addEventListener('playing', () => { clearTimeout(timer); fails = 0; report('Live'); });
audio.addEventListener('error', () => { if (audio.getAttribute('src')) failed(); });
export function toggle() {
  if (!on) return tune(index);
  on = false; clearTimeout(timer); beat(false); audio.pause(); audio.removeAttribute('src'); report('Off');
}
export const step = d => tune(index + d);
export const onRadio = f => { notify = f; };
export const state = () => ({ index, on });
// The built-in beat rests while the page is hidden; live stations carry on like a radio.
document.addEventListener('visibilitychange', () => { if (on && stations[index].beat) beat(!document.hidden); });
