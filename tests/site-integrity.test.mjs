import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFile(path.join(root, file), 'utf8');

const PAGES = [
  'index.html',
  'login.html',
  'admin.html',
  'privacy.html',
  'auth/confirm.html',
  'auth/confirm/index.html'
];

const isLocal = ref => !/^(https?:|data:|mailto:|tel:|#|\/\/)/.test(ref);
const refsOf = html => [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1]);
const resolveRef = (page, ref) =>
  path.resolve(path.dirname(path.join(root, page)), ref.split('?')[0].split('#')[0]);

test('every local asset referenced by a page exists on disk', async () => {
  const missing = [];
  for (const page of PAGES) {
    const html = await read(page);
    for (const ref of refsOf(html)) {
      if (!isLocal(ref)) continue;
      try {
        await stat(resolveRef(page, ref));
      } catch (_) {
        missing.push(page + ' -> ' + ref);
      }
    }
  }
  assert.deepEqual(missing, []);
});

test('each asset is referenced with exactly one cache version', async () => {
  const versions = new Map();
  for (const page of PAGES) {
    const html = await read(page);
    for (const ref of refsOf(html)) {
      if (!isLocal(ref)) continue;
      const query = ref.split('?')[1] || '';
      const match = query.match(/(?:^|&)v=([^&]+)/);
      if (!match) continue;
      const file = resolveRef(page, ref);
      if (!versions.has(file)) versions.set(file, new Map());
      const seen = versions.get(file);
      if (!seen.has(match[1])) seen.set(match[1], []);
      seen.get(match[1]).push(page);
    }
  }
  const conflicts = [];
  for (const [file, seen] of versions) {
    if (seen.size < 2) continue;
    const detail = [...seen.entries()].map(([version, pages]) => version + ' (' + pages.join(', ') + ')').join(' vs ');
    conflicts.push(path.relative(root, file) + ': ' + detail);
  }
  assert.deepEqual(conflicts, [], 'one cache version per file keeps returning visitors from downloading the same asset twice');
});

test('no shipped script or stylesheet is empty', async () => {
  const empty = [];
  for (const dir of ['scripts', 'styles']) {
    const entries = await readdir(path.join(root, dir), { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !/\.(js|css)$/.test(entry.name)) continue;
      const info = await stat(path.join(root, dir, entry.name));
      if (info.size === 0) empty.push(dir + '/' + entry.name);
    }
  }
  assert.deepEqual(empty, []);
});

test('pixel orbit showcase cache version matches the switcher', async () => {
  const js = await read('scripts/orbit-versions.js');
  const sceneVersion = (js.match(/const SCENE_VERSION = '([^']+)'/) || [])[1];
  assert.ok(sceneVersion, 'SCENE_VERSION not found in scripts/orbit-versions.js');
  const html = await read('index.html');
  const src = (html.match(/showcase\.html\?v=([^&"]+)/) || [])[1];
  assert.equal(src, sceneVersion, 'index.html showcase ?v= must equal SCENE_VERSION, otherwise the card reloads its artwork on every visit');
});

test('detail panels and cards agree', async () => {
  const html = await read('index.html');
  const cardPanels = [...html.matchAll(/data-detail="([^"]+)"/g)].map(match => match[1]);
  const panels = [...html.matchAll(/<section[^>]*class="[^"]*work-detail[^"]*"[^>]*id="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(cardPanels.filter(id => !panels.includes(id)), [], 'cards point at panels that do not exist');
  assert.deepEqual(panels.filter(id => !cardPanels.includes(id)), [], 'detail panels no card can open');
});

test('every work card opens a detail panel that links to the works repository', async () => {
  const html = await read('index.html');
  // Comments mention the card markup as a copy template; they are not cards.
  const markup = html.replace(/<!--[\s\S]*?-->/g, '');
  const cards = [...markup.matchAll(/<article\b[^>]*class="[^"]*preview-card[^"]*"[^>]*>[\s\S]*?<\/article>/g)].map(match => match[0]);
  assert.ok(cards.length >= 12, 'the gallery should list every work, including Pixel Music Box');
  const problems = [];
  for (const tag of cards) {
    const id = (tag.match(/data-id="([^"]+)"/) || [])[1];
    const panelId = (tag.match(/data-detail="([^"]+)"/) || [])[1];
    const source = (tag.match(/data-src="([^"]+)"/) || tag.match(/data-embed-src="([^"]+)"/) || [])[1];
    if (!id || !panelId) { problems.push('card without data-id / data-detail: ' + tag.slice(0, 90)); continue; }
    const inner = tag.slice(tag.indexOf('>') + 1, tag.lastIndexOf('</article>'));
    if (/<article\b/.test(inner)) {
      problems.push(id + ': this card is nested inside another card - a closing </article> is missing on the previous one');
      continue;
    }
    if (!source || !source.startsWith('https://gsvegetable.github.io/gongshui-open-source/')) {
      problems.push(id + ': the card must load the artwork from the works repository');
    }
    const start = html.indexOf('id="' + panelId + '"');
    const panel = start < 0 ? '' : html.slice(start, html.indexOf('</section>', start));
    if (!panel.includes('class="project-link"') || !panel.includes('class="creator-link"')) {
      problems.push(id + ': the detail panel needs both the open-work and view-source links');
    }
  }
  assert.deepEqual(problems, []);
});

test('every page ships a Content Security Policy', async () => {
  const without = [];
  for (const page of PAGES) {
    const html = await read(page);
    if (!/http-equiv="Content-Security-Policy"/.test(html)) without.push(page);
  }
  assert.deepEqual(without, []);
});

test('first paint stays light: work iframes wait for the boot gate and site scripts are deferred', async () => {
  const html = await read('index.html');
  const frames = [...html.matchAll(/<iframe\b[^>]*>/g)].map(match => match[0]);
  const eagerFrames = frames.filter(tag => /\ssrc=/.test(tag));
  assert.deepEqual(eagerFrames, [], 'work iframes must use data-src so 11 artworks do not start at once');
  assert.ok(frames.every(tag => /\sdata-src=/.test(tag)), 'every work iframe keeps its address in data-src');
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="[^"]+"[^>]*>/g)].map(match => match[0]);
  const blocking = scripts.filter(tag => !/\sdefer\b/.test(tag) && !/type="text\/plain"/.test(tag));
  assert.deepEqual(blocking, [], 'site scripts must not block HTML parsing');
  const embedScripts = [...html.matchAll(/<script\b[^>]*data-embed-src="[^"]+"[^>]*>/g)].map(match => match[0]);
  assert.ok(embedScripts.length >= 3, 'the three cross-site embeds stay as placeholders for the boot gate');
  assert.ok(embedScripts.every(tag => /type="text\/plain"/.test(tag)), 'embed placeholders must not execute before the gate');
});

test('removed dead scripts are no longer referenced', async () => {
  const removed = ['portfolio-actions.js', 'sy-card.js', 'site-loader.js'];
  const stale = [];
  for (const page of PAGES) {
    const html = await read(page);
    for (const name of removed) if (html.includes(name)) stale.push(page + ' -> ' + name);
  }
  assert.deepEqual(stale, []);
});

test('preview boot is a limited queue and opening a work parks the rest', async () => {
  const boot = await read('scripts/preview-boot.js');
  const main = await read('scripts/main.js');
  const pp = await read('scripts/portfolio-preview.js');
  assert.match(boot, /const MAX_CONCURRENT = coarse \? 1 : 2/, 'previews start one or two at a time, never the whole gallery');
  assert.match(boot, /window\.sitePreviewBoot = /, 'the boot queue exposes a small control surface');
  assert.match(boot, /hold\(value\)/, 'the queue can be held while a work is open');
  assert.match(boot, /site:previewboot/, 'cards announce when they actually start loading');
  assert.match(boot, /frame\.loading = 'eager'/, 'queued off-screen previews are not deferred again by native lazy loading');
  assert.match(main, /window\.sitePreviewBoot\?\.hold\?\.\(true\)/, 'opening a work holds the background boot queue');
  assert.match(main, /window\.sitePreviewActivity\?\.pauseAllExcept\?\./, 'opening a work pauses every other preview immediately');
  assert.match(main, /window\.sitePreviewBoot\?\.bootNow\?\.\(toCard\)/, 'switching to the next work prioritises its boot');
  assert.match(pp, /scrollLock/, 'scrolling parks preview frames');
  assert.match(pp, /pauseAllExceptPreviews/, 'the host can park previews before the next frame');
  assert.match(pp, /window\.sitePreviewActivity = /, 'the pause API is exposed to main.js');
  assert.match(pp, /site:previewboot/, 'loading timeouts start when a preview actually starts loading');
});

test('the render cap is a ceiling, not a floor: it never walks back up to every work', async () => {
  const js = await read('scripts/portfolio-preview.js');
  assert.match(js, /const MAX_ACTIVE = /, 'the number of works allowed to render at once must be a constant');
  assert.ok(!/\blet ceiling\b/.test(js), 'the old adaptive ceiling that climbed to every visible work must stay gone');
  assert.match(js, /budget < MAX_ACTIVE/, 'recovery must stay capped at MAX_ACTIVE; the sampler cannot see the cost inside cross-origin artwork iframes');
  assert.match(js, /previewCards\.filter\(isAnimating\)/, 'an open work must park every other work');
  assert.match(js, /armRotation\(\)/, 'idle cards rotate into the active group so the gallery keeps moving');
});

test('opening a work is a slower, curved move and the detail panel shares its clock', async () => {
  const css = await read('styles/style.css');
  const detail = await read('styles/detail-card.css');
  const js = await read('scripts/main.js');
  const base = parseFloat((css.match(/--dur:\s*([0-9.]+)ms/) || [])[1]);
  const enter = parseFloat((css.match(/--dur-enter:\s*([0-9.]+)ms/) || [])[1]);
  assert.ok(enter > base, 'opening should be slower than the base rhythm');
  assert.match(detail, /body\.viewing:not\(\.artwork-only\) \.work-detail\.is-active \{[\s\S]*?var\(--dur-enter\)/,
    'the detail panel must enter on the same --dur-enter clock as the card');
  assert.match(css, /body\.viewing::before \{[^}]*transition-duration: var\(--dur-enter\)/,
    'the mask must fade in on the opening clock too');
  assert.match(js, /const arcFrames = \(first, last\) =>/, 'the open move must follow an arc, not a straight line');
  assert.match(js, /\{ duration: getEnterDuration\(\), arc: true \}/, 'openWork must ask for the slower, arced move');
});

test('the copy-prompt button always has a prompt to copy', async () => {
  const html = await read('index.html');
  const ids = [...html.matchAll(/data-prompt-copy="([^"]+)"/g)].map(match => match[1]);
  assert.ok(ids.length >= 24, 'most works should offer their prompt');
  const missing = [];
  for (const id of ids) {
    try {
      await stat(path.join(root, 'prompts', id + '.json'));
    } catch (_) {
      missing.push(id);
    }
  }
  assert.deepEqual(missing, [], 'every copy-prompt button needs a prompts/<work>.json file');
  assert.match(html, /<script defer src="\.\/scripts\/prompt-copy\.js\?v=[^"]+"><\/script>/,
    'the prompt script must load deferred and with a cache version');
  const js = await read('scripts/prompt-copy.js');
  assert.match(js, /fetch\('\.\/prompts\/'/, 'the prompt must be fetched on demand, not shipped inside the first paint');
  const entries = await readdir(path.join(root, 'prompts'));
  for (const name of entries) {
    const entry = JSON.parse(await read(path.join('prompts', name)));
    assert.ok(entry.zh && entry.en, name + ' must carry both languages');
    assert.ok(entry.zh.length > 900 && entry.en.length > 900, name + ' looks too thin to rebuild a work');
    assert.ok(!/https?:\/\//.test(entry.zh) && !/https?:\/\//.test(entry.en), name + ' must not carry links');
  }
});

test('the gallery is reshuffled on every load and detail panels carry no index number', async () => {
  const html = await read('index.html');
  const shuffleAt = html.indexOf('./scripts/shuffle-works.js?v=');
  const bootAt = html.indexOf('./scripts/preview-boot.js?v=');
  assert.ok(shuffleAt > 0, 'index.html loads scripts/shuffle-works.js');
  assert.ok(bootAt > shuffleAt, 'the shuffle must run before preview-boot.js / main.js read the DOM order');
  assert.match(html, /<script defer src="\.\/scripts\/shuffle-works\.js\?v=[^"]+"><\/script>/,
    'the shuffle script must be deferred and cache-versioned');
  const js = await read('scripts/shuffle-works.js');
  assert.match(js, /Math\.random/, 'the gallery order must be re-randomised on every load');
  assert.match(js, /appendChild|append\(|insertBefore|prepend/, 'cards must actually be moved in the DOM');
  assert.ok(!/localStorage|sessionStorage|cookie/.test(js), 'the shuffle must not be persisted across visits');
  assert.ok(!/detail-index/.test(html), 'detail panels must not show the little index number any more');
  const panels = [...html.matchAll(/<section[^>]*class="[^"]*work-detail[^"]*"[^>]*>[\s\S]*?<\/section>/g)].map(m => m[0]);
  assert.ok(panels.length >= 24, 'detail panels found');
  for (const panel of panels) {
    assert.ok(!/<span[^>]*>\s*\d+\s*<\/span>/.test(panel), 'no numbered badge at the top of a detail panel');
  }
});

test('detail panels say when the work last changed and where to submit one', async () => {
  const html = await read('index.html');
  const panels = [...html.matchAll(/<section[^>]*class="[^"]*work-detail[^"]*"[^>]*>[\s\S]*?<\/section>/g)].map(m => m[0]);
  assert.ok(panels.length >= 24, 'detail panels found');
  for (const panel of panels) {
    assert.match(
      panel,
      /<p class="detail-meta"><span class="detail-meta-label" data-i18n="detail\.updated">[^<]+<\/span> <time class="detail-updated" datetime="\d{4}-\d{2}-\d{2}">\d{4}-\d{2}-\d{2}<\/time><\/p>/,
      'every detail panel carries a "latest version updated" line with a real date'
    );
    assert.match(
      panel,
      /<a class="submit-link" href="https:\/\/x\.com\/messages\/compose\?recipient_id=\d+" target="_blank" rel="noopener noreferrer">/,
      'every detail panel links to the author DM box for submissions'
    );
  }
});

test('the action row is two columns and the panel can step to the previous or next work', async () => {
  const html = await read('index.html');
  const css = await read('styles/detail-card.css');
  const js = await read('scripts/main.js');
  assert.match(css, /grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/, 'detail actions sit two per row');
  assert.match(css, /\.detail-nav-btn\s*\{/, 'the previous / next buttons are styled like the other paper keys');
  assert.match(js, /const switchWork = \(target, dir\) =>/, 'main.js can swap the open work for its neighbour');
  assert.match(js, /const buildDetailNav = \(\) =>/, 'every detail panel gets the previous / next pair');
  assert.match(js, /ArrowLeft/, 'arrow keys step between works while one is open');
  assert.match(js, /detail-nav-btn\[data-nav=/, 'focus follows the same direction after a step');
  assert.match(html, /<script defer src="\.\/scripts\/main\.js\?v=[^"]+"><\/script>/, 'main.js stays deferred and cache-versioned');
  assert.match(html, /<link rel="stylesheet" href="\.\/styles\/detail-card\.css\?v=[^"]+" \/>/, 'detail-card.css stays cache-versioned');
});

test('the utility menu orders the gallery and switches layout without touching the DOM', async () => {
  const html = await read('index.html');
  const js = await read('scripts/main.js');
  const css = await read('styles/utility-menu.css');
  const i18n = await read('scripts/home-page.js');
  assert.match(html, /<div class="utility-menu" id="utility-menu" role="menu"/, 'the top-right button opens a dropdown menu');
  assert.match(html, /aria-controls="utility-menu"/, 'the menu button points at its menu');
  for (const key of ['random', 'updated-desc', 'updated-asc', 'size-desc', 'size-asc']) {
    assert.ok(html.includes('data-sort-option="' + key + '"'), 'sort option ' + key + ' is offered');
  }
  for (const key of ['auto', 'more']) {
    assert.ok(html.includes('data-layout-option="' + key + '"'), 'layout option ' + key + ' is offered');
  }
  assert.match(html, /class="utility-menu-submit"/, 'the menu links to the submission DM');
  assert.match(html, /<link rel="stylesheet" href="\.\/styles\/utility-menu\.css\?v=[^"]+" \/>/, 'utility-menu.css stays cache-versioned');
  const cards = [...html.matchAll(/<article\b[^>]*data-id="([^"]+)"[^>]*data-lines="(\d+)"/g)];
  assert.equal(cards.length, 28, 'every work card carries its source line count');
  assert.ok(cards.every(([, , n]) => Number(n) > 0), 'every line count is a positive number');
  const body = (js.match(/const reorderCards = ordered => \{[\s\S]*?\n  \};/) || [''])[0];
  assert.ok(body, 'main.js defines reorderCards');
  assert.match(body, /style\.order/, 'cards are reordered with CSS order');
  assert.ok(!/appendChild|insertBefore|prepend/.test(body), 'sorting must not move DOM nodes: that would reload the work iframes');
  assert.match(js, /work\.panel\?\.querySelector\('\.detail-updated'\)/, 'the date sort reads the panel timestamp');
  assert.match(js, /dataset\.lines/, 'the size sort reads the line count baked into the card');
  assert.match(css, /\.utility-option\.is-active/);
  for (const key of ['sort.random', 'sort.updated.desc', 'sort.updated.asc', 'sort.size.desc', 'sort.size.asc', 'menu.layout']) {
    assert.ok(i18n.includes("'" + key + "'"), key + ' must be translated');
  }
});
