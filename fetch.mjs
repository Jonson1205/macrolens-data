// Pulls the FRED series MacroLens needs and saves compact copies under s/ and releases.json.
// The Cloudflare Worker reads these files when FRED refuses its requests.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';

const KEY = process.env.FRED_KEY;
if (!KEY) throw new Error('FRED_KEY missing');
const START = '2014-01-01';
const DAILY = ['DFF', 'DGS3MO', 'DGS10', 'DFEDTARU', 'DFEDTARL', 'T10Y3M', 'BAMLH0A0HYM2'];
const JOBS = [
  ...DAILY.flatMap(id => [[id, 'lin', ''], [id, 'lin', 'w']]),
  ['T10Y3M', 'lin', 'm'],
  ...['FEDFUNDS', 'UNRATE', 'A191RL1Q225SBEA', 'STLFSI4', 'SAHMREALTIME'].map(id => [id, 'lin', '']),
  ...['CPIAUCSL', 'CPILFESL', 'PCEPI', 'PCEPILFE'].map(id => [id, 'pc1', '']),
  ['PAYEMS', 'chg', ''],
];
const RELEASES = { cpi: 10, nfp: 50, gdp: 53, pce: 54 };

async function get(url) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url);
    if (r.ok) return r.json();
    await new Promise(res => setTimeout(res, 2000 * (i + 1)));
  }
  throw new Error('FRED failed: ' + url.replace(KEY, '***'));
}

mkdirSync('s', { recursive: true });
let failed = 0;
for (const [id, units, freq] of JOBS) {
  try {
    let q = `series_id=${id}&api_key=${KEY}&file_type=json&units=${units}&sort_order=asc&observation_start=${START}`;
    if (freq) q += `&frequency=${freq}&aggregation_method=avg`;
    const j = await get(`https://api.stlouisfed.org/fred/series/observations?${q}`);
    const pts = (j.observations || []).filter(o => o.value !== '.').map(o => [o.date, +o.value]);
    if (!pts.length) throw new Error('empty ' + id);
    writeFileSync(`s/${id}_${units}_${freq || 'd'}.json`, JSON.stringify(pts));
  } catch (e) { failed++; console.error(e.message); }
}

const today = new Date().toISOString().slice(0, 10);
const releases = {};
for (const [k, rid] of Object.entries(RELEASES)) {
  try {
    const j = await get(`https://api.stlouisfed.org/fred/release/dates?release_id=${rid}&api_key=${KEY}&file_type=json&realtime_start=${today}&include_release_dates_with_no_data=true&sort_order=asc&limit=8`);
    releases[k] = (j.release_dates || []).map(x => x.date).filter(d => d >= today).slice(0, 6);
  } catch (e) { failed++; console.error(e.message); }
}
// FRED often lists only a few weeks ahead; fill gaps from the BLS schedule in schedule.json
const sched = JSON.parse(readFileSync('schedule.json', 'utf8'));
for (const k of ['cpi', 'nfp']) {
  if (!releases[k]?.length) releases[k] = (sched[k] || []).filter(d => d >= today).slice(0, 6);
}
if (Object.keys(releases).length) writeFileSync('releases.json', JSON.stringify(releases));
console.log(`done, ${failed} failed`);
if (failed > JOBS.length / 2) process.exit(1);
