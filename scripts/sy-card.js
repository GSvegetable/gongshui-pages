/* 3_sy 首页宿主：保持原网格尺寸，单独测量普通卡片尺寸并驱动横向舞台。 */
(() => {
  'use strict';

  const card = document.getElementById('sy-card');
  if (!card) return;

  const grid = card.parentElement;
  const scroll = card.querySelector('.sy-scroll');
  const scene = card.querySelector('.sy-scene');
  const frames = [...card.querySelectorAll('iframe.sy-frame')];
  if (!grid || !scroll || !scene || !frames.length) return;

  const GAP_FALLBACK = 24;
  let fitOverride = null;
  let lastFitBase = 0;
  const measure = () => {
    const reference = [...grid.querySelectorAll('.preview-card:not(.sy-card):not(.hidden)')]
      .find(el => el.getBoundingClientRect().width > 0);
    if (!reference) return;

    const rect = reference.getBoundingClientRect();
    const gridStyle = getComputedStyle(grid);
    const gap = parseFloat(gridStyle.rowGap) || GAP_FALLBACK;
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    if (Math.abs(width - lastFitBase) > 2) {
      fitOverride = null;
      lastFitBase = width;
    }

    card.style.setProperty('--sy-slot-width', `${width}px`);
    card.style.setProperty('--sy-slot-height', `${height}px`);
    card.style.setProperty('--sy-scene-gap', `${gap}px`);
    card.style.setProperty('--sy-stage-height', `${height * 3 + gap * 2}px`);

    // Keep a long, transparent travel canvas, but never use its width as the artwork scale basis.
    const sceneWidth = Math.max(scroll.clientWidth * 2.4, width * 2 + gap);
    scene.style.width = `${sceneWidth}px`;
  };

  measure();
  let resizeFrame = 0;
  const scheduleMeasure = () => {
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      measure();
      syncViewport();
    });
  };

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(scheduleMeasure);
    const reference = grid.querySelector('.preview-card:not(.sy-card):not(.hidden)');
    if (reference) observer.observe(reference);
    observer.observe(grid);
    observer.observe(scroll);
  } else {
    window.addEventListener('resize', scheduleMeasure, { passive: true });
  }
  window.addEventListener('resize', scheduleMeasure, { passive: true });
  window.visualViewport?.addEventListener('resize', scheduleMeasure, { passive: true });

  const buttons = [...card.querySelectorAll('.sy-state-btn')];
  const codeEl = card.querySelector('.sy-code');
  const ORIGIN = (() => {
    try { return new URL(frames[0].getAttribute('src'), location.href).origin; }
    catch (_) { return '*'; }
  })();

  const post = message => {
    frames.forEach(frame => {
      try { frame.contentWindow?.postMessage(message, ORIGIN); }
      catch (_) { /* iframe 尚未就绪 */ }
    });
  };

  const syncViewport = () => {
    const width = scroll.clientWidth;
    const fitBase = Math.max(80, (parseFloat(getComputedStyle(card).getPropertyValue('--sy-slot-width')) || width) - 16);
    const fitWidth = fitOverride || fitBase;
    const frameHeight = parseFloat(getComputedStyle(card).getPropertyValue('--sy-slot-height')) || 190;
    const gap = parseFloat(getComputedStyle(card).getPropertyValue('--sy-scene-gap')) || GAP_FALLBACK;
    post({ type: '3sy:viewport', width, fitWidth, frameHeight, gap });
  };

  const applyState = data => {
    const index = Number(data.index);
    if (!Number.isFinite(index)) return;
    buttons.forEach(button => {
      const active = Number(button.dataset.index) === index;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (codeEl) codeEl.textContent = `ST-0${index + 1}${data.label ? ` ${data.label}` : ''}`;

    // 依据 iframe 内实际渲染出的卡片边界定位两个窗口，不再使用固定跟随比例。
    const bounds = data.frameBounds;
    if (bounds && bounds.top && bounds.bottom) {
      const slotWidth = parseFloat(getComputedStyle(card).getPropertyValue('--sy-slot-width')) || 0;
      const safeWidth = Math.max(0, slotWidth - 16);
      const topCenter = bounds.top.center;
      const bottomCenter = bounds.bottom.center;
      const topLeft = topCenter - slotWidth / 2;
      const bottomLeft = bottomCenter - slotWidth / 2;

      card.querySelector('.sy-frame-outline--top').style.left = `${topLeft}px`;
      card.querySelector('.sy-frame-outline--bottom').style.left = `${bottomLeft}px`;

      // 越界检测：任一窗口内轨道实际宽度超过可用宽度时，标记并请求更紧的布局。
      const measuredWidth = Math.max(bounds.top.width, bounds.bottom.width);
      const overflow = measuredWidth > safeWidth + 1;
      card.toggleAttribute('data-track-overflow', overflow);
      if (overflow) {
        // 若实际渲染边界仍越框，逐轮降低内部 dp 比例，直到两条轨道完全落入卡片窗口。
        const currentFit = fitOverride || safeWidth;
        fitOverride = Math.max(48, currentFit * (safeWidth / measuredWidth) * 0.96);
        syncViewport();
      }

      // 横向视口跟随两组轨道中心；框与轨道同处一个长舞台，滚动时一起移动。
      const center = (topCenter + bottomCenter) / 2;
      const maxScroll = Math.max(0, scene.scrollWidth - scroll.clientWidth);
      const targetScroll = Math.max(0, Math.min(maxScroll, center - scroll.clientWidth / 2));
      scroll.scrollTo({ left: targetScroll, behavior: 'smooth' });
    }
  };

  buttons.forEach(button => {
    button.setAttribute('aria-pressed', button.classList.contains('is-active') ? 'true' : 'false');
    button.addEventListener('click', () => {
      post({ type: '3sy:preset', index: Number(button.dataset.index) });
    });
  });

  window.addEventListener('message', event => {
    if (!frames.some(frame => frame.contentWindow === event.source)) return;
    if (!event.data || event.data.type !== '3sy:state') return;
    applyState(event.data);
  });

  const askState = () => post({ type: '3sy:state' });
  frames.forEach(frame => frame.addEventListener('load', () => {
    syncViewport();
    askState();
  }));
  syncViewport();
  [0, 400, 1200, 2600].forEach(delay => setTimeout(() => {
    syncViewport();
    askState();
  }, delay));
})();