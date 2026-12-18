'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const INDEX_PATH = path.join(__dirname, '..', 'index.html');
const html = fs.readFileSync(INDEX_PATH, 'utf8');

function decodeEmbedded(varName) {
  const re = new RegExp(`let\\s+${varName}\\s*=\\s*decodeEmbeddedJson\\("([^"]+)"\\);`);
  const m = html.match(re);
  assert.ok(m, `missing embedded ${varName}`);
  return JSON.parse(Buffer.from(m[1], 'base64').toString('utf8'));
}

function decodeJsonParse(varName) {
  const re = new RegExp(`const\\s+${varName}\\s*=\\s*JSON\\.parse\\(`);
  const m = html.match(re);
  assert.ok(m, `missing JSON.parse ${varName}`);
  const start = m.index + m[0].length;
  assert.equal(html[start], '"', `expected opening quote for ${varName}`);
  let i = start + 1;
  while (i < html.length) {
    if (html[i] === '\\') { i += 2; continue; }
    if (html[i] === '"') { break; }
    i += 1;
  }
  assert.equal(html[i], '"', `unterminated string literal for ${varName}`);
  const rawStr = JSON.parse(html.slice(start, i + 1));
  return JSON.parse(rawStr);
}

function extractFunction(name) {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing function ${name}`);
  let depth = 0;
  let inBody = false;
  for (let i = start; i < html.length; i += 1) {
    const ch = html[i];
    if (ch === '{') { depth += 1; inBody = true; }
    else if (ch === '}') {
      depth -= 1;
      if (inBody && depth === 0) return html.slice(start, i + 1);
    }
  }
  throw new Error(`unclosed function ${name}`);
}

const ARCHIVE = decodeEmbedded('ARCHIVE');
const PILLARS = decodeEmbedded('PILLARS');
const PUB = decodeJsonParse('EMBEDDED_PUBLICATION');

const byId = (arr, id) => {
  const item = arr.find(x => String(x.id) === String(id));
  assert.ok(item, `missing entry ${id}`);
  return item;
};

test('Entry 017: Tigris-ink is Contested (not High-Confidence), historiography & Ibn al-Athir fixed', () => {
  const e017 = byId(ARCHIVE, '017');
  assert.ok(e017.tags.includes('contested'), '017 tags must include contested');
  assert.equal(e017.content.includes('The Tigris Ran Black with Ink <span class="truth-badge badge-highconf">'), false);
  assert.ok(e017.content.includes('badge-contested">🟡 Contested</span>'), '017 must badge Tigris-ink motif as Contested');
  assert.equal(e017.content.includes('Bar Hebraeus, writing in the same century, records that the Tigris'), false);
  assert.ok(e017.content.includes('al-Nahrawali'), '017 must name 16th-c. al-Nahrawali');
  assert.ok(e017.content.includes('Michal Biran'), '017 must cite Michal Biran (2019)');
  assert.ok(e017.content.includes('1160–1233'), '017 must accurately note Ibn al-Athir died in 1233');
  assert.ok(e017.content.indexOf('open-q-title') < e017.content.indexOf('open-q-item'), '017 open-q-title must precede first open-q-item');
});

test('Entry 001: BP-vs-BCE 2000-year swaps removed, Holliday 2023 citation accurate, YDIH consensus fixed', () => {
  const e001 = byId(ARCHIVE, '001');
  assert.equal(e001.content.includes('12,900 BCE'), false, '001 must not swap 12,900 BP into 12,900 BCE');
  assert.equal(e001.content.includes('11,500 BCE'), false, '001 must not swap 11,500 BP into 11,500 BCE');
  assert.ok(e001.content.includes('~10,900 BCE (~12,900 BP)'), '001 must label Younger Dryas ~10,900 BCE (~12,900 BP)');
  assert.ok(e001.content.includes('~9,500 BCE (~11,500 BP)') || e001.content.includes('pre-9,500 BCE (~11,500 BP)'), '001 must label MWP-1B boundary in BCE/BP consistently');
  assert.equal(e001.content.includes('contested by a minority of researchers'), false, '001 must not invert YDIH scholarly consensus');
  assert.equal(e001.content.includes('Holliday, V.T. et al. (2016)'), false, '001 must not carry wrong 2016 citation');
  assert.ok(e001.content.includes('Holliday, V.T. et al. (2023)'), '001 must cite verified Holliday et al. (2023)');
  assert.ok(e001.content.includes('104502'), '001 must include verified Earth-Science Reviews article 104502');
});

test('Entry 028: Discernment Map added, sequential parts, truth boundaries tightened, phantom 395 removed', () => {
  const e028 = byId(ARCHIVE, '028');
  assert.ok(e028.sections.includes('The Discernment Map'), '028 sections[] must list The Discernment Map');
  assert.ok(e028.content.includes('id="entry-sec-028-discernment"'), '028 content must include Discernment Map section');
  assert.ok(e028.content.includes('<span class="section-num">Part Nine</span>'), '028 must not skip Part Nine');
  assert.equal(e028.content.includes('395 sacred symbols'), false, '028 must not claim an unbacked symbol catalog');
  assert.equal(e028.content.includes('395-item'), false, '028 must not name the internal catalog count');
  assert.equal(e028.content.includes('395-symbol'), false, '028 must not name the internal catalog count');
  assert.equal(e028.content.includes('Lucky Swastika'), false, '028 must not misname the Boy Scouts Thanks Badge');
  assert.ok(e028.content.includes('Thanks Badge'), '028 must name the Boy Scouts Thanks Badge');
  assert.equal((e028.content.match(/Merkabah/g) || []).length, 0, 'duplicate Merkabah removed');
  assert.ok(e028.content.indexOf('open-q-title') < e028.content.indexOf('open-q-item'), '028 open-q-title must precede first open-q-item');
});

test('Entry 032: all three broken 404 NASA/ESA URLs replaced with verified 200 links', () => {
  const e032 = byId(ARCHIVE, '032');
  assert.equal(e032.content.includes('science-behind-the-discoveries/hubble-constant/'), false);
  assert.equal(e032.content.includes('Space_Science/Euclid_overview'), false);
  assert.equal(e032.content.includes('Space_Science/Planck"'), false);
  assert.ok(e032.content.includes('nasas-webb-hubble-telescopes-affirm-universes-expansion-rate-puzzle-persists/'));
  assert.ok(e032.content.includes('https://www.esa.int/missions/about-us/directorates/science/euclid'));
  assert.ok(e032.content.includes('https://sci.esa.int/web/planck'));
  assert.ok(e032.content.indexOf('open-q-title') < e032.content.indexOf('open-q-item'), '032 open-q-title must precede first open-q-item');
});

test('Work-order six pillars deepened with dates, Hard Evidence First, Modern Bridge, and concrete sources', () => {
  const expected = {
    'entertainment-001': ['334 U.S. 131', 'August 7, 2020', 'SAG-AFTRA', 'Modern Bridge'],
    'nature-001': ['Rodell', 'Ostrom', 'Terra Preta', 'Modern Bridge'],
    'deeptime-001': ['Patterson (1956)', 'Alvarez', 'Nunn', 'Modern Bridge'],
    'education-001': ['10.7 million acres', '523(a)(8)', '28%', 'Modern Bridge'],
    'math-001': ['Eleanor Robson', 'Brahmagupta', 'khipu', 'Modern Bridge'],
    'philosophy-001': ['Layer Two', 'Ibn Khaldun', '1656', 'Modern Bridge'],
  };
  for (const [id, needles] of Object.entries(expected)) {
    const p = byId(PILLARS, id);
    assert.equal(p.lastUpdated, '2026-12-18', `${id} lastUpdated must be 2026-12-18`);
    assert.ok(p.content.includes('id="entry-sec-hard-evidence-first"'), `${id} must have Hard Evidence First section`);
    assert.ok(p.content.includes('The Discernment Map'), `${id} must have Discernment Map`);
    for (const needle of needles) {
      assert.ok(p.content.includes(needle), `${id} missing expected anchor: ${needle}`);
    }
  }
});

test('getEntryEra() fixes Ancient world filter (returns real ancient entries instead of 0)', () => {
  const sandbox = {};
  vm.runInNewContext(extractFunction('getEntryEra'), sandbox);
  const counts = { ancient: 0, classical: 0, modern: 0, threads: 0 };
  for (const entry of ARCHIVE) {
    const era = sandbox.getEntryEra(entry);
    counts[era] = (counts[era] || 0) + 1;
  }
  assert.ok(counts.ancient >= 14, `expected >= 14 ancient entries, got ${counts.ancient}`);
  assert.ok(counts.classical >= 8, `expected >= 8 classical entries, got ${counts.classical}`);
  assert.ok(counts.modern >= 20, `expected >= 20 modern entries, got ${counts.modern}`);
  assert.equal(counts.threads, 5, 'expected exactly 5 threads');
  assert.equal(counts.ancient + counts.classical + counts.modern + counts.threads, ARCHIVE.length);
  assert.equal(sandbox.getEntryEra(byId(ARCHIVE, '001')), 'ancient');
  assert.equal(sandbox.getEntryEra(byId(ARCHIVE, '002')), 'ancient');
  assert.equal(sandbox.getEntryEra(byId(ARCHIVE, '017')), 'classical');
  assert.equal(sandbox.getEntryEra(byId(ARCHIVE, '029')), 'modern');
  assert.equal(sandbox.getEntryEra(byId(ARCHIVE, 'T005')), 'threads');
});

test('Live mechanics: chapterContentCache defined, Thread 005 on page-threads, dead URLs removed, no canned RSS breakdown', () => {
  assert.ok(html.includes('const chapterContentCache = new Map();'), 'chapterContentCache must be defined');
  assert.ok(html.includes("onclick=\"showPage('entry','T005')\""), 'Thread 005 card must appear on page-threads');
  assert.equal(html.includes('feeds.reuters.com/Reuters/worldNews'), false, 'dead Reuters RSS must be removed');
  assert.equal(html.includes('wionews.com/rss/world'), false, 'blocked WION RSS must be removed');
  assert.equal(html.includes('ftc.gov/business-guidance/resources/complying-take-it-down-act'), false, '404 FTC URL must be replaced');
  assert.equal(html.includes('caisi-signs-agreements-regarding-frontier-ai-national-security-testing'), false, '404 NIST URL must be replaced');
  assert.equal(PUB.siteReviewDate, '2026-12-18', 'siteReviewDate must be updated to 2026-12-18');
  assert.equal(PUB.revisionLedger[0].date, '2026-12-18', 'newest revisionLedger entry must be 2026-12-18');
  assert.equal(PUB.revisionLedger[0].summary.includes('395'), false, 'public ledger must not name the internal catalog count');

  // Verify buildSignalCard omits canned breakdown on live RSS items without authored breakdown
  const sandbox = {
    URL, Intl, Date, Number, String, Array, Math,
    makeGenericBreakdown: (it) => it.breakdown || { anomaly: 'canned', correlation: 'canned', context: 'canned' },
    getSignalProvenance: () => 'Live RSS',
  };
  vm.runInNewContext([
    extractFunction('escapeHtml'),
    extractFunction('isPrivateSignalHost'),
    extractFunction('sanitizeSignalUrl'),
    extractFunction('parseSignalTimestamp'),
    extractFunction('formatSignalTime'),
    extractFunction('buildSignalCard'),
  ].join('\n\n'), sandbox);

  const liveNoBreakdown = sandbox.buildSignalCard(
    { source: 'BBC World', title: 'Live Story', summary: 'Summary', link: 'https://www.bbc.com/news/world', timestamp: '2026-12-18T12:00:00Z' },
    0,
    'full'
  );
  assert.equal(liveNoBreakdown.includes('Open breakdown'), false, 'live RSS item without authored breakdown must not show canned breakdown button');

  const authoredCard = sandbox.buildSignalCard(
    { source: 'BBC World', title: 'Authored Story', summary: 'Summary', link: 'https://www.bbc.com/news/world', timestamp: '2026-12-18T12:00:00Z', breakdown: { anomaly: 'Real note', correlation: 'Real corr', context: 'Real ctx' } },
    1,
    'full'
  );
  assert.ok(authoredCard.includes('Open breakdown'), 'item WITH authored breakdown must keep Open breakdown button');
  assert.ok(authoredCard.includes('Real note'), 'authored breakdown text must render');
});
