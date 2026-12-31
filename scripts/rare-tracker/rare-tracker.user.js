// ==UserScript==
// @name         AQW Wiki Rare Tracker
// @namespace    https://github.com/Jaynayon/aqw-wiki-enhancer
// @version      1.0.0
// @description  Spot potential Going Rare items on the AQW Wiki with hourglass badges, New Releases filters and optional automatic checks.
// @author       Jaynayon
// @homepageURL  https://github.com/Jaynayon/aqw-wiki-enhancer
// @supportURL   https://github.com/Jaynayon/aqw-wiki-enhancer/issues
// @match        https://aqwwiki.wikidot.com/*
// @run-at       document-idle
// @noframes
// @grant        none
// @license      MIT
// ==/UserScript==

(() => {
  'use strict';

  const root = document.getElementById('page-content');
  if (!root || root.dataset.rareTracker) return;
  const path = location.pathname.replace(/\/$/, '');
  const listing = path === '/new-releases';
  const clean = s => s.replace(/\s+/g, ' ').trim();
  const isLocation = el => /^Locations?:$/.test(clean(el.textContent));

  // Linked ancestors after Items, excluding the current page's unlinked title.
  function isItemRoute(doc, url) {
    const branches = {
      '/items': ['/armors', '/capes-back-items', '/classes', '/enhancements',
        '/helmets-hoods', '/misc-items', '/necklaces', '/pets'],
      '/housing': ['/houses', '/floor-items', '/wall-items'],
      '/misc-items': ['/grounds', '/use-items'],
      '/pets': ['/battle-pets'],
      '/weapons': ['/axes', '/bows', '/daggers', '/gauntlets', '/guns', '/handguns',
        '/maces', '/polearms', '/rifles', '/staffs', '/swords', '/wands', '/whips']
    };
    if (url.startsWith('/sort-by-') || Object.hasOwn(branches, url) ||
        Object.values(branches).some(children => children.includes(url))) return false;

    const crumbs = doc.querySelector('#breadcrumbs');
    if (!crumbs) return false;
    const links = [...crumbs.querySelectorAll('a[href]')].map(a => a.getAttribute('href'));
    const items = links.indexOf('/items');
    if (items < 0) return false;
    const trail = links.slice(items);
    if (trail.length < 2 || trail.length > 3 || trail.lastIndexOf('/items') !== 0) return false;
    const parent = trail.at(-2);
    return Object.hasOwn(branches, parent) && branches[parent].includes(trail.at(-1));
  }

  const key = 'aqw-rare-tracker:v1';
  const itemPrefix = key + ':item:';
  const cacheLimit = 10_000;
  const hour = 3600000;
  const ttl = { candidate: hour, other: 6 * hour, retired: 6 * hour, unknown: 6 * hour };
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

  const unknown = reason => ({ state: 'unknown', reason });
  function inspect(doc, url) {
    // Unsupported direct visits must still exit before accessing storage.
    const incomplete = reason => doc === document ? null : unknown(reason);
    const content = doc.querySelector('#page-content');
    if (!content || !isItemRoute(doc, url)) {
      return incomplete('Item page layout not recognized.');
    }
    const labels = [...content.querySelectorAll('strong')];
    const fields = labels.filter(el => clean(el.textContent) === 'Rarity:');
    const start = labels.find(isLocation);
    if (!fields.length) return incomplete('Rarity field missing.');
    if (fields.length > 1) return incomplete('Multiple rarity fields found.');
    if (!start) return incomplete('Location field missing.');
    if (!labels.some(el => clean(el.textContent) === 'Price:')) return incomplete('Price field missing.');
    const before = [...content.querySelectorAll('img')].filter(img =>
      img.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING);
    const markers = before.map(icon);
    if (markers.some(m => m === 'rarelarge' || m === 'raresmall')) return { state: 'retired' };
    if (markers.some(m => m?.startsWith('pseudo'))) return unknown('Pseudo-rare marker found.');
    if (doc.querySelector('.page-tags a[href*="/tag/rare#"]')) return unknown('Rare page tag found without a retirement icon.');
    if (/\b(?:no longer (?:available|obtainable)|currently unavailable)\b/i.test(content.textContent)) {
      return unknown('Page mentions an item being unavailable.');
    }

    let value = '';
    for (let n = fields[0].nextSibling; n && n.nodeName !== 'BR'; n = n.nextSibling) {
      value += n.textContent;
    }
    value = clean(value);
    if (value !== 'Rare Rarity') {
      if (/^[\w -]+ Rarity$/.test(value)) return { state: 'other' };
      return unknown(value ? 'Rarity value not recognized.' : 'Rarity field is empty.');
    }
    if (doc === document) {
      const last = before.filter(img => icon(img)?.endsWith('large')).at(-1);
      const anchor = last?.closest('a') || last;
      if (anchor) anchor.after(badge(true));
      else (start.closest('p') || start).before(badge(true));
    }
    return { state: 'candidate' };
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
    try { localStorage.setItem(keyName, JSON.stringify(data)); return true; }
    catch { return false; }
  }
  function expires(entry) {
    return entry.state === 'unknown' && entry.retryAt !== undefined
      ? entry.retryAt : entry.time + ttl[entry.state];
  }
  function fresh(entry, now = Date.now()) {
    if (!Number.isFinite(entry?.time) || entry.time > now || !Object.hasOwn(ttl, entry.state)) return false;
    const until = expires(entry);
    return Number.isFinite(until) && now < until;
  }
  const detailResult = listing ? null : inspect(document, path);
  if (!listing && !detailResult) return;
  const cache = new Map();
  const storageLock = key + ':writes';
  async function withWrites(task) {
    return navigator.locks ? navigator.locks.request(storageLock, task) : task();
  }

  // Read only items present on this page. A full index is needed only at capacity.
  function stored(url) {
    const entry = read(itemPrefix + url, null);
    return fresh(entry) ? entry : null;
  }

  let oldest = [], nextExpiry = Infinity;
  function trim() {
    try {
      if (localStorage.length <= cacheLimit) return;
      const names = Object.keys(localStorage).filter(name => name.startsWith(itemPrefix));
      if (names.length <= cacheLimit) return;
      const now = Date.now();
      if (now >= nextExpiry) oldest = [];
      let excess = names.length - cacheLimit;
      // Reuse eviction candidates on long scans, verifying they haven't been refreshed.
      while (excess > 0 && oldest.length) {
        const [name, time] = oldest.pop();
        if (read(name, null)?.time !== time) continue;
        localStorage.removeItem(name);
        excess--;
      }
      if (excess <= 0) return;
      const entries = [];
      nextExpiry = Infinity;
      for (const name of names) {
        const entry = read(name, null);
        if (fresh(entry, now)) {
          entries.push([name, entry.time]);
          nextExpiry = Math.min(nextExpiry, expires(entry));
        } else localStorage.removeItem(name);
      }
      entries.sort((a, b) => b[1] - a[1]);
      for (const [name] of entries.splice(cacheLimit)) localStorage.removeItem(name);
      oldest = entries.slice(-64);
    } catch { /* Storage can be unavailable or revoked. */ }
  }

  function migrate() {
    const legacy = read(key, null);
    if (!legacy) return;
    let migrated = true;
    for (const [url, entry] of Object.entries(legacy)) {
      if (!fresh(entry) || stored(url)?.time >= entry.time) continue;
      cache.set(url, entry);
      if (!write(itemPrefix + url, entry)) migrated = false;
    }
    if (migrated) {
      try { localStorage.removeItem(key); } catch { /* retry on next load */ }
    }
    trim();
  }

  function save(url, result, retryAt) {
    const entry = { ...result, time: Date.now(), retryAt };
    cache.set(url, entry);
    nextExpiry = Math.min(nextExpiry, expires(entry));
    const name = itemPrefix + url;
    const added = !read(name, null);
    if (!write(name, entry) || !added) return;
    if (listing) trim();
    else {
      // Render detail pages without synchronously indexing unrelated items.
      const maintain = () => withWrites(trim).catch(() => { /* retry on a later insert */ });
      if (window.requestIdleCallback) requestIdleCallback(maintain, { timeout: 2000 });
      else setTimeout(maintain, 0);
    }
  }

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
    .aqw-tracker {
      margin:6px 0;
      color:#252525; font-size:12px; line-height:1.5;
    }
    .aqw-summary > * {white-space:nowrap}
    .aqw-summary button {
      background:none; border:0; padding:0; font:inherit; cursor:pointer;
      text-decoration:underline dotted; text-underline-offset:3px;
    }
    .aqw-summary button:hover {text-decoration:underline}
    .aqw-summary button[aria-pressed=true] {
      background:#ffedbd; outline:1px solid currentColor; border-radius:2px; text-decoration:none;
    }
    .aqw-summary button:focus-visible {outline:2px solid #13599a; outline-offset:2px}
    #page-content .aqw-filtered-out {display:none !important}
    .aqw-reason {font:12px/1.4 Arial,sans-serif; color:#725000}
    .aqw-summary .aqw-matches {color:#850000; font-weight:bold}
    .aqw-unknown {color:#825300}
    .aqw-checked {color:#595959; font-size:11px}
    .aqw-activity {overflow-wrap:anywhere}
    .aqw-tracker progress {width:100%; height:4px; accent-color:#850000}
    .aqw-tracker progress:not([hidden]) {display:block; margin-top:4px}
    .aqw-actions {display:flex; flex-wrap:wrap; gap:4px 6px; margin-top:4px}
    .aqw-actions button {font:inherit; line-height:normal}
    .aqw-actions button:enabled {cursor:pointer}
    #page-content .aqw-scan {
      --aqw-size:12px;
      display:inline-block; box-sizing:border-box; width:var(--aqw-size); height:var(--aqw-size);
      /* Center on the date's full-height digits above the text baseline. */
      margin-left:5px; vertical-align:calc((1cap - var(--aqw-size)) / 2); border-radius:50%;
      border:2px solid #13599a; background:#e1f2ff;
    }
    #page-content .aqw-scan[hidden] {display:none}
    #page-content .aqw-scan[data-state="Scanning"] {
      background:#ffbc32; border-color:#784200; border-top-color:#fff4cb;
      animation:aqw-spin 1s linear infinite;
    }
    #page-content .aqw-scan[data-state="Paused"] {background:#eee; border-color:#666}
    #page-content .aqw-scan[data-state="Complete"] {
      border:0; background:#167237;
    }
    #page-content .aqw-scan[data-state="Complete"]::after {
      content:""; display:block; width:100%; height:100%; background:white;
      clip-path:polygon(15% 51%, 25% 41%, 42% 58%, 75% 25%, 85% 35%, 42% 78%);
    }
    @keyframes aqw-spin {to {transform:rotate(360deg)}}
    @media (prefers-reduced-motion:reduce) {
      #page-content .aqw-scan[data-state="Scanning"] {animation:none}
    }
  `;
  document.head.append(style);
  if (!listing) {
    withWrites(() => save(path, detailResult)).catch(() => {
      // Keep the local badge if the browser denied the storage lock.
    });
    return;
  }
  migrate();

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
    const headings = new Map();
    let section, itemsHeading;
    for (const el of panel.querySelectorAll('strong, a[href]')) {
      if (el.closest('.yui-content') !== panel.parentElement) continue;
      if (el.tagName === 'STRONG') {
        const title = clean(el.textContent);
        if (title === 'Items') itemsHeading = el;
        section = categories.has(title) ? el : null;
        continue;
      }
      if (!section || el.origin !== location.origin || el.search ||
          !/^\/[a-z0-9_-]+$/.test(el.pathname) || !clean(el.textContent)) continue;
      if (!rowEnd(el)) continue;
      headings.set(el, section);
      if (!items.has(el.pathname)) items.set(el.pathname, []);
      items.get(el.pathname).push(el);
    }
    return { items, headings, itemsHeading };
  }

  const panels = [];
  const visible = new Set();
  const badges = new Map();
  const observer = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (e.isIntersecting) visible.add(e.target);
      else visible.delete(e.target);
    }
  });
  const autoKey = key + ':auto';
  let auto = read(autoKey, false) === true;
  let priority = null;
  let active = null;
  let nextPanel = 0;
  const nextKey = key + ':next';
  const resumeKey = key + ':resume';
  const visited = new Set();
  const tracked = new Set();
  let waiting = false;
  let unavailable = !navigator.locks;
  let nextStart = 0;
  let timer;
  let stopped = unavailable || read(resumeKey, 0) > Date.now();

  function setup(panel, date, tab) {
    const { items, headings, itemsHeading } = collect(panel);
    if (!items.size) return;
    for (const url of items.keys()) {
      if (tracked.has(url)) continue;
      tracked.add(url);
      const entry = stored(url);
      if (entry) cache.set(url, entry);
    }
    const indicator = document.createElement('span');
    indicator.className = 'aqw-scan';
    indicator.setAttribute('role', 'img');
    indicator.hidden = true;
    (tab.querySelector('em') || tab.querySelector('a') || tab).append(indicator);
    const bar = document.createElement('div');
    bar.className = 'aqw-tracker';
    bar.innerHTML = `<div role="status" aria-atomic="true">
      <div class="aqw-summary">
        <b>Rare Tracker</b> · <button type="button" class="aqw-matches" title="Filter this tab by Going Rare. Click again to clear."></button> ·
        <span class="aqw-checked"></span> · <button type="button" class="aqw-unknown" title="Show unknown items and reasons. Click again to clear."></button>
      </div>
      <div class="aqw-activity"></div>
    </div>
    <progress hidden aria-label="Items checked"></progress>
    <div class="aqw-actions">
      <button type="button">Check this tab</button>
      <button type="button" title="Recheck all items in this tab.">Refresh</button>
      <button type="button"></button>
    </div>`;
    panel.prepend(bar);
    const [check, refresh, toggle] = bar.querySelectorAll('.aqw-actions button');
    const [rareCount, unknownCount] = bar.querySelectorAll('.aqw-summary button');
    const checkedCount = bar.querySelector('.aqw-checked');
    const activity = bar.querySelector('.aqw-activity');
    const progress = bar.querySelector('progress');
    progress.max = items.size;
    progress.value = 0;
    const group = { panel, date, items, rareCount, unknownCount, checkedCount, progress, activity, check, refresh, toggle,
      indicator, manual: false, refreshUrls: new Set(), bar, headings, itemsHeading,
      hidden: new Set(), reasons: new Map() };
    panels.push(group);
    setupFilters(group);
    check.onclick = () => {
      group.manual = !group.manual;
      if (!group.manual) group.refreshUrls.clear();
      update();
    };
    refresh.onclick = () => {
      for (const url of items.keys()) {
        const entry = cache.get(url);
        if (!entry?.retryAt || !fresh(entry)) group.refreshUrls.add(url);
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
        link.addEventListener('focus', () => { priority = link; });
        link.addEventListener('blur', () => { if (priority === link) priority = null; });
        link.addEventListener('mouseenter', () => {
          setTimeout(() => {
            if (link.matches(':hover')) priority = link;
          }, 250);
        });
        link.addEventListener('mouseleave', () => { if (priority === link) priority = null; });
      }
    }
    new MutationObserver(requestUpdate).observe(panel, {
      attributes: true, attributeFilter: ['style', 'class', 'hidden']
    });
  }

  function setupFilters(group) {
    const controls = [[group.rareCount, 'candidate'], [group.unknownCount, 'unknown']];
    function select(filter) {
      group.filter = group.filter === filter ? null : filter;
      for (const [button, kind] of controls) button.setAttribute('aria-pressed', String(group.filter === kind));
      update();
    }
    for (const [button, kind] of controls) {
      button.setAttribute('aria-pressed', 'false');
      button.onclick = () => select(kind);
    }
    group.panel.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !group.filter) return;
      const [button, kind] = controls.find(([, state]) => group.filter === state);
      select(kind);
      button.focus();
    });
  }

  function filterRows(group, results) {
    if (results && group.lastResults?.size === results.size &&
        [...results].every(([link, entry]) => group.lastResults.get(link) === entry)) return;
    group.lastResults = results;
    const { panel, bar, headings, itemsHeading, reasons, hidden } = group;
    for (const [link, note] of reasons) {
      if (results?.get(link)?.state === 'unknown') continue;
      note.remove();
      reasons.delete(link);
    }

    // Keep the original rows and their containers, including paragraph-wrapped sections.
    const keep = new Set([bar]);
    const containers = new Set([panel]);
    function keepLine(start) {
      if (keep.has(start)) return;
      keep.add(start);
      for (let parent = start.parentElement; parent && !containers.has(parent); parent = parent.parentElement) {
        containers.add(parent);
        keep.add(parent);
      }
      // Wiki rows end at a break or the next section's spacer.
      for (let el = start.nextElementSibling; el?.matches('img, em, br, .aqw-going-rare, .aqw-reason'); el = el.nextElementSibling) {
        keep.add(el);
        if (el.tagName === 'BR') break;
      }
    }
    if (results?.size && itemsHeading) keepLine(itemsHeading);
    for (const [link, entry] of results || []) {
      if (entry.state === 'unknown') {
        let note = reasons.get(link);
        if (!note) {
          note = document.createElement('span');
          note.className = 'aqw-reason';
          rowEnd(link).after(note);
          reasons.set(link, note);
        }
        label(note, ' — ' + (entry.reason || 'Reason not recorded. Use Refresh to check again.'));
      }
      const heading = headings.get(link);
      const spacer = heading.previousElementSibling;
      if (spacer?.matches('p') && spacer.firstElementChild?.matches('a[name="space"]:only-child') && !clean(spacer.textContent)) {
        keep.add(spacer);
      }
      keepLine(heading);
      keepLine(link);
    }

    const excluded = new Set();
    if (results) for (const container of containers) {
      for (const child of container.children) {
        if (!keep.has(child)) excluded.add(child);
      }
    }
    for (const el of hidden) if (!excluded.has(el)) el.classList.remove('aqw-filtered-out');
    for (const el of excluded) if (!hidden.has(el)) el.classList.add('aqw-filtered-out');
    group.hidden = excluded;
  }

  function stop(response) {
    stopped = true;
    const retry = response.headers.get('retry-after');
    const until = /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry);
    const resume = Math.max(Date.now() + 60000, until || 0, Number(read(resumeKey, 0)) || 0);
    write(resumeKey, resume);
    return resume;
  }

  // Hold the origin-wide lock through response handling. Never sleep under the lock.
  async function schedule({ group, url, index }) {
    waiting = true;
    try {
      await navigator.locks.request(key + ':queue', async () => {
        if (read(resumeKey, 0) > Date.now()) stopped = true;
        if (stopped || document.hidden || !(group.manual || (auto && !visited.has(url)))) return;
        const previous = stored(url);
        const cached = cache.get(url);
        if (previous && (!group.refreshUrls.has(url) || previous.time !== cached?.time)) {
          cache.set(url, previous);
          for (const panel of panels) panel.refreshUrls.delete(url);
          return;
        }
        if (!group.refreshUrls.has(url) && (fresh(cached) || cached?.retryAt)) return;
        nextStart = Math.max(nextStart, Number(read(nextKey, 0)) || 0);
        if (Date.now() < nextStart) return;
        nextStart = Date.now() + 2000;
        if (!write(nextKey, nextStart)) {
          unavailable = stopped = true;
          return;
        }
        nextPanel = (index + 1) % panels.length;
        active = { owner: group, name: clean(group.items.get(url)[0].textContent), manual: group.manual };
        showActivity(group);
        await lookup(url, previous);
      });
    } catch {
      unavailable = stopped = true;
    } finally {
      active = null;
      waiting = false;
      update();
    }
  }

  async function lookup(url, previous) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let result, retryAt, failure;
    try {
      const request = fetch(url, {
        mode: 'same-origin', redirect: 'error', credentials: 'omit',
        cache: 'no-store', signal: controller.signal
      });
      // Measure from the actual fetch, after the shared reservation and UI work.
      nextStart = Date.now() + 2000;
      write(nextKey, nextStart);
      const response = await request;
      if ([401, 403, 429, 503].includes(response.status) || response.headers.has('retry-after')) {
        retryAt = stop(response);
        failure = `Wiki stopped requests (HTTP ${response.status}).`;
      } else if (response.ok && response.headers.get('content-type')?.startsWith('text/html')) {
        // Template contents are inert. Never mount remote nodes or load their assets.
        const template = document.createElement('template');
        template.innerHTML = await response.text();
        const doc = template.content;
        if (doc.querySelector('#challenge-form, .g-recaptcha, #cf-challenge-running') ||
            /just a moment|access denied|verify you are human/i.test(doc.querySelector('title')?.textContent)) {
          retryAt = stop(response);
          failure = 'Wiki requested access verification.';
        } else {
          result = inspect(doc, url);
        }
      } else failure = response.ok ? 'Response was not HTML.' : `Request failed (HTTP ${response.status}).`;
    } catch {
      failure = controller.signal.aborted ? 'Request timed out after 10 seconds.' : 'Could not load the item page.';
    }
    finally {
      clearTimeout(timeout);
      await withWrites(() => {
        // A detail visit during the request has newer evidence, even for a forced refresh.
        const current = stored(url);
        if (current && (current.time !== previous?.time || current.state !== previous?.state)) {
          cache.set(url, current);
        } else if (result) save(url, result);
        else save(url, unknown(failure), retryAt ?? Date.now() + 5 * 60000);
      });
      for (const group of panels) group.refreshUrls.delete(url);
    }
  }

  function render(link, entry) {
    if (entry && badges.get(link)?.checkedAt === entry.time) return;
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

  function label(el, text, tooltip) {
    if (el.textContent !== text) el.textContent = text;
    if (tooltip && el.title !== tooltip) el.title = tooltip;
  }

  function activityText(group) {
    if (unavailable) return 'Scanning requires browser locks and local storage.';
    if (stopped) return 'Requests stopped by the Wiki. Wait before reloading.';
    if (active?.owner === group) {
      const { owner, name, manual } = active;
      const finishing = manual ? !owner.manual : !auto;
      const mode = manual ? 'Manual scan' : 'Automatic check';
      const queued = group.manual && !manual ? ' · Manual scan queued' : '';
      return `${mode} (${owner.date}) · ${finishing ? 'Finishing' : 'Checking'} ${name}${queued}`;
    }
    if (document.hidden && group.pending) return 'Paused while this page is hidden';
    if (group.complete) return '';
    if (group.manual) return 'Manual scan · Queued';
    return group.pending ? 'Automatic checks · Queued' : '';
  }

  function showActivity(group) {
    const { indicator, activity } = group;
    label(activity, activityText(group));
    const state = stopped ? '' : active?.owner === group ? 'Scanning' :
      group.pending ? (document.hidden ? 'Paused' : 'Queued') : group.complete ? 'Complete' : '';
    if (indicator.dataset.state === state) return;
    group.progress.hidden = state !== 'Scanning' && state !== 'Queued';
    indicator.hidden = !state;
    indicator.dataset.state = state;
    indicator.title = state ? 'Rare Tracker · ' + state : '';
    indicator.setAttribute('aria-label', indicator.title);
  }

  let updateTimer;
  function requestUpdate() {
    if (updateTimer === undefined) updateTimer = setTimeout(update, 0);
  }

  // Rotate dates after each request. Priority only changes the order within a date.
  function update() {
    clearTimeout(updateTimer);
    updateTimer = undefined;
    clearTimeout(timer);
    let job, wakeAt = Infinity;
    const now = Date.now();
    for (let offset = 0; offset < panels.length; offset++) {
      const index = (nextPanel + offset) % panels.length;
      const group = panels[index];
      const { panel, items, check, refresh, toggle } = group;
      const shown = panel.getClientRects().length > 0;
      if (stopped) {
        group.manual = false;
        group.refreshUrls.clear();
      }
      let best = 0, selected;
      let checked = 0, unknown = 0, matches = 0;
      const results = group.filter && new Map();
      for (const [url, links] of items) {
        const entry = group.refreshUrls.has(url) ? undefined : cache.get(url);
        // Keep failures unknown until an explicit refresh, even after cooldown.
        const state = fresh(entry, now) || entry?.retryAt ? entry.state : null;
        if (shown) for (const link of links) render(link, state === 'candidate' && entry);
        if (state) {
          if (!entry.retryAt) wakeAt = Math.min(wakeAt, expires(entry));
          visited.add(url);
          checked++;
          if (state === 'unknown') unknown++;
          if (state === 'candidate') matches++;
          if (state === group.filter) for (const link of links) results.set(link, entry);
          continue;
        }
        // Visibility affects priority within a date, never eligibility across dates.
        if (stopped || !(group.manual || (auto && !visited.has(url)))) continue;
        const score = links.includes(priority) ? 3 :
          auto && links.some(l => visible.has(l)) ? 2 : 1;
        if (score > best) {
          best = score;
          selected = url;
        }
      }
      group.pending = Boolean(selected);
      if (!job && selected) job = { group, url: selected, index };
      group.complete = checked === items.size;
      if (group.complete || stopped) group.manual = false;
      label(group.rareCount, `${matches} Going Rare`);
      label(group.unknownCount, `${unknown} unknown`);
      label(group.checkedCount, `${checked}/${items.size} checked`);
      if (results || group.hidden.size || group.reasons.size) filterRows(group, results);
      if (group.progress.value !== checked) group.progress.value = checked;
      if (group.manual) label(check, 'Cancel scan', 'Stop the manual scan for this tab.');
      else label(check, 'Check this tab', 'Check only the remaining items in this tab.');
      const disableCheck = stopped || group.complete;
      const disableRefresh = stopped || !checked || group.manual;
      if (check.disabled !== disableCheck) check.disabled = disableCheck;
      if (refresh.disabled !== disableRefresh) refresh.disabled = disableRefresh;
      if (auto) label(toggle, 'Disable automatic checks', 'Stop automatic checks across all tabs.');
      else label(toggle, 'Enable automatic checks', 'Automatically check remaining items across all tabs.');
    }
    if (!waiting && !document.hidden && !stopped && job) {
      if (Date.now() < nextStart) {
        wakeAt = Math.min(wakeAt, nextStart);
      } else {
        schedule(job);
      }
    }
    if (!document.hidden && Number.isFinite(wakeAt)) timer = setTimeout(update, Math.max(0, wakeAt - Date.now()));
    for (const group of panels) showActivity(group);
  }

  for (const set of root.querySelectorAll('.yui-navset')) {
    const tabs = set.querySelectorAll(':scope > .yui-nav > li');
    const dates = set.querySelectorAll(':scope > .yui-content > div');
    dates.forEach((panel, i) => {
      const date = tabs[i]?.textContent.trim();
      if (/^\d{1,2}\/\d{1,2}\/\d{2}$/.test(date)) setup(panel, date, tabs[i]);
    });
  }
  window.addEventListener('storage', event => {
    if (event.key === null) {
      auto = false;
      cache.clear();
      oldest = [];
    } else if (event.key === autoKey) {
      auto = read(autoKey, false) === true;
    } else if (event.key === resumeKey) {
      if (read(resumeKey, 0) > Date.now()) stopped = true;
    } else if (event.key.startsWith(itemPrefix)) {
      const url = event.key.slice(itemPrefix.length);
      if (oldest.length) oldest = [];
      if (!tracked.has(url)) return;
      const entry = stored(url);
      if (!entry) return;
      cache.set(url, entry);
      for (const group of panels) group.refreshUrls.delete(url);
    } else return;
    requestUpdate();
  });
  document.addEventListener('visibilitychange', update);
  update();
})();
