// Gathers PCSO results with winner counts into model/draws.csv, for model/train.js.
//
// Source: the daily result pages of The Summit Express, a news site that republishes PCSO's
// results. PCSO's own site refuses automated requests. Winner counts for 3, 4 and 5 matches
// exist only from February 2026, when those prizes became shared pools.
//
//   node model/collect.js          download any pages not yet in tmp/pages, then rebuild the table
//   node model/collect.js --parse  rebuild the table from the pages already in tmp/pages
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const SITE = 'https://www.thesummitexpress.com';
const AGENT = 'Mozilla/5.0 (compatible; research-script)';
const PAUSE_MS = 1500; // one request at a time, slowly: it is someone else's small site
const FIRST_MONTH = '2026-02';
const CACHE = path.join(__dirname, '..', 'tmp', 'pages');
const GAMES = { '6/42': 42, '6/45': 45, '6/49': 49, '6/55': 55, '6/58': 58 };
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const get = async url => {
  const response = await fetch(url, { headers: { 'User-Agent': AGENT } });
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response.text();
};
const cacheName = url => `${url.split('thesummitexpress.com/')[1].replace(/[^a-z0-9]+/g, '-')}.gz`;

async function download() {
  fs.mkdirSync(CACHE, { recursive: true });
  const index = await get(`${SITE}/sitemap.xml`);
  const urls = new Set();
  for (const [, sitemap] of index.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    await sleep(PAUSE_MS);
    for (const [, url] of (await get(sitemap)).matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const month = url.match(/\.com\/(\d{4})\/(\d{2})\//);
      if (month && /lotto-result/i.test(url) && `${month[1]}-${month[2]}` >= FIRST_MONTH) urls.add(url);
    }
  }
  let saved = 0;
  for (const url of [...urls].sort()) {
    const file = path.join(CACHE, cacheName(url));
    if (fs.existsSync(file)) continue;
    await sleep(PAUSE_MS);
    fs.writeFileSync(file, zlib.gzipSync(await get(url)));
    saved++;
  }
  console.log(`${urls.size} result pages listed, ${saved} downloaded`);
}

const decode = text => text
  .replace(/<[^>]+>/g, '').replace(/&nbsp;|\u00a0/g, ' ').replace(/&#8369;/g, '₱').replace(/&amp;/g, '&').trim();
const amount = text => { const m = text.replace(/Php/i, '').match(/[\d,]+(?:\.\d+)?/); return m ? Number(m[0].replace(/,/g, '')) : null; };
// "9 / Php 122,222.22" -> [9, 122222.22]
const tier = text => {
  const m = text.match(/^\s*([\d,]+)\s*\/\s*(?:Php|PHP|P|₱)?\s*([\d,]+(?:\.\d+)?)/);
  return m ? [Number(m[1].replace(/,/g, '')), Number(m[2].replace(/,/g, ''))] : [null, null];
};
const dateIn = text => {
  const m = text.toLowerCase().match(/([a-z]+)-?\s*(\d{1,2}),?[-\s]+(\d{4})/);
  return m && MONTHS.includes(m[1]) ? `${m[3]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}` : null;
};

function parse() {
  const draws = new Map();
  for (const name of fs.readdirSync(CACHE).filter(n => n.endsWith('.gz')).sort()) {
    const page = zlib.gunzipSync(fs.readFileSync(path.join(CACHE, name))).toString('utf8');
    const pageDate = dateIn(name);
    for (const [table] of page.matchAll(/<table[\s\S]*?<\/table>/g)) {
      const rows = [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)]
        .map(([row]) => [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(([, cell]) => decode(cell)))
        .filter(cells => cells.length >= 2);
      if (!rows.length) continue;
      const game = Object.keys(GAMES).find(g => rows[0][0].includes(g));
      if (!game) continue;
      const date = dateIn(rows[0][1]) || pageDate;
      if (pageDate && date !== pageDate) continue; // a stale table left on a later day's page
      const draw = { game, date };
      for (const [label, value] of rows.slice(1)) {
        const low = label.toLowerCase();
        if (low.includes('combination') || low.includes('winning numbers')) draw.numbers = (value.match(/\d+/g) || []).map(Number).sort((a, b) => a - b);
        else if (low.includes('jackpot') && !low.includes('winner')) draw.jackpot = amount(value);
        else if (low.includes('winner')) draw.jackpotWinners = (value.match(/^\s*(\d+)/) || [])[1] ?? null;
        else if (/\b5\b/.test(low)) [draw.w5, draw.each5] = tier(value);
        else if (/\b4\b/.test(low)) [draw.w4, draw.each4] = tier(value);
        else if (/\b3\b/.test(low)) [draw.w3, draw.each3] = tier(value);
      }
      const n = draw.numbers || [];
      if (!date || n.length !== 6 || new Set(n).size !== 6 || n[0] < 1 || n[5] > GAMES[game]) continue; // not drawn yet, or unreadable
      draw.complete = [draw.w5, draw.w4, draw.w3].every(count => count != null);
      const key = `${game} ${date}`;
      if (!draws.has(key) || (draw.complete && !draws.get(key).complete)) draws.set(key, draw);
    }
  }
  const cell = value => (value == null ? '' : Number.isInteger(value) ? String(value) : String(value));
  const money = value => (value == null ? '' : Number.isInteger(value) ? `${value}.0` : String(value));
  const lines = [...draws.values()]
    .sort((a, b) => (a.game === b.game ? (a.date < b.date ? -1 : 1) : a.game < b.game ? -1 : 1))
    .map(d => [d.game, d.date, d.numbers.map(x => String(x).padStart(2, '0')).join('-'), money(d.jackpot), cell(d.jackpotWinners),
      cell(d.w5), money(d.each5), cell(d.w4), money(d.each4), cell(d.w3), money(d.each3)].join(','));
  fs.writeFileSync(path.join(__dirname, 'draws.csv'), `game,date,numbers,jackpot,jackpot_winners,winners_5,each_5,winners_4,each_4,winners_3,each_3\n${lines.join('\n')}\n`);
  console.log(`model/draws.csv: ${lines.length} draws, ${[...draws.values()].filter(d => d.complete).length} with all three winner counts`);
}

(async () => {
  if (!process.argv.includes('--parse')) await download();
  parse();
})().catch(error => { console.error(error.message); process.exit(1); });
