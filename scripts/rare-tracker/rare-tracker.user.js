// ==UserScript==
// @name         AQW Wiki Rare Tracker
// @namespace    https://github.com/Jaynayon/aqw-wiki-enhancer
// @version      0.1.0
// @description  Mark potential Going Rare items on New Releases and item pages.
// @match        https://aqwwiki.wikidot.com/*
// @run-at       document-idle
// @noframes
// @grant        none
// @license      MIT
// ==/UserScript==

(() => {
  'use strict';

  const root = document.querySelector('#page-content');
  if (!root || root.dataset.rareTracker) return;
  const key = 'aqw-rare-tracker:v1';
  const hour = 3600000;
  const ttl = { candidate: hour, other: 6 * hour, retired: 6 * hour, unknown: 60000 };
  const clean = s => s.replace(/\s+/g, ' ').trim();
  const path = location.pathname.replace(/\/$/, '');
  const categories = new Set([
    'Armors', 'Capes & Back Items', 'Grounds', 'Helmets & Hoods', 'Housing',
    'Misc. Items', 'Pets', 'Axes', 'Daggers', 'Gauntlets', 'Maces', 'Polearms',
    'Staffs', 'Swords'
  ]);

  function icon(img) {
    return img.getAttribute('src')?.match(
      /^https?:\/\/aqwwiki\.wdfiles\.com\/local--files\/image-tags\/([\w-]+)\.png(?:[?#].*)?$/i
    )?.[1].toLowerCase();
  }

  function inspect(doc) {
    const content = doc.querySelector('#page-content');
    if (!content || !doc.querySelector('#breadcrumbs a[href="/items"]')) return 'unknown';
    const labels = [...content.querySelectorAll('strong')];
    const fields = labels.filter(el => clean(el.textContent) === 'Rarity:');
    const start = labels.find(el => /^Locations?:$/.test(clean(el.textContent)));
    if (!start || fields.length !== 1 || !labels.some(el => clean(el.textContent) === 'Price:')) {
      return 'unknown';
    }
    const before = [...content.querySelectorAll('img')].filter(img =>
      img.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING);
    const markers = before.map(icon);
    if (markers.some(m => m === 'rarelarge' || m === 'raresmall')) return 'retired';
    if (markers.some(m => m?.startsWith('pseudo')) ||
        doc.querySelector('.page-tags a[href*="/tag/rare#"]') ||
        /\b(?:no longer (?:available|obtainable)|currently unavailable)\b/i.test(content.textContent)) {
      return 'unknown';
    }

    let value = '';
    for (let n = fields[0].nextSibling; n && n.nodeName !== 'BR'; n = n.nextSibling) {
      value += n.textContent;
    }
    value = clean(value);
    if (value !== 'Rare Rarity') {
      return /^[\w -]+ Rarity$/.test(value) ? 'other' : 'unknown';
    }
    if (doc === document) {
      const last = before.filter(img => icon(img)?.endsWith('large')).at(-1);
      const anchor = last?.closest('a') || last;
      if (anchor) anchor.after(badge(true));
      else (start.closest('p') || start).before(badge(true));
    }
    return 'candidate';
  }

  function badge(large, time = Date.now()) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'aqw-going-rare' + (large ? ' aqw-large' : '');
    el.innerHTML = `<svg viewBox="0 0 16 20" aria-hidden="true">
      <path d="M1 1h14M1 19h14M3 2c0 6 5 6 5 8s-5 2-5 8h10c0-6-5-6-5-8s5-2 5-8Z"
        fill="#fff6cc" stroke="#602d00" stroke-width="1.9" stroke-linecap="round"/>
      <path fill="#cc6800" d="M5 5h6L8 8zm0 12 3-4 3 4z"/></svg>Going Rare
      <span>Rare Tracker found Rare Rarity without a Wiki retirement marker.
      Check the source before farming. Availability and end date unconfirmed.</span>`;
    el.querySelector('span').append(' Checked ' + new Date(time).toLocaleString() + '.');
    el.onclick = () => el.focus();
    el.onkeydown = e => { if (e.key === 'Escape') el.blur(); };
    return el;
  }

  function read(keyName, fallback) {
    try { return JSON.parse(localStorage.getItem(keyName)) ?? fallback; }
    catch { return fallback; }
  }
  function write(keyName, data) {
    try { localStorage.setItem(keyName, JSON.stringify(data)); } catch { /* memory only */ }
  }
  function fresh(entry) {
    const age = Date.now() - entry?.time;
    return age >= 0 && Object.hasOwn(ttl, entry.state) && age < ttl[entry.state];
  }
  function load() {
    return new Map(Object.entries(read(key, {})).filter(([, e]) =>
      e?.state !== 'unknown' && fresh(e)));
  }
  let cache = load();
  function save(url, state) {
    cache.set(url, { state, time: Date.now() });
    const entries = [...cache].filter(([, e]) => fresh(e) && e.state !== 'unknown')
      .sort((a, b) => b[1].time - a[1].time).slice(0, 500);
    write(key, Object.fromEntries(entries));
  }

  const listing = path === '/new-releases';
  if (!listing && !document.querySelector('#breadcrumbs a[href="/items"]')) return;
  root.dataset.rareTracker = '1';
  const style = document.createElement('style');
  style.textContent = `
    #page-content .aqw-going-rare {
      display:inline-flex; vertical-align:middle; align-items:center; gap:4px;
      position:relative; margin:0 0 0 5px; padding:0 6px; height:19px;
      background:linear-gradient(#fff1ba,#ffd16a); border:1px solid #c37c0a;
      border-radius:4px; color:#592b00; box-shadow:inset 0 1px #fff7d4;
      font:bold 12px Arial,sans-serif; cursor:help; white-space:nowrap;
    }
    #page-content .aqw-going-rare.aqw-large {
      font-size:16px; height:29px; gap:6px; padding:0 10px; margin-left:7px;
    }
    .aqw-going-rare svg {height:1.1em;width:.88em}
    .aqw-going-rare span {
      display:none; position:absolute; z-index:10; top:100%; left:0;
      background:#272320; color:white; padding:10px; border-radius:5px;
      width:205px; font:13px/1.4 Arial,sans-serif; text-align:left; white-space:normal;
    }
    .aqw-going-rare:is(:hover,:focus) span {display:block}
    .aqw-tracker {display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin:8px 0; font-size:12px}
    .aqw-tracker button {font:inherit; cursor:pointer}
    .aqw-tracker [role=status] {flex-basis:100%; line-height:1.5}
    .aqw-tracker .aqw-setting {font-weight:bold}
    .aqw-tracker .aqw-activity {display:block}
  `;
  document.head.append(style);
  if (!listing) {
    save(path, inspect(document));
    return;
  }

  // A row ends at the next break or section. Only inspect this link's icon run.
  function rowEnd(link) {
    let last = link;
    while (last.nextElementSibling?.matches('img')) {
      last = last.nextElementSibling;
      if (['raresmall', 'rarelarge', 'pseudosmall'].includes(icon(last))) return null;
    }
    return last;
  }

  function collect(panel) {
    const items = new Map();
    let eligible = false;
    for (const el of panel.querySelectorAll('strong, a[href]')) {
      if (el.closest('.yui-content') !== panel.parentElement) continue;
      if (el.tagName === 'STRONG') {
        eligible = categories.has(clean(el.textContent));
        continue;
      }
      if (!eligible || el.origin !== location.origin || el.search ||
          !/^\/[a-z0-9_-]+$/.test(el.pathname) || !clean(el.textContent) || !rowEnd(el)) continue;
      if (!items.has(el.pathname)) items.set(el.pathname, []);
      items.get(el.pathname).push(el);
    }
    return items;
  }

  const panels = [];
  const visible = new Set();
  const badges = new Map();
  const observer = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (e.isIntersecting) visible.add(e.target);
      else visible.delete(e.target);
    }
    update();
  });
  const autoKey = key + ':auto';
  let auto = read(autoKey, false) === true;
  let priority = null;
  let active = null;
  let nextStart = 0;
  let timer;
  let stopped = read(key + ':resume', 0) > Date.now();

  function setup(panel, date) {
    const items = collect(panel);
    if (!items.size) return;
    const bar = document.createElement('div');
    bar.className = 'aqw-tracker';
    bar.innerHTML = `<div role="status" aria-atomic="true"><span class="aqw-setting"></span>
      <span class="aqw-progress"></span><span class="aqw-activity"></span></div>
      <button type="button">Check this tab</button>
      <button type="button">Refresh</button><button type="button"></button>`;
    panel.prepend(bar);
    const [check, refresh, toggle] = bar.querySelectorAll('button');
    const [setting, progress, activity] = bar.querySelectorAll('span');
    const group = { panel, date, items, setting, progress, activity, check, refresh, toggle,
      manual: false, count: 0 };
    panels.push(group);
    check.onclick = () => { group.manual = !group.manual; update(); };
    refresh.onclick = () => {
      for (const url of items.keys()) {
        const entry = cache.get(url);
        if (entry?.state !== 'unknown' || !fresh(entry)) cache.delete(url);
      }
      group.manual = true;
      update();
    };
    toggle.onclick = () => {
      auto = !auto;
      write(autoKey, auto);
      update();
    };
    for (const links of items.values()) {
      for (const link of links) {
        observer.observe(link);
        link.addEventListener('focus', () => { priority = link; update(); });
        link.addEventListener('blur', () => { if (priority === link) priority = null; });
        link.addEventListener('mouseenter', () => {
          setTimeout(() => {
            if (link.matches(':hover')) { priority = link; update(); }
          }, 250);
        });
        link.addEventListener('mouseleave', () => { if (priority === link) priority = null; });
      }
    }
    new MutationObserver(update).observe(panel, {
      attributes: true, attributeFilter: ['style', 'class', 'hidden']
    });
  }

  function stop(response) {
    stopped = true;
    const retry = response.headers.get('retry-after');
    const until = /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry);
    write(key + ':resume', Math.max(Date.now() + 60000, until || 0));
  }

  async function lookup(url) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let state = 'unknown';
    try {
      const request = fetch(url, {
        mode: 'same-origin', redirect: 'error', credentials: 'omit',
        cache: 'no-store', signal: controller.signal
      });
      nextStart = Date.now() + 2000;
      const response = await request;
      if ([401, 403, 429, 503].includes(response.status) || response.headers.has('retry-after')) {
        stop(response);
      } else if (response.ok && response.headers.get('content-type')?.startsWith('text/html')) {
        // Template contents are inert. Never mount remote nodes or load their assets.
        const template = document.createElement('template');
        template.innerHTML = await response.text();
        const doc = template.content;
        if (doc.querySelector('#challenge-form, .g-recaptcha, #cf-challenge-running') ||
            /just a moment|access denied|verify you are human/i.test(doc.querySelector('title')?.textContent)) {
          stop(response);
        } else {
          state = inspect(doc);
        }
      }
    } catch { /* A failed lookup provides no rarity evidence. */ }
    finally {
      clearTimeout(timeout);
      save(url, state);
      active = null;
      update();
    }
  }

  function render(link, entry) {
    const anchor = entry && rowEnd(link);
    if (anchor && badges.get(link)?.checkedAt !== entry.time) {
      badges.get(link)?.remove();
      const el = badge(false, entry.time);
      el.checkedAt = entry.time;
      badges.set(link, el);
      anchor.after(el);
    } else if (!anchor && badges.has(link)) {
      badges.get(link).remove();
      badges.delete(link);
    }
  }

  function label(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }

  function activityText(group) {
    if (stopped) return 'Requests stopped by the Wiki. Wait before reloading.';
    if (active) {
      const { owner, name, manual } = active;
      const finishing = manual ? !owner.manual : !auto;
      const mode = manual ? 'Manual scan' : 'Automatic check';
      const queued = group.manual && (group !== owner || !manual) ? ' · Manual scan queued' : '';
      return `${mode} (${owner.date}) · ${finishing ? 'Finishing' : 'Checking'} ${name}${queued}`;
    }
    if (document.hidden) return 'Paused while this page is hidden';
    if (group.complete) return 'Complete · No checks running';
    if (group.manual) return 'Manual scan · Waiting for the next request';
    if (!auto) return 'Idle · No checks running';
    if (group.count >= 20) return 'Auto limit reached · Use Check this tab to continue';
    return group.pending ? 'Automatic checks · Waiting for the next request' :
      'Idle · Waiting for visible items';
  }

  // Select just the next request from current demand. Hidden dates never build a backlog.
  function update() {
    clearTimeout(timer);
    let best = 0;
    let job;
    for (const group of panels) {
      const { panel, items, setting, progress, check, refresh, toggle } = group;
      group.pending = false;
      if (!panel.getClientRects().length) {
        group.manual = false;
        continue;
      }
      let checked = 0, unknown = 0, matches = 0;
      for (const [url, links] of items) {
        const entry = cache.get(url);
        // Keep failures unknown until an explicit refresh, even after cooldown.
        const state = fresh(entry) || entry?.state === 'unknown' ? entry.state : null;
        for (const link of links) render(link, state === 'candidate' && entry);
        if (state) {
          checked++;
          if (state === 'unknown') unknown++;
          if (state === 'candidate') matches++;
          continue;
        }
        const automatic = auto && group.count < 20;
        const score = (automatic || group.manual) && links.includes(priority) ? 3 :
          automatic && links.some(l => visible.has(l)) ? 2 :
          group.manual ? 1 : 0;
        if (score) group.pending = true;
        if (score > best) {
          best = score;
          job = { group, url };
        }
      }
      group.complete = checked === items.size;
      if (group.complete || stopped) group.manual = false;
      label(setting, `Rare Tracker · Automatic checks ${auto ? 'ON' : 'OFF'}`);
      label(progress, `· ${matches} Going Rare · ${checked}/${items.size} checked · ${unknown} unknown`);
      label(check, group.manual ? 'Cancel scan' : 'Check this tab');
      check.disabled = stopped || group.complete;
      refresh.disabled = stopped || !checked || group.manual;
      label(toggle, auto ? 'Disable automatic checks' : 'Enable automatic checks');
    }
    if (!active && !document.hidden && !stopped && job) {
      if (Date.now() < nextStart) {
        timer = setTimeout(update, nextStart - Date.now());
      } else {
        const { group, url } = job;
        active = { owner: group, name: clean(group.items.get(url)[0].textContent), manual: group.manual };
        if (!group.manual) group.count++;
        lookup(url);
      }
    }
    for (const group of panels) label(group.activity, activityText(group));
  }

  for (const set of root.querySelectorAll('.yui-navset')) {
    const tabs = set.querySelectorAll(':scope > .yui-nav > li');
    const dates = set.querySelectorAll(':scope > .yui-content > div');
    dates.forEach((panel, i) => {
      const date = tabs[i]?.textContent.trim();
      if (/^\d{1,2}\/\d{1,2}\/\d{2}$/.test(date)) setup(panel, date);
    });
  }
  window.addEventListener('storage', event => {
    if (event.key === autoKey || event.key === null) auto = read(autoKey, false) === true;
    if (event.key === key) {
      const stored = load();
      for (const [url, entry] of cache) {
        if (entry.state === 'unknown' && !stored.has(url)) stored.set(url, entry);
      }
      cache = stored;
    }
    if (event.key === key + ':resume') stopped = true;
    update();
  });
  document.addEventListener('visibilitychange', update);
  setInterval(() => { if (!document.hidden) update(); }, 30000);
  update();
})();
