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
  const measure = () => {
    const reference = [...grid.querySelectorAll('.preview-card:not(.sy-card):not(.hidden)')]
      .find(el => el.getBoundingClientRect().width > 0);
    if (!reference) return;

    const rect = reference.getBoundingClientRect();
    const gridStyle = getComputedStyle(grid);
    const gap = parseFloat(gridStyle.rowGap) || GAP_FALLBACK;
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);

    card.style.setProperty('--sy-slot-width', `${width}px`);
    card.style.setProperty('--sy-slot-height', `${height}px`);
    card.style.setProperty('--sy-scene-gap', `${gap}px`);
    card.style.setProperty('--sy-stage-height', `${height * 3 + gap * 2}px`);

    // Scene is at least two standard card widths, giving the complete track room to travel.
    const sceneWidth = Math.max(scroll.clientWidth, width * 2 + gap);
    scene.style.width = `${sceneWidth}px`;
  };

  measure();
  let resizeFrame = 0;
  const scheduleMeasure = () => {
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      measure();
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

  const applyState = data => {
    const index = Number(data.index);
    if (!Number.isFinite(index)) return;
    buttons.forEach(button => {
      const active = Number(button.dataset.index) === index;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if (codeEl) codeEl.textContent = `ST-0${index + 1}${data.label ? ` ${data.label}` : ''}`;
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
  frames.forEach(frame => frame.addEventListener('load', askState));
  [0, 400, 1200, 2600].forEach(delay => setTimeout(askState, delay));
})();