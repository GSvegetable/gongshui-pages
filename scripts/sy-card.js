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

    // Reserve a wide, transparent travel canvas. The visible viewport stays responsive;
    // the iframe scene, both standard-size windows and rails move together inside it.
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

    // 两个标准尺寸窗口跟随轨道横移 35%；轨道位移更大，因此三态仍有明显越界变化。
    if (Number.isFinite(data.frameShiftPx)) {
      const shift = data.frameShiftPx;
      card.querySelectorAll('.sy-frame-outline').forEach(outline => {
        outline.style.left = `${shift}px`;
      });

      // 视口跟随窗口移动，手机上可横向拖动查看，不把整条轨道裁掉。
      const center = shift + (parseFloat(getComputedStyle(card).getPropertyValue('--sy-slot-width')) || 0) / 2;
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
  frames.forEach(frame => frame.addEventListener('load', askState));
  [0, 400, 1200, 2600].forEach(delay => setTimeout(askState, delay));
})();