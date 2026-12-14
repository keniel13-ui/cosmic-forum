'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const INDEX_PATH = path.join(__dirname, '..', 'index.html');

function loadHotfixFunctionsFromIndex() {
  const html = fs.readFileSync(INDEX_PATH, 'utf8');
  const extractFn = (name) => {
    const start = html.indexOf(`function ${name}(`);
    assert.notEqual(start, -1, `missing function ${name} in index.html`);
    let depth = 0;
    let inBody = false;
    for (let i = start; i < html.length; i += 1) {
      const ch = html[i];
      if (ch === '{') {
        depth += 1;
        inBody = true;
      } else if (ch === '}') {
        depth -= 1;
        if (inBody && depth === 0) {
          return html.slice(start, i + 1);
        }
      }
    }
    throw new Error(`unclosed function ${name}`);
  };

  const sandbox = {
    URL,
    Intl,
    Date,
    Number,
    String,
    Array,
    Math,
    makeGenericBreakdown: () => ({ anomaly: 'a', correlation: 'c', context: 'x' }),
    getSignalProvenance: () => 'Live RSS',
  };
  const code = [
    extractFn('escapeHtml'),
    extractFn('isPrivateSignalHost'),
    extractFn('sanitizeSignalUrl'),
    extractFn('parseSignalTimestamp'),
    extractFn('formatSignalTime'),
    extractFn('buildSignalCard'),
  ].join('\n\n');
  vm.runInNewContext(code, sandbox);
  return sandbox;
}

const AETHAR_1471_WILDCARD_HOSTS = [
  '127.0.0.1.foo.nip.io',
  '127-0-0-1.foo.nip.io',
  '7f000001.foo.nip.io',
  '169.254.169.254.foo.nip.io',
  '10.1.2.3.foo.sslip.io',
  'www-127-0-0-1.foo.nip.io',
];

test('Aethar 1471 regression: all 6 non-final-label wildcard DNS hosts are blocked and withheld in cards', () => {
  const fn = loadHotfixFunctionsFromIndex();
  for (const host of AETHAR_1471_WILDCARD_HOSTS) {
    const url = `http://${host}/admin`;
    assert.equal(fn.sanitizeSignalUrl(url), null, `sanitizeSignalUrl must block ${url}`);
    const cardHtml = fn.buildSignalCard(
      { source: 'Test', title: 'Loopback test', summary: 'x', link: url, timestamp: '2026-12-14T10:00:00Z' },
      0,
      'full'
    );
    assert.equal(cardHtml.includes('<a class="signal-link"'), false, `card must not render anchor for ${url}`);
    assert.equal(cardHtml.includes('Source link withheld (unsafe URL)'), true, `card must render withheld chip for ${url}`);
  }
});

test('all wildcard-DNS service domains blocked regardless of label position or trailing dot', () => {
  const fn = loadHotfixFunctionsFromIndex();
  const hosts = [
    'nip.io',
    'anything.nip.io',
    '127.0.0.1.nip.io',
    '127.0.0.1.foo.bar.nip.io.',
    'sslip.io',
    'a.b.sslip.io',
    'xip.io',
    '7f000001.xip.io',
    'demo.traefik.me',
    'sub.localtest.me',
    'sub.lvh.me',
    'sub.vcap.me',
  ];
  for (const h of hosts) {
    assert.equal(fn.sanitizeSignalUrl(`https://${h}/path`), null, `expected blocked: ${h}`);
  }
});

test('schemes, credentials, private literals, and valid public news URLs behave correctly', () => {
  const fn = loadHotfixFunctionsFromIndex();
  const blocked = [
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'https://user:pass@www.lemonde.fr/a',
    'http://127.0.0.1/admin',
    'http://2130706433/admin',
    'http://0x7f000001/admin',
    'http://169.254.169.254/latest/meta-data',
    'http://10.0.0.1/',
    'http://172.16.0.1/',
    'http://192.168.1.1/',
    'http://[::1]/admin',
    'http://[::ffff:127.0.0.1]/admin',
    'http://localhost:8080/',
    'https://printer.local/',
    'https://meta.internal/',
  ];
  for (const u of blocked) {
    assert.equal(fn.sanitizeSignalUrl(u), null, `expected blocked: ${u}`);
  }
  assert.equal(fn.sanitizeSignalUrl('https://www.lemonde.fr/en/valid-story'), 'https://www.lemonde.fr/en/valid-story');
  assert.equal(fn.sanitizeSignalUrl('https://feeds.bbci.co.uk/news/world'), 'https://feeds.bbci.co.uk/news/world');
});

test('missing, invalid, and literal "now" dates never stamp current time', () => {
  const fn = loadHotfixFunctionsFromIndex();
  for (const bad of ['', null, undefined, 'now', 'not-a-date', '1800-01-01']) {
    assert.equal(fn.parseSignalTimestamp(bad), null, `expected null for ${bad}`);
    assert.equal(fn.formatSignalTime(bad), 'Date not provided by source');
  }
  assert.equal(fn.parseSignalTimestamp('2026-12-14T10:00:00Z'), '2026-12-14T10:00:00.000Z');
  assert.notEqual(fn.formatSignalTime('2026-12-14T10:00:00Z'), 'Date not provided by source');
});
