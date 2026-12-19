/* Preview boot gate — v1.0.0
   首屏不再一次性启动全部 11 个作品。
   只有卡片进入视口（含 320px 预载边距）时，才把 iframe 的 data-src 变成 src、
   把嵌入占位 <script type="text/plain"> 变成真正执行的脚本。
   用户点击 / 键盘打开某张卡片时立刻放行，不等滚动。
   任何一个作品都不该在首屏之外的地方偷偷建连、跑渲染循环。 */
(() => {
  'use strict';

  const MARGIN = '320px 0px';
  const bootedIframes = new WeakSet();

  const bootIframe = frame => {
    if (bootedIframes.has(frame)) return;
    const src = frame.getAttribute('data-src');
    if (!src) return;
    bootedIframes.add(frame);
    frame.dataset.previewBooted = '1';
    // Record completion before the navigation starts. portfolio-preview.js runs after
    // this script, so a small, fast artwork document can finish loading before the
    // host adapter gets a chance to attach its own load listener.
    frame.addEventListener('load', () => { frame.dataset.previewLoaded = '1'; }, { once: true });
    frame.src = src;
  };

  const bootEmbed = placeholder => {
    if (placeholder.dataset.previewBooted) return;
    const src = placeholder.getAttribute('data-embed-src');
    if (!src) return;
    placeholder.dataset.previewBooted = '1';
    const script = document.createElement('script');
    for (const attr of [...placeholder.attributes]) {
      if (attr.name === 'type' || attr.name === 'data-embed-src' || attr.name === 'data-preview-booted') continue;
      script.setAttribute(attr.name, attr.value);
    }
    script.src = src;
    // Dynamic scripts default to async; keep them in DOM order (globe → corridor → liquid).
    script.async = false;
    placeholder.replaceWith(script);
  };

  const bootCard = card => {
    card.querySelectorAll('iframe[data-src]').forEach(bootIframe);
    card.querySelectorAll('script[type="text/plain"][data-embed-src]').forEach(bootEmbed);
  };

  const cards = [...document.querySelectorAll('.preview-card')];

  if (!('IntersectionObserver' in window)) {
    cards.forEach(bootCard);
    return;
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      observer.unobserve(entry.target);
      bootCard(entry.target);
    });
  }, { rootMargin: MARGIN });

  cards.forEach(card => observer.observe(card));

  // Explicit intent wins: opening a card boots it immediately even before smooth scrolling lands.
  const bootFromEvent = event => {
    const card = event.target && event.target.closest && event.target.closest('.preview-card');
    if (card) bootCard(card);
  };
  document.addEventListener('click', bootFromEvent, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') bootFromEvent(event);
  }, true);
})();
