import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const script = readFileSync('scripts/rare-tracker/rare-tracker.user.js', 'utf8');
const origin = 'https://aqwwiki.wikidot.com';
const marker = name => `<img src="https://aqwwiki.wdfiles.com/local--files/image-tags/${name}.png">`;
const detail = (value = 'Rare Rarity', icon = 'aclarge', trail = 'armors') => `
  <div id="breadcrumbs"><a href="/main">Wiki</a> » <a href="/items">Items</a> »
    ${trail.split('/').map(slug => `<a href="/${slug}">${slug}</a> » `).join('')}Example</div>
  <div id="page-content">${marker(icon)}
  <p><strong>Location:</strong> Town<br><strong>Price:</strong> Quest<br>
  <strong>Rarity:</strong> ${value}<br><strong>Description:</strong> Example</p>
  <a href="/other">Related</a>${marker('raresmall')}</div>`;
const row = url => `<a href="/${url}">${url}</a>${marker('acsmall')}<br>`;
const listing = (rows, more = row('blade'), third = '') => `<div id="page-content"><div class="yui-navset">
  <ul class="yui-nav"><li><a><em>12/23/26</em></a></li><li><a><em>12/24/26</em></a></li>
  ${third && '<li><a><em>12/25/26</em></a></li>'}</ul>
  <div class="yui-content"><div id="first"><strong>Armors</strong><br>
  ${rows}<strong>NPCs</strong>${row('npc')}</div>
  <div id="second" style="display:none"><strong>Swords</strong>${more}</div>
  ${third && `<div id="third" hidden><strong>Armors</strong>${third}</div>`}
  </div></div></div>`;
let browser;
before(async () => {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
});
after(() => browser?.close());

async function open(t, path, html, replies = {}, automatic = false, context) {
  const page = await (context || browser).newPage();
  t.after(() => page.close());
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  // Fake time doesn't advance browser lock callbacks. Use uncontended locks for
  // single-page fixtures and real Web Locks and wall time in shared contexts.
  if (!context) await page.addInitScript(() => {
    Object.defineProperty(navigator, 'locks', { value: {
      request: async (name, callback) => callback()
    } });
  });
  await page.route('**/*', route => route.request().isNavigationRequest()
    ? route.fulfill({ contentType: 'text/html', body: html })
    : route.abort());
  await page.goto(origin + path);
  if (!context) await page.clock.install();
  await mockLookups(page, replies);
  if (automatic) await page.evaluate(() => localStorage.setItem('aqw-rare-tracker:v1:auto', 'true'));
  await page.evaluate(() => {
    window.storageCalls = [];
    for (const method of ['getItem', 'setItem']) {
      const original = Storage.prototype[method];
      Storage.prototype[method] = function (...args) {
        storageCalls.push(method);
        return original.apply(this, args);
      };
    }
  });
  await page.addScriptTag({ content: script });
  return page;
}

async function mockLookups(page, replies) {
  await page.evaluate(replies => {
    window.calls = [];
    window.fetch = async (url, opts) => {
      calls.push([url, Date.now()]);
      const reply = replies[url];
      if (reply === 'timeout') return new Promise((_, reject) =>
        opts.signal.addEventListener('abort', () => reject(new Error('timeout'))));
      if (reply === 'fail') throw new Error('offline');
      const response = new Response(null, {
        status: typeof reply === 'number' ? reply : reply?.status ?? 200,
        headers: { 'Content-Type': 'text/html', ...reply?.headers }
      });
      response.text = async () => reply;
      return response;
    };
  }, replies);
}

async function reloadTracker(page, replies = {}) {
  await page.reload();
  await mockLookups(page, replies);
  await page.addScriptTag({ content: script });
}
const calls = page => page.evaluate(() => calls.map(([url]) => url));
const count = page => page.locator('.aqw-going-rare').count();

async function sharedPages(t) {
  const context = await browser.newContext();
  t.after(() => context.close());
  return (path, html, replies) => open(t, path, html, replies, false, context);
}

async function holdRequest(p) {
  await p.evaluate(() => {
    const original = window.fetch;
    window.fetch = async (...args) => {
      const response = await original(...args);
      await new Promise(resolve => { window.release = resolve; });
      return response;
    };
  });
  await scan(p);
  await p.waitForFunction(() => !!window.release);
}

test('real browser tabs share an in-flight request and pace different items together', async t => {
  const tab = await sharedPages(t);
  const a = await tab('/new-releases', listing(row('shared'), ''), { '/shared': detail() });
  const b = await tab('/new-releases', listing(row('shared') + row('next'), ''), { '/next': detail() });
  await holdRequest(a);
  await scan(b);
  await b.waitForFunction(async () => (await navigator.locks.query()).pending.some(l => l.name.endsWith(':queue')));
  assert.deepEqual(await calls(b), []);
  await a.evaluate(() => release());
  await b.waitForFunction(() => document.querySelector('.aqw-checked').textContent.includes('2/2'));
  assert.deepEqual(await calls(a), ['/shared']);
  assert.deepEqual(await calls(b), ['/next']);
  assert.ok(await b.evaluate(() => calls[0][1]) - await a.evaluate(() => calls[0][1]) >= 2000);
  assert.equal(await count(b), 2);
});

test('late listing response cannot overwrite newer retirement evidence from a detail visit', async t => {
  const tab = await sharedPages(t);
  const a = await tab('/new-releases', listing(row('armor'), ''), { '/armor': detail() });
  await holdRequest(a);
  const b = await tab('/armor', detail('Rare Rarity', 'rarelarge'));
  await b.waitForFunction(() => localStorage.getItem('aqw-rare-tracker:v1:item:/armor'));
  await a.evaluate(() => release());
  await a.evaluate(() => navigator.locks.request('aqw-rare-tracker:v1:queue', () => {}));
  assert.equal(await a.evaluate(() => JSON.parse(localStorage.getItem('aqw-rare-tracker:v1:item:/armor')).state), 'retired');
  assert.equal(await count(a), 0);
});

test('cancelling a manual scan while waiting on another browser tab prevents its request', async t => {
  const tab = await sharedPages(t);
  const a = await tab('/new-releases', listing(row('first-item'), ''), { '/first-item': detail() });
  const b = await tab('/new-releases', listing(row('next'), ''));
  await holdRequest(a);
  await scan(b);
  await b.getByRole('button', { name: 'Cancel scan' }).click();
  await a.evaluate(() => release());
  await b.evaluate(() => navigator.locks.request('aqw-rare-tracker:v1:queue', () => {}));
  assert.deepEqual(await calls(b), []);
  assert.deepEqual(await markers(b), ['']);
});

test('blocked shared pacing storage stops scans before fetch', async t => {
  const p = await open(t, '/new-releases', listing(row('a'), ''));
  await p.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Storage blocked', 'SecurityError'); };
  });
  await scan(p);
  await p.clock.runFor(5000);
  assert.deepEqual(await calls(p), []);
  assert.match(await p.locator('.aqw-activity').innerText(), /local storage/);
  assert.ok(await p.getByRole('button', { name: 'Check this tab' }).isDisabled());
});

test('a late short Retry-After preserves a longer shared cooldown and stops queued tabs', async t => {
  const tab = await sharedPages(t);
  const a = await tab('/new-releases', listing(row('limited'), ''),
    { '/limited': { status: 429, headers: { 'Retry-After': '60' } } });
  const b = await tab('/new-releases', listing(row('other'), ''));
  await holdRequest(a);
  await scan(b);
  const deadline = await b.evaluate(() => {
    const until = Date.now() + 900000;
    localStorage.setItem('aqw-rare-tracker:v1:resume', String(until));
    return until;
  });
  await a.evaluate(() => release());
  await a.waitForFunction(() => localStorage.getItem('aqw-rare-tracker:v1:item:/limited'));
  assert.equal(await a.evaluate(() => Number(localStorage.getItem('aqw-rare-tracker:v1:resume'))), deadline);
  assert.equal(await a.evaluate(() => JSON.parse(localStorage.getItem('aqw-rare-tracker:v1:item:/limited')).retryAt), deadline);
  await b.waitForFunction(() => document.querySelector('.aqw-activity').textContent.includes('stopped'));
  assert.deepEqual(await calls(b), []);
});

test('fetched pages use the same breadcrumb and catalog checks as direct visits', async t => {
  const p = await open(t, '/new-releases', listing(row('a') + row('swords') + row('good'), ''), {
    '/a': detail(undefined, undefined, 'unsupported'), '/swords': detail(),
    '/good': detail(undefined, undefined, 'weapons/swords')
  });
  await scan(p);
  await p.clock.runFor(4500);
  assert.equal(await count(p), 1);
  assert.match(await p.locator('.aqw-summary').innerText(), /1 Going Rare · 3\/3 checked · 2 unknown/);
});

test('automatic scans stop after one pass, expire stale badges and still allow manual checks', async t => {
  const p = await open(t, '/new-releases', listing(row('a'), ''), { '/a': detail() }, true);
  await p.clock.runFor(2000);
  assert.equal(await count(p), 1);
  await p.clock.fastForward(3700000);
  assert.equal(await count(p), 0);
  assert.deepEqual(await calls(p), ['/a']);
  await scan(p);
  assert.deepEqual(await calls(p), ['/a', '/a']);
  await p.clock.fastForward(3700000);
  await reloadTracker(p, { '/a': detail() });
  assert.deepEqual(await calls(p), ['/a']);
});

test('full caches do not force unrelated item reads on listing or detail startup', async t => {
  const tab = await sharedPages(t);
  const seed = await tab('/armors', '<div></div>');
  await seed.evaluate(() => {
    const entry = JSON.stringify({ state: 'other', time: Date.now() });
    for (let i = 0; i < 10000; i++) localStorage.setItem('aqw-rare-tracker:v1:item:/item-' + i, entry);
  });
  const p = await tab('/new-releases', listing(row('item-42'), ''));
  assert.deepEqual(await markers(p), [complete]);
  const d = await tab('/item-42', detail());
  await p.waitForSelector('.aqw-going-rare');
  for (const page of [p, d]) {
    assert.ok(await page.evaluate(() => storageCalls.filter(method => method === 'getItem').length < 20));
  }
});

test('unrelated storage events skip layout and relevant events batch into one update', async t => {
  const p = await open(t, '/new-releases', listing(row('a') + row('b'), ''));
  await p.clock.runFor(100);
  await p.evaluate(() => {
    window.layouts = 0;
    const getRects = first.getClientRects.bind(first);
    first.getClientRects = () => { layouts++; return getRects(); };
    for (let i = 0; i < 100; i++) {
      dispatchEvent(new StorageEvent('storage', { key: 'unrelated' }));
      dispatchEvent(new StorageEvent('storage', { key: 'aqw-rare-tracker:v1:item:/unlisted' }));
    }
  });
  await p.clock.runFor(61000);
  assert.equal(await p.evaluate(() => layouts), 0);
  await p.evaluate(() => {
    for (const url of ['/a', '/b']) {
      const key = 'aqw-rare-tracker:v1:item:' + url;
      localStorage.setItem(key, JSON.stringify({ state: 'other', time: Date.now() }));
      dispatchEvent(new StorageEvent('storage', { key }));
    }
  });
  await p.clock.runFor(100);
  assert.equal(await p.evaluate(() => layouts), 1);
  assert.deepEqual(await markers(p), [complete]);
});

test('catalogs exit before storage, styles or scans even with automatic checks enabled', async t => {
  for (const path of ['/armors', '/sort-by-rare-armors', '/swords/', '/other-catalog']) {
    const parent = path === '/swords/' ? '<a href="/weapons">Weapons</a>' : '';
    const html = `<div id="breadcrumbs"><a href="/items">Items</a>${parent}</div>
      <div id="page-content"><strong>Armors</strong>${row('blade').repeat(1000)}
      <strong>Location:</strong>Town</div>`;
    const p = await open(t, path, html, {}, true);
    assert.deepEqual(await p.evaluate(() => storageCalls), []);
    assert.equal(await p.locator('style, [data-rare-tracker], .aqw-tracker, .aqw-going-rare').count(), 0);
    assert.deepEqual(await calls(p), []);
    await p.close();
  }
});

test('catalog routes override item-like breadcrumbs and content', async t => {
  for (const path of ['/grounds', '/battle-pets', '/floor-items', '/sort-by-rare-swords']) {
    const p = await open(t, path, detail(), {}, true);
    assert.deepEqual(await p.evaluate(() => storageCalls), []);
    assert.equal(await count(p), 0);
    await p.close();
  }
});

test('verified item trails work even when the fields appear late', async t => {
  const trails = [
    'armors', 'capes-back-items', 'helmets-hoods', 'misc-items', 'pets', 'pets/battle-pets',
    'housing/houses', 'housing/floor-items', 'housing/wall-items', 'misc-items/grounds',
    'misc-items/use-items', 'weapons/axes', 'weapons/daggers', 'weapons/gauntlets',
    'weapons/maces', 'weapons/polearms', 'weapons/staffs', 'weapons/swords',
    'classes', 'enhancements', 'necklaces', 'weapons/bows', 'weapons/guns',
    'weapons/handguns', 'weapons/rifles', 'weapons/wands', 'weapons/whips'
  ];
  const p = await open(t, '/example', '<div></div>');
  for (const trail of trails) {
    await p.setContent(detail(undefined, undefined, trail).replace('<p>', '<span></span>'.repeat(150) + '<p>'));
    await p.addScriptTag({ content: script });
    assert.equal(await count(p), 1, trail);
  }
  assert.deepEqual(await calls(p), []);
});

test('unsupported breadcrumbs and incomplete item templates exit before storage', async t => {
  for (const html of [detail(undefined, undefined, 'weapons'), detail(undefined, undefined, 'pets/axes'),
    detail().replace('Rarity:', 'Notes:'), detail().replace('Price:', 'Cost:')]) {
    const p = await open(t, '/example', html);
    assert.deepEqual(await p.evaluate(() => storageCalls), []);
    assert.equal(await count(p), 0);
    await p.close();
  }
});

test('New Releases counts missing rarity as unknown and still checks late fields', async t => {
  const p = await open(t, '/new-releases/', listing(row('a') + row('b')), {
    '/a': detail().replace('Rarity:', 'Notes:'),
    '/b': detail().replace('<p>', '<span></span>'.repeat(150) + '<p>')
  });
  await scan(p);
  await p.clock.runFor(2200);
  assert.equal(await count(p), 1);
  assert.match(await p.locator('#first .aqw-summary').innerText(), /1 Going Rare · 2\/2 checked · 1 unknown/);
});

test('both filters hide everything before Items and restore the full date when cleared', async t => {
  const intro = '<p><strong>Change Log:</strong></p><ul><li>Double Gold</li></ul>' +
    '<strong>Character Page Badges</strong><br><a href="/charpage:801">Badge</a>' + marker('acsmall') +
    '<p><strong>Shops</strong><br><a href="/shop">Shop</a> <em>Updated</em></p>' +
    '<p><span><strong>Items</strong></span></p><strong>Armors</strong>';
  const html = listing(row('rare') + '<p><strong>Misc. Items</strong><br>' + row('missing') + '</p>')
    .replace('<strong>Armors</strong>', intro);
  const p = await open(t, '/new-releases', html, { '/rare': detail(), '/missing': detail('') });
  await scan(p);
  await p.clock.runFor(2200);
  const headings = () => p.locator('#first strong:visible').allTextContents();
  const original = await headings();
  for (const [kind, category] of [['matches', 'Armors'], ['unknown', 'Misc. Items']]) {
    await p.locator('#first .aqw-' + kind).click();
    assert.deepEqual(await headings(), ['Items', category]);
    assert.equal(await p.locator('#first a:visible').count(), 1);
    assert.equal(await p.locator('#first img:visible').count(), 1);
    assert.ok(await p.locator('#first ul').isHidden());
    assert.ok(await p.locator('#first .aqw-actions').isVisible());
  }
  await p.locator('#first .aqw-unknown').click();
  assert.deepEqual(await headings(), original);
  assert.ok(await p.locator('#first ul').isVisible());
  assert.ok(await p.locator('#first em').isVisible());
  assert.deepEqual(await calls(p), ['/rare', '/missing']);
});

test('counts filter original Wiki rows by date while scans continue and restore them on Escape', async t => {
  const p = await open(t, '/new-releases', listing(
    row('missing') + row('rare') + row('rare#duplicate') + row('unclear') +
    '<p><a name="space"></a></p><strong>Swords</strong><br>' +
    '<a href="/ordinary">ordinary</a> ' + marker('acsmall') + ' <em>Updated</em><br>' +
    '<a href="/retired">retired</a>' + marker('raresmall'),
    row('second-only') + row('missing')
  ), {
    '/missing': detail().replace('Rarity:', 'Notes:'), '/rare': detail(),
    '/unclear': detail('Unclear'), '/ordinary': detail('Common Rarity')
  });
  const unknown = p.locator('#first .aqw-unknown');
  const rare = p.locator('#first .aqw-matches');
  const visible = () => p.locator('#first a[href]:visible').allTextContents();
  const original = await visible();
  await unknown.click();
  assert.deepEqual(await visible(), []);
  assert.deepEqual(await calls(p), []);
  await scan(p);
  await p.clock.runFor(6500);
  assert.deepEqual(await visible(), ['missing', 'unclear']);
  assert.deepEqual(await p.locator('#first .aqw-reason').allTextContents(),
    [' — Rarity field missing.', ' — Rarity value not recognized.']);
  assert.equal(await p.locator('#first .aqw-going-rare:visible').count(), 0);
  assert.equal(await p.locator('#first strong:visible').count(), 1);
  assert.ok(await p.locator('#first em').isHidden());
  assert.ok(await p.locator('#first img[src$="raresmall.png"]').isHidden());
  assert.equal(await p.locator('#first img:visible').count(), 2);
  await rare.click();
  assert.equal(await unknown.getAttribute('aria-pressed'), 'false');
  assert.equal(await rare.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await visible(), ['rare', 'rare#duplicate']);
  assert.equal(await p.locator('#first .aqw-going-rare:visible').count(), 2);
  assert.equal(await p.locator('#first .aqw-reason').count(), 0);
  await p.locator('#first a[href="/rare"]').press('Escape');
  assert.deepEqual(await visible(), original);
  assert.ok(await p.locator('#first em').isVisible());
  assert.ok(await p.locator('#first img[src$="raresmall.png"]').isVisible());
  assert.ok(await rare.evaluate(el => el === document.activeElement));
  assert.deepEqual(await calls(p), ['/missing', '/rare', '/unclear', '/ordinary']);
  await reloadTracker(p);
  await unknown.press('Enter');
  assert.match(await p.locator('#first .aqw-reason').first().innerText(), /Rarity field missing/);
  await switchDate(p, true);
  assert.ok(await p.locator('#second a[href="/second-only"]').isVisible());
  await p.locator('#second .aqw-unknown').click();
  assert.deepEqual(await p.locator('#second a:visible').allTextContents(), ['missing']);
  await switchDate(p, false);
  assert.deepEqual(await visible(), ['missing', 'unclear']);
  await unknown.click();
  assert.deepEqual(await visible(), original);
  assert.deepEqual(await calls(p), []);
});

test('inline unknown reasons distinguish failed requests, timeouts and server restrictions', async t => {
  const p = await open(t, '/new-releases', listing(row('offline') + row('slow') + row('gone') + row('limited')),
    { '/offline': 'fail', '/slow': 'timeout', '/gone': 404, '/limited': 429 });
  await scan(p);
  await p.clock.runFor(16000);
  await p.locator('#first .aqw-unknown').click();
  const entries = await p.locator('#first .aqw-reason').allTextContents();
  assert.equal(entries.length, 4);
  assert.match(entries[0], /Could not load/);
  assert.match(entries[1], /timed out/);
  assert.match(entries[2], /HTTP 404/);
  assert.match(entries[3], /HTTP 429/);
});

test('nested item pages with multiple locations still cache their own result', async t => {
  const html = detail(undefined, undefined, 'weapons/swords').replace('Location:', 'Locations:');
  const p = await open(t, '/example-sword', html);
  assert.equal(await count(p), 1);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('aqw-rare-tracker:v1:item:/example-sword')).state), 'candidate');
  assert.deepEqual(await calls(p), []);
});

test('detail badge follows AC, tolerates related icons, and needs no lookup', async t => {
  const p = await open(t, '/armor', detail(' Rare&nbsp; Rarity '));
  await p.addScriptTag({ content: script });
  assert.equal(await p.locator('img + .aqw-large').count(), 1);
  await p.locator('.aqw-large').focus();
  assert.ok(await p.locator('.aqw-large span').isVisible());
  assert.deepEqual(await calls(p), []);
});

test('retired, ambiguous, non-item and non-exact values stay unmarked', async t => {
  for (const html of [detail('Rare Rarity', 'rarelarge'), detail('Artifact Rarity'),
    detail('Pseudo-Rare Rarity'), detail(''), detail('Rare Rarity<br><strong>Rarity:</strong> Rare Rarity'),
    detail().replace('/items', '/quests'), detail() + '<div class="page-tags"><a href="/system:page-tags/tag/rare#pages">rare</a></div>']) {
    const p = await open(t, '/armor', html);
    assert.equal(await count(p), 0);
    await p.close();
  }
});

test('visible rows deduplicate, preserve official icons, pace requests and reuse cache', async t => {
  const p = await open(t, '/new-releases', listing(row('a') + row('a#part') +
    '<a href="/old">old</a>' + marker('raresmall') + '<br>' + row('b'), ''),
    { '/a': detail(), '/b': detail('Rare Rarity', 'rarelarge') }, true);
  await p.waitForSelector('.aqw-going-rare');
  assert.equal(await count(p), 2);
  assert.deepEqual(await calls(p), ['/a']);
  await p.clock.runFor(2100);
  assert.deepEqual(await calls(p), ['/a','/b']);
  assert.ok(await p.evaluate(() => calls[1][1] - calls[0][1] >= 2000));
  assert.equal(await count(p), 2);
  await p.reload();
  await p.addScriptTag({ content: script });
  assert.equal(await count(p), 2);
  await p.clock.fastForward(3601000);
  assert.equal(await count(p), 0);
});

test('500 legacy results plus new checks survive reload without any automatic requests', async t => {
  const slugs = Array.from({ length: 500 }, (_, i) => 'cached-' + i);
  const p = await open(t, '/new-releases', listing(
    slugs.slice(0, 250).map(row).join('') + row('new-a'),
    slugs.slice(250).map(row).join('') + row('new-b')
  ));
  await p.evaluate(slugs => {
    const time = Date.now();
    localStorage.setItem('aqw-rare-tracker:v1', JSON.stringify(Object.fromEntries(
      slugs.map(s => ['/' + s, { state: 'other', time }])
    )));
    localStorage.setItem('aqw-rare-tracker:v1:auto', 'true');
  }, slugs);
  await reloadTracker(p, { '/new-a': detail(), '/new-b': detail('Unclear') });
  await p.clock.runFor(4500);
  assert.deepEqual(await calls(p), ['/new-a', '/new-b']);
  assert.deepEqual(await markers(p), [complete, complete]);
  assert.equal(await p.evaluate(() => localStorage.getItem('aqw-rare-tracker:v1')), null);
  await reloadTracker(p);
  await p.clock.runFor(10000);
  assert.deepEqual(await calls(p), []);
  assert.deepEqual(await markers(p), [complete, complete]);
  assert.match(await p.locator('#second .aqw-summary').textContent(), /251\/251 checked · 1 unknown/);
});

test('persistent cache removes expired results then evicts the oldest above 10,000', async t => {
  const p = await open(t, '/new-releases', listing(row('new') + row('next'), ''),
    { '/new': detail(), '/next': detail() });
  await p.evaluate(() => {
    const prefix = 'aqw-rare-tracker:v1:item:/';
    const time = Date.now();
    const value = JSON.stringify({ state: 'other', time });
    for (let i = 0; i < 9998; i++) localStorage.setItem(prefix + i, value);
    localStorage.setItem(prefix + 'oldest', JSON.stringify({ state: 'other', time: time - 60000 }));
    localStorage.setItem(prefix + 'expired', JSON.stringify({ state: 'candidate', time: time - 3600000 }));
  });
  await reloadTracker(p, { '/new': detail(), '/next': detail() });
  const stored = () => p.evaluate(() => {
    const prefix = 'aqw-rare-tracker:v1:item:/';
    const keys = Object.keys(localStorage).filter(k => k.startsWith(prefix));
    return [keys.length, ...['expired', 'oldest', 'new', 'next'].map(s => keys.includes(prefix + s))];
  });
  await scan(p);
  assert.deepEqual(await stored(), [10000, false, true, true, false]);
  await p.clock.runFor(2500);
  assert.deepEqual(await stored(), [10000, false, false, true, true]);
});

test('missing and ambiguous rarity stay checked and unknown across reloads for six hours', async t => {
  const p = await open(t, '/new-releases', listing(row('missing') + row('ambiguous') + row('known'), row('missing')), {
    '/missing': detail().replace('Rarity:', 'Notes:'),
    '/ambiguous': detail('Unclear'),
    '/known': detail()
  });
  await scan(p);
  await p.clock.runFor(4500);
  const summary = () => p.locator('#first .aqw-summary').innerText();
  const before = await summary();
  assert.match(before, /1 Going Rare · 3\/3 checked · 2 unknown/);
  await p.evaluate(() => localStorage.setItem('aqw-rare-tracker:v1:auto', 'true'));
  await reloadTracker(p);
  await p.clock.runFor(2500);
  assert.equal(await summary(), before);
  assert.deepEqual(await markers(p), [complete, complete]);
  assert.equal(await count(p), 1);
  assert.deepEqual(await calls(p), []);
  await p.locator('#first button', { hasText: 'Disable automatic checks' }).click();
  await p.clock.fastForward(359 * 60000);
  await reloadTracker(p);
  assert.match(await summary(), /0 Going Rare · 2\/3 checked · 2 unknown/);
  await p.clock.fastForward(60000);
  await reloadTracker(p);
  assert.match(await summary(), /0\/3 checked · 0 unknown/);
});

test('network errors and timeouts survive reload for five minutes', async t => {
  const p = await open(t, '/new-releases', listing(row('offline') + row('slow')),
    { '/offline': 'fail', '/slow': 'timeout' });
  await scan(p);
  await p.clock.runFor(13000);
  await p.clock.fastForward(4 * 60000);
  await reloadTracker(p);
  assert.match(await p.locator('#first .aqw-summary').innerText(), /2\/2 checked · 2 unknown/);
  await p.getByRole('button', { name: 'Refresh' }).click();
  assert.deepEqual(await calls(p), []);
  await p.clock.fastForward(60000);
  await reloadTracker(p, { '/offline': detail(), '/slow': detail() });
  await scan(p);
  await p.clock.runFor(2200);
  assert.deepEqual(await calls(p), ['/offline', '/slow']);
  assert.equal(await count(p), 2);
});

test('a throttled unknown expires with the server cooldown across reloads', async t => {
  const p = await open(t, '/new-releases', listing(row('limited')),
    { '/limited': { status: 429, headers: { 'Retry-After': '600' } } });
  await scan(p);
  await p.clock.fastForward(9 * 60000);
  await reloadTracker(p);
  assert.match(await p.locator('#first [role=status]').innerText(), /1\/1 checked · 1 unknown.*Requests stopped/s);
  await p.clock.fastForward(61000);
  await reloadTracker(p);
  assert.match(await p.locator('#first .aqw-summary').innerText(), /0\/1 checked · 0 unknown/);
  assert.ok(await p.getByRole('button', { name: 'Check this tab' }).isEnabled());
});

test('switching dates keeps automatic work queued and reports timeouts', async t => {
  const p = await open(t, '/new-releases', listing(row('a') + row('b')),
    { '/a': detail(), '/blade': 'timeout', '/b': detail() }, true);
  await p.waitForSelector('.aqw-going-rare');
  await p.evaluate(() => { first.hidden = true; second.style.display = ''; });
  await p.locator('#second a').focus();
  await p.clock.runFor(12500);
  assert.deepEqual(await calls(p), ['/a', '/blade', '/b']);
  assert.deepEqual(await markers(p), [complete, complete]);
  assert.match(await p.locator('#second [role=status]').innerText(), /1 unknown/);
});

test('offline response stays unknown, throttling stops the remaining queue', async t => {
  const p = await open(t, '/new-releases', listing(row('a') + row('b') + row('c'), row('b')),
    { '/a': 'fail', '/b': 429, '/c': detail() }, true);
  await p.waitForFunction(() => calls.length > 0);
  await p.clock.runFor(6000);
  assert.deepEqual(await calls(p), ['/a', '/b']);
  assert.equal(await count(p), 0);
  assert.match(await p.locator('#first [role=status]').innerText(), /2\/3 checked · 2 unknown.*Requests stopped/s);
});

test('manual scan covers offscreen rows while automatic checks remain off', async t => {
  const p = await open(t, '/new-releases', listing('<div style="height:1500px"></div>' + row('a')),
    { '/a': detail() });
  assert.deepEqual(await calls(p), []);
  await scan(p);
  await p.waitForFunction(() => calls.length === 1);
  assert.deepEqual(await calls(p), ['/a']);
  assert.equal(await count(p), 1);
  assert.match(await p.locator('#first [role=status]').innerText(), /1 Going Rare.*1\/1 checked/s);
  assert.ok(await p.getByRole('button', { name: 'Enable automatic checks' }).isVisible());
  assert.deepEqual(await markers(p), [complete, '']);
  await p.getByRole('button', { name: 'Refresh' }).click();
  await p.clock.runFor(2100);
  assert.deepEqual(await calls(p), ['/a', '/a']);
  assert.equal(await count(p), 1);
});

test('automatic checks continue beyond twenty and include offscreen items', async t => {
  const slugs = Array.from({length: 21}, (_, i) => 'item-' + i);
  const p = await open(t, '/new-releases', listing('<div style="height:1500px"></div>' + slugs.map(row).join(''), ''),
    Object.fromEntries(slugs.map(s => ['/' + s, detail('Common Rarity')])), true);
  await p.clock.runFor(45000);
  assert.deepEqual(await calls(p), slugs.map(s => '/' + s));
  assert.deepEqual(await markers(p), [complete]);
});

test('automatic checks resume partial dates, start hidden dates and skip completed dates on reload', async t => {
  const p = await open(t, '/new-releases', listing(
    row('done') + row('unknown'), row('cached') + row('a') + row('shared'), row('b') + row('shared') + row('c')
  ));
  await p.evaluate(() => {
    const time = Date.now();
    localStorage.setItem('aqw-rare-tracker:v1', JSON.stringify({
      '/done': { state: 'candidate', time }, '/unknown': { state: 'unknown', time },
      '/cached': { state: 'other', time }
    }));
    localStorage.setItem('aqw-rare-tracker:v1:auto', 'true');
  });
  await reloadTracker(p, { '/a': detail(), '/b': detail(), '/shared': detail(), '/c': detail() });
  const queued = 'Rare Tracker · Queued';
  assert.deepEqual(await markers(p), [complete, queued, queued]);
  await p.clock.runFor(8500);
  assert.deepEqual(await calls(p), ['/a', '/b', '/shared', '/c']);
  assert.ok(await p.evaluate(() => calls.slice(1).every(([, time], i) => time - calls[i][1] >= 2000)));
  assert.deepEqual(await markers(p), [complete, complete, complete]);
  await reloadTracker(p);
  await p.clock.runFor(5000);
  await p.locator('#first .aqw-unknown').click();
  assert.match(await p.locator('#first .aqw-reason').innerText(), /Reason not recorded/);
  assert.deepEqual(await calls(p), []);
  assert.deepEqual(await markers(p), [complete, complete, complete]);
});

test('default OFF blocks visibility, hover and focus until explicit opt-in', async t => {
  const p = await open(t, '/new-releases', listing(row('a') + row('b')), { '/a': 'timeout' });
  const status = p.locator('#first [role=status]');
  const link = p.locator('#first a').first();
  await link.hover();
  await link.focus();
  await p.clock.runFor(31000);
  assert.deepEqual(await calls(p), []);
  assert.equal(await p.locator('#first .aqw-activity').innerText(), '');
  const toggle = p.locator('#first .aqw-actions button').last();
  assert.equal(await toggle.getAttribute('title'), 'Automatically check remaining items across all tabs.');
  await p.getByRole('button', {name: 'Enable automatic checks'}).click();
  assert.equal(await toggle.getAttribute('title'), 'Stop automatic checks across all tabs.');
  await p.waitForFunction(() => calls.length === 1);
  assert.match(await status.innerText(), /Automatic check .*Checking a/);
  assert.equal(await p.evaluate(() => localStorage.getItem('aqw-rare-tracker:v1:auto')), 'true');
  await p.getByRole('button', {name: 'Disable automatic checks'}).click();
  assert.equal(await toggle.getAttribute('title'), 'Automatically check remaining items across all tabs.');
  assert.match(await status.innerText(), /Finishing a/);
  await p.clock.runFor(12000);
  assert.deepEqual(await calls(p), ['/a']);
  assert.equal(await p.locator('#first .aqw-activity').innerText(), '');
  assert.ok(await p.locator('#first progress').isHidden());
  assert.equal(await p.evaluate(() => localStorage.getItem('aqw-rare-tracker:v1:auto')), 'false');
});

test('manual work and cancellation are visible separately from the setting', async t => {
  const p = await open(t, '/new-releases', listing(row('a') + row('b')), { '/a': 'timeout' });
  const status = p.locator('#first [role=status]');
  const check = p.getByRole('button', { name: 'Check this tab' });
  assert.equal(await check.getAttribute('title'), 'Check only the remaining items in this tab.');
  assert.equal(await p.getByRole('button', { name: 'Refresh' }).getAttribute('title'), 'Recheck all items in this tab.');
  await check.click();
  assert.equal(await p.getByRole('button', { name: 'Cancel scan' }).getAttribute('title'), 'Stop the manual scan for this tab.');
  assert.match(await status.innerText(), /Manual scan .*Checking a/);
  assert.ok(await p.getByRole('button', { name: 'Enable automatic checks' }).isVisible());
  assert.ok(await p.locator('#first progress').isVisible());
  await p.getByRole('button', { name: 'Cancel scan' }).click();
  assert.equal(await check.getAttribute('title'), 'Check only the remaining items in this tab.');
  assert.match(await status.innerText(), /Finishing a/);
  await p.clock.runFor(12000);
  assert.deepEqual(await calls(p), ['/a']);
  assert.equal(await p.locator('#first .aqw-activity').innerText(), '');
  assert.ok(await p.locator('#first progress').isHidden());
});

async function switchDate(p, toSecond) {
  await p.evaluate(showSecond => {
    first.hidden = showSecond;
    second.style.display = showSecond ? '' : 'none';
  }, toSecond);
}
const scan = p => p.getByRole('button', { name: 'Check this tab' }).click();
const complete = 'Rare Tracker · Complete';
const markers = p => p.locator('.yui-nav em .aqw-scan').evaluateAll(nodes =>
  nodes.map(n => n.hidden ? '' : n.getAttribute('aria-label')));

test('compact toolbar wraps and reports completed checks with unknown results', async t => {
  const p = await open(t, '/new-releases', listing(row('a') + row('b')),
    { '/a': detail(), '/b': 'fail' });
  const bar = p.locator('#first .aqw-tracker');
  assert.deepEqual(await markers(p), ['', '']);
  const buttons = await bar.locator('.aqw-actions button').evaluateAll(nodes => nodes.map(n => n.offsetTop));
  assert.equal(new Set(buttons).size, 1);
  await scan(p);
  assert.equal(await bar.locator('progress').evaluate(el => el.position), 0.5);
  await p.clock.runFor(2200);
  assert.equal(await bar.locator('.aqw-summary').innerText(), 'Rare Tracker · 1 Going Rare · 2/2 checked · 1 unknown');
  assert.deepEqual(await markers(p), [complete, '']);
  assert.ok(await bar.locator('progress').isHidden());
  await p.setViewportSize({ width: 320, height: 640 });
  assert.ok(await bar.evaluate(el => el.scrollWidth <= el.clientWidth));
});

test('manual scans rotate across dates, including hidden panels, at the shared pace', async t => {
  const p = await open(t, '/new-releases', listing(row('a') + row('b'), row('c') + row('d')),
    { '/a': detail(), '/b': detail(), '/c': detail(), '/d': detail() });
  await scan(p);
  await switchDate(p, true);
  await scan(p);
  assert.deepEqual(await markers(p), ['Rare Tracker · Queued', 'Rare Tracker · Queued']);
  const indicator = p.locator('.yui-nav em .aqw-scan').first();
  const queuedBox = await indicator.boundingBox();
  await p.clock.runFor(6500);
  assert.deepEqual(await calls(p), ['/a', '/c', '/b', '/d']);
  assert.ok(await p.evaluate(() => calls.slice(1).every(([, time], i) => time - calls[i][1] >= 2000)));
  assert.deepEqual(await markers(p), [complete, complete]);
  assert.deepEqual(await indicator.boundingBox(), queuedBox);
  await switchDate(p, false);
  assert.equal(await p.locator('#first .aqw-activity').innerText(), '');
  assert.equal(await p.locator('#first .aqw-going-rare').count(), 2);
});

test('only the requesting date reports its item and cancelling a queued date is local', async t => {
  const p = await open(t, '/new-releases', listing(row('armor') + row('cape')),
    { '/armor': 'timeout', '/cape': detail() });
  await scan(p);
  await switchDate(p, true);
  assert.deepEqual(await markers(p), ['Rare Tracker · Scanning', '']);
  const activity = p.locator('#second .aqw-activity');
  assert.equal(await activity.innerText(), '');
  await scan(p);
  assert.equal(await activity.innerText(), 'Manual scan · Queued');
  assert.deepEqual(await markers(p), ['Rare Tracker · Scanning', 'Rare Tracker · Queued']);
  await p.getByRole('button', { name: 'Cancel scan' }).click();
  await p.clock.runFor(11000);
  assert.deepEqual(await calls(p), ['/armor', '/cape']);
  assert.equal(await activity.innerText(), '');
  assert.deepEqual(await markers(p), [complete, '']);
});

test('dates share results but refreshing one never clears the other date', async t => {
  const p = await open(t, '/new-releases', listing(row('blade')), { '/blade': detail() });
  await scan(p);
  await switchDate(p, true);
  assert.equal(await p.locator('#second .aqw-going-rare').count(), 1);
  await p.getByRole('button', { name: 'Refresh' }).click();
  await switchDate(p, false);
  assert.equal(await p.locator('#first .aqw-activity').innerText(), '');
  assert.equal(await p.locator('#first .aqw-going-rare').count(), 1);
  assert.deepEqual(await markers(p), [complete, 'Rare Tracker · Queued']);
  await p.clock.runFor(2200);
  assert.deepEqual(await calls(p), ['/blade', '/blade']);
  assert.deepEqual(await markers(p), [complete, complete]);
});
