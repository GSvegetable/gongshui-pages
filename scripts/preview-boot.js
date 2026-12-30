/* Preview boot queue — v2.0.0
   以前：卡片进入视口（含 320px 预载边距）就立刻把 iframe 的 data-src 变成 src，
   1280×900 首屏会一口气启动 17 个、1920 会到 22 个作品一起下载、编译 shader、
   跑渲染循环，页面要"冷静"两三分钟才顺。
   现在：所有作品排成一条队列，按离视口远近依次启动：
   · 一次最多启动 2 个（触屏 1 个），首屏画完后再开始；
   · 滚动过程中不启动新作品，滚停 180ms 再继续（滚动时不叠加载）；
   · 用户点开 / 键盘打开某件作品时，它立刻插到最前启动；
   · 作品打开期间队列暂停，关掉再继续（打开动画不被后台下载抢资源）；
   · 其余卡片随后在后台一件件铺开（加载完由 portfolio-preview 挂起暂停），
     所以滚到下面时已经是现成的，不会再等第二次。
   作品本身的效果、分辨率、帧率一个字都没动，只是把"什么时候开始加载"排队。 */
(() => {
  'use strict';

  const cards = [...document.querySelectorAll('.preview-card')];
  if (!cards.length) return;

  const coarse = !!window.matchMedia?.('(pointer: coarse)').matches;
  const MAX_CONCURRENT = coarse ? 1 : 2;
  const LOAD_TIMEOUT = 15000;
  const jobs = new Map();
  cards.forEach(card => jobs.set(card, { state: 'idle' }));

  const bootedIframes = new WeakSet();
  let activeLoads = 0;
  let held = false;
  let started = false;
  let scrolling = false;
  let scrollTimer = 0;

  const cardOf = node => node?.closest?.('.preview-card') || null;

  const bootIframe = frame => new Promise(resolve => {
    const src = frame.getAttribute('data-src');
    if (!src || bootedIframes.has(frame)) { resolve(); return; }
    bootedIframes.add(frame);
    frame.dataset.previewBooted = '1';
    // 队列已经决定什么时候加载；这里必须 eager，否则浏览器自己的 lazy 会把离屏预载拦下。
    try { frame.loading = 'eager'; } catch (_) {}
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, LOAD_TIMEOUT);
    frame.addEventListener('load', () => {
      // portfolio-preview.js 之后才装自己的 load 监听；先记下完成标记，避免它漏接。
      frame.dataset.previewLoaded = '1';
      finish();
    }, { once: true });
    frame.addEventListener('error', finish, { once: true });
    frame.src = src;
  });

  const bootEmbed = placeholder => new Promise(resolve => {
    if (placeholder.dataset.previewBooted) { resolve(); return; }
    const src = placeholder.getAttribute('data-embed-src');
    if (!src) { resolve(); return; }
    placeholder.dataset.previewBooted = '1';
    const script = document.createElement('script');
    for (const attr of [...placeholder.attributes]) {
      if (attr.name === 'type' || attr.name === 'data-embed-src' || attr.name === 'data-preview-booted') continue;
      script.setAttribute(attr.name, attr.value);
    }
    // 队列已经掌握时机，嵌入 iframe 也不要再被 lazy 拦一次。
    if (!script.hasAttribute('data-loading')) script.setAttribute('data-loading', 'eager');
    script.src = src;
    script.async = false;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, LOAD_TIMEOUT);
    script.addEventListener('load', finish, { once: true });
    script.addEventListener('error', finish, { once: true });
    placeholder.replaceWith(script);
  });

  const startJob = (card, urgent) => {
    const job = jobs.get(card);
    if (!job || job.state !== 'idle') return false;
    const frames = [...card.querySelectorAll('iframe[data-src]')];
    const embeds = [...card.querySelectorAll('script[type="text/plain"][data-embed-src]')];
    if (!frames.length && !embeds.length) { job.state = 'done'; return false; }
    job.state = 'loading';
    job.urgent = !!urgent;
    activeLoads++;
    card.dispatchEvent(new CustomEvent('site:previewboot', { bubbles: true }));
    const tasks = frames.map(frame => bootIframe(frame))
      .concat(embeds.map(placeholder => bootEmbed(placeholder)));
    Promise.all(tasks).then(() => {
      job.state = 'done';
      activeLoads = Math.max(0, activeLoads - 1);
      pump();
    });
    return true;
  };

  const distanceToViewport = card => {
    const rect = card.getBoundingClientRect();
    const h = window.innerHeight || 1;
    if (rect.bottom >= 0 && rect.top <= h) return 0;
    return rect.top > h ? rect.top - h : -rect.bottom;
  };

  const pickNext = () => {
    let best = null;
    let bestRank = Infinity;
    for (const card of cards) {
      if (!card.isConnected) continue;
      const job = jobs.get(card);
      if (!job || job.state !== 'idle') continue;
      const rank = distanceToViewport(card);
      if (rank < bestRank) { bestRank = rank; best = card; }
    }
    return best;
  };

  function pump () {
    if (!started || held || scrolling || document.hidden) return;
    while (activeLoads < MAX_CONCURRENT) {
      const card = pickNext();
      if (!card) break;
      if (!startJob(card, false)) continue;
    }
  }

  const bootNow = card => {
    if (!card) return;
    const job = jobs.get(card);
    if (!job || job.state !== 'idle') return;
    startJob(card, true);
  };

  // 首屏先把 DOM / CSS 画出来，再开始一件件启动预览。
  const begin = () => {
    if (started) return;
    started = true;
    pump();
  };
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(begin, 200)));

  window.addEventListener('scroll', () => {
    scrolling = true;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => { scrolling = false; pump(); }, 180);
  }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pump(); });

  // 用户点 / 键盘打开：这一件立刻启动，不等队列，也不等滚动停。
  document.addEventListener('click', event => {
    const card = cardOf(event.target);
    if (card) bootNow(card);
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const card = cardOf(event.target);
    if (card) bootNow(card);
  }, true);

  window.sitePreviewBoot = {
    bootNow,
    hold(value) {
      held = !!value;
      if (!held) pump();
    },
    isBooted(card) {
      const job = card && jobs.get(card);
      return !!job && job.state !== 'idle';
    },
    pending() {
      let n = 0;
      jobs.forEach(job => { if (job.state === 'idle') n++; });
      return n;
    },
    get active() { return activeLoads; }
  };
})();
