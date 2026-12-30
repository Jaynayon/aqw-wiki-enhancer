import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const script = readFileSync('scripts/rare-tracker/rare-tracker.user.js', 'utf8');
const origin = 'https://aqwwiki.wikidot.com';
const marker = name => `<img src="https://aqwwiki.wdfiles.com/local--files/image-tags/${name}.png">`;
const detail = (value = 'Rare Rarity', icon = 'aclarge') => `
  <div id="breadcrumbs"><a href="/items">Items</a></div>
  <div id="page-content">${marker(icon)}
  <p><strong>Location:</strong> Town<br><strong>Price:</strong> Quest<br>
  <strong>Rarity:</strong> ${value}<br><strong>Description:</strong> Example</p>
  <a href="/other">Related</a>${marker('raresmall')}</div>`;
const row = url => `<a href="/${url}">${url}</a>${marker('acsmall')}<br>`;
const listing = rows => `<div id="page-content"><div class="yui-navset">
  <ul class="yui-nav"><li>12/23/26</li><li>12/24/26</li></ul>
  <div class="yui-content"><div id="first"><strong>Armors</strong><br>
  ${rows}<strong>NPCs</strong>${row('npc')}</div>
  <div id="second" style="display:none"><strong>Swords</strong>${row('blade')}</div>
  </div></div></div>`;
let browser;
before(async () => {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
});
after(() => browser?.close());

async function open(t, path, html, replies = {}, automatic = false) {
  const page = await browser.newPage();
  t.after(() => page.close());
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', route => route.request().isNavigationRequest()
    ? route.fulfill({ contentType: 'text/html', body: html })
    : route.abort());
  await page.goto(origin + path);
  await page.clock.install();
  await page.evaluate(replies => {
    window.calls = [];
    window.fetch = async (url, opts) => {
      calls.push([url, Date.now()]);
      const reply = replies[url];
      if (reply === 'timeout') return new Promise((_, reject) =>
        opts.signal.addEventListener('abort', () => reject(new Error('timeout'))));
      if (reply === 'fail') throw new Error('offline');
      const response = new Response(null, {
        status: typeof reply === 'number' ? reply : 200,
        headers: { 'Content-Type': 'text/html' }
      });
      response.text = async () => reply;
      return response;
    };
  }, replies);
  if (automatic) await page.evaluate(() => localStorage.setItem('aqw-rare-tracker:v1:auto', 'true'));
  await page.addScriptTag({ content: script });
  return page;
}
const calls = page => page.evaluate(() => calls.map(([url]) => url));
const count = page => page.locator('.aqw-going-rare').count();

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
    '<a href="/old">old</a>' + marker('raresmall') + '<br>' + row('b')),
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

test('switching dates discards pending work and reports timeouts', async t => {
  const p = await open(t, '/new-releases', listing(row('a') + row('b')),
    { '/a': detail(), '/blade': 'timeout' }, true);
  await p.waitForSelector('.aqw-going-rare');
  await p.evaluate(() => { first.hidden = true; second.style.display = ''; });
  await p.locator('#second a').focus();
  await p.clock.runFor(12500);
  assert.deepEqual(await calls(p), ['/a', '/blade']);
  assert.match(await p.locator('#second [role=status]').innerText(), /1 unknown/);
});

test('offline response stays unknown, throttling stops the remaining queue', async t => {
  const p = await open(t, '/new-releases', listing(row('a') + row('b') + row('c')),
    { '/a': 'fail', '/b': 429, '/c': detail() }, true);
  await p.waitForFunction(() => calls.length > 0);
  await p.clock.runFor(6000);
  assert.deepEqual(await calls(p), ['/a', '/b']);
  assert.equal(await count(p), 0);
  assert.match(await p.locator('#first [role=status]').innerText(), /2 unknown\s+Requests stopped/);
});

test('manual scan covers offscreen rows while automatic checks remain off', async t => {
  const p = await open(t, '/new-releases', listing('<div style="height:1500px"></div>' + row('a')),
    { '/a': detail() });
  assert.deepEqual(await calls(p), []);
  await p.locator('#first button').first().click();
  await p.waitForFunction(() => calls.length === 1);
  assert.deepEqual(await calls(p), ['/a']);
  assert.equal(await count(p), 1);
  assert.match(await p.locator('#first [role=status]').innerText(), /Automatic checks OFF.*Complete/s);
  await p.locator('#first button').nth(1).click();
  await p.clock.runFor(2100);
  assert.deepEqual(await calls(p), ['/a', '/a']);
  assert.equal(await count(p), 1);
});

test('automatic checks stop at twenty even when more rows are visible', async t => {
  const slugs = Array.from({length: 21}, (_, i) => 'item-' + i);
  const p = await open(t, '/new-releases', listing(slugs.map(row).join('')),
    Object.fromEntries(slugs.map(s => ['/' + s, detail('Common Rarity')])), true);
  await p.waitForFunction(() => calls.length > 0);
  await p.clock.runFor(45000);
  assert.equal((await calls(p)).length, 20);
  assert.match(await p.locator('#first [role=status]').innerText(), /Auto limit/);
});

test('default OFF blocks visibility, hover and focus until explicit opt-in', async t => {
  const p = await open(t, '/new-releases', listing(row('a') + row('b')), { '/a': 'timeout' });
  const status = p.locator('#first [role=status]');
  const link = p.locator('#first a').first();
  await link.hover();
  await link.focus();
  await p.clock.runFor(31000);
  assert.deepEqual(await calls(p), []);
  assert.match(await status.innerText(), /Automatic checks OFF.*Idle/s);
  await p.getByRole('button', {name: 'Enable automatic checks'}).click();
  await p.waitForFunction(() => calls.length === 1);
  assert.match(await status.innerText(), /Automatic checks ON.*Automatic check .*Checking a/s);
  assert.equal(await p.evaluate(() => localStorage.getItem('aqw-rare-tracker:v1:auto')), 'true');
  await p.getByRole('button', {name: 'Disable automatic checks'}).click();
  assert.match(await status.innerText(), /Automatic checks OFF.*Finishing a/s);
  await p.clock.runFor(12000);
  assert.deepEqual(await calls(p), ['/a']);
  assert.match(await status.innerText(), /Idle/);
  assert.equal(await p.evaluate(() => localStorage.getItem('aqw-rare-tracker:v1:auto')), 'false');
});

test('manual work and cancellation are visible separately from the setting', async t => {
  const p = await open(t, '/new-releases', listing(row('a') + row('b')), { '/a': 'timeout' });
  const status = p.locator('#first [role=status]');
  await p.getByRole('button', { name: 'Check this tab' }).click();
  assert.match(await status.innerText(), /Automatic checks OFF.*Manual scan .*Checking a/s);
  await p.getByRole('button', { name: 'Cancel scan' }).click();
  assert.match(await status.innerText(), /Finishing a/);
  await p.clock.runFor(12000);
  assert.deepEqual(await calls(p), ['/a']);
  assert.match(await status.innerText(), /Idle/);
});
