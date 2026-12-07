/* 画廊启动：随机排序 + 分批启动嵌入作品。
   放在 #works 之后、main.js 之前，作为同步外部脚本执行（CSP 不允许内联脚本）。 */
(() => {
  'use strict';
  const grid = document.getElementById('works');
  if (!grid) return;

  /* ---------- 1. 随机排序 ----------
     只改 CSS order，不动 DOM：移动 iframe 会让它重新加载。
     种子存在 sessionStorage：同一次访问里顺序稳定，新开页面才重排。 */
  try {
    const cards = [...grid.querySelectorAll(':scope > .preview-card')];
    let seed = 0;
    try { seed = Number(sessionStorage.getItem('works-seed')) || 0; } catch (_) {}
    if (!seed) {
      seed = (Math.floor(Math.random() * 4294967295) + 1) >>> 0;
      try { sessionStorage.setItem('works-seed', String(seed)); } catch (_) {}
    }
    let a = seed;
    const rng = () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    cards.forEach((card, i) => { card.style.order = String(i + 1); });
  } catch (_) {}

  /* ---------- 2. 嵌入作品分批启动 ----------
     index.html 里 3 个 embed.js 写成了 type="text/plain" 的占位脚本，
     这里等它们滚到视口附近再换成真正的脚本：
     · 不再同步阻塞页面解析；
     · runtime 的 30 秒超时从真正开始加载时才算，屏幕外的作品不会被误判失败；
     · 同时最多启动 2 个，避免一次拉起一堆 WebGL。 */
  const holders = [...grid.querySelectorAll('script[type="text/plain"][data-embed-src]')];

  const spawn = source => {
    const script = document.createElement('script');
    [...source.attributes].forEach(attr => {
      if (attr.name === 'type' || attr.name === 'src' || attr.name === 'data-embed-state') return;
      script.setAttribute(attr.name, attr.value);
    });
    script.setAttribute('data-embed-state', 'active');
    script.src = source.getAttribute('data-embed-src');
    source.replaceWith(script);
    return script;
  };

  const MAX_PARALLEL = 2;
  const queue = [];
  const byCard = new Map();
  let running = 0;

  const isPending = holder => holder.isConnected && holder.getAttribute('type') === 'text/plain';
  const distance = holder => {
    const card = holder.closest('.preview-card');
    if (!card) return 0;
    const r = card.getBoundingClientRect();
    if (r.top > window.innerHeight) return r.top - window.innerHeight;
    if (r.bottom < 0) return -r.bottom;
    return 0;
  };

  function start(holder) {
    const card = holder.closest('.preview-card');
    const mount = card && card.querySelector('.preview-mount');
    spawn(holder);
    running += 1;
    let released = false;
    let timer = 0;
    const release = () => {
      if (released) return;
      released = true;
      clearInterval(timer);
      running -= 1;
      pump();
    };
    timer = setInterval(() => {
      if (!mount || mount.classList.contains('is-loaded') || mount.classList.contains('is-load-error')) release();
    }, 300);
    setTimeout(release, 10000);
  }

  function pump() {
    while (running < MAX_PARALLEL && queue.length) {
      queue.sort((x, y) => distance(x) - distance(y));
      const holder = queue.shift();
      if (isPending(holder)) start(holder);
    }
  }

  let observer = null;
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        const holder = byCard.get(entry.target);
        if (holder && isPending(holder)) queue.push(holder);
      });
      pump();
    }, { rootMargin: '320px 0px' });
  }

  const wanted = (() => {
    try { return new URLSearchParams(location.search).get('work'); } catch (_) { return null; }
  })();

  holders.forEach(holder => {
    const card = holder.closest('.preview-card');
    if (!card) { start(holder); return; }
    byCard.set(card, holder);
    if (wanted && card.dataset.id === wanted) { start(holder); return; }
    if (observer) observer.observe(card);
    else queue.push(holder);
  });
  if (!observer) pump();

  // 访客点开 / 聚焦了还没排到队的作品：立刻启动，不用再等。
  const startNow = event => {
    const card = event.target.closest && event.target.closest('.preview-card');
    const holder = card && byCard.get(card);
    if (holder && isPending(holder)) start(holder);
  };
  grid.addEventListener('click', startNow, true);
  grid.addEventListener('focusin', startNow, true);

  // 超时后的重试入口：用同样的属性重新生成一份脚本。
  window.siteGalleryBoot = {
    reactivate(card) {
      const active = card && card.querySelector('script[data-embed-src][data-embed-state="active"]');
      if (!active) return false;
      spawn(active);
      return true;
    }
  };
})();
