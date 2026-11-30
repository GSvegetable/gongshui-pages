/* 3_sy 双轨卡片空间 · 蒸汽朋克双舱宿主 (v3)

   这一版推翻重建，解决旧版的几个根因问题：
   · 舱框 / 凹槽 / 蒸汽管 / 横向滚动，全部由同一套弹簧驱动（参数和轨道 iframe 里的状态弹簧一致），
     不再用「CSS 过渡 + 浏览器 smooth 滚动 + iframe 自己的动画」三套互不相干的时间轴。
   · 每个状态的轨道边界第一次量到后缓存；之后点按钮，舱框立刻和 iframe 同时起步，不再等它停稳才追上去。
   · 越界缩放最多重试 3 次，且每次重试都会重新量一遍；不会无限缩小，也不会量一次错一辈子。
   · 量格子尺寸用 offsetWidth / offsetHeight（不受 FLIP 动画 transform 影响），
     并且跳过正在展开 / 收起的卡片，保证拿到的是真正的单格尺寸。
   · 用户手动横向滑动时立刻放弃自动跟随，不再和手指抢滚动。
   · 去掉 setTimeout 轮询，改为 load 事件 + 少量兜底重试，一拿到状态就停。

   协议没变（iframe 那边不用动）：
     宿主 → 轨道  { type:'3sy:viewport', width, fitWidth, frameHeight, gap }
                  { type:'3sy:preset', index }   { type:'3sy:state' }
     轨道 → 宿主  { type:'3sy:state', index, label, frameBounds:{ top, bottom } } */
(() => {
  'use strict';

  const card = document.getElementById('sy-card');
  if (!card) return;

  const grid = card.parentElement;
  const scroll = card.querySelector('.sy-scroll');
  const scene = card.querySelector('.sy-scene');
  const frame = card.querySelector('iframe.sy-frame');
  const bayTop = card.querySelector('.sy-frame-outline--top');
  const bayBottom = card.querySelector('.sy-frame-outline--bottom');
  const info = card.querySelector('.sy-info');
  if (!grid || !scroll || !scene || !frame || !bayTop || !bayBottom) return;

  card.classList.add('sy-rig');

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const PAD = 10;                     // 与 CSS 的 --sy-pad 一致
  const GAP_FALLBACK = 24;
  const SPRING_K = 46;                // 与轨道 iframe 的状态弹簧一致（临界阻尼）
  const SPRING_C = 13.6;
  const NEEDLE = [-55, 0, 55];        // 压力表指针：EDGE / LEFT / RIGHT

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const reduceMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const svgEl = (name, attrs) => {
    const el = document.createElementNS(SVG_NS, name);
    if (attrs) for (const key in attrs) el.setAttribute(key, attrs[key]);
    return el;
  };

  /* ================================================================== 搭建舞台 */

  // 齿轮：描边虚线当齿，一个 symbol 复用
  if (!document.getElementById('sy-gear-sym')) {
    const sprite = svgEl('svg', { width: '0', height: '0', 'aria-hidden': 'true', focusable: 'false' });
    sprite.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    sprite.innerHTML =
      '<symbol id="sy-gear-sym" viewBox="0 0 64 64">' +
      '<circle cx="32" cy="32" r="26" fill="none" stroke="#17110a" stroke-width="12" stroke-dasharray="12 8.4" stroke-dashoffset="0.9"/>' +
      '<circle cx="32" cy="32" r="26" fill="none" stroke="currentColor" stroke-width="9" stroke-dasharray="10.2 10.2"/>' +
      '<circle cx="32" cy="32" r="23.5" fill="#17110a"/>' +
      '<circle cx="32" cy="32" r="21.5" fill="currentColor"/>' +
      '<circle cx="32" cy="32" r="13" fill="none" stroke="#17110a" stroke-width="2" stroke-dasharray="4.1 4.1" opacity=".55"/>' +
      '<circle cx="32" cy="32" r="7" fill="#17110a"/>' +
      '<circle cx="32" cy="32" r="3" fill="currentColor"/>' +
      '</symbol>';
    card.prepend(sprite);
  }

  const makeGear = cls => {
    const svg = svgEl('svg', { class: `sy-gear ${cls}`, viewBox: '0 0 64 64', 'aria-hidden': 'true', focusable: 'false' });
    const use = svgEl('use');
    use.setAttribute('href', '#sy-gear-sym');
    svg.append(use);
    return svg;
  };

  const decorateBay = (bay, label, gearClass) => {
    const rivets = document.createElement('i');
    rivets.className = 'sy-rivets';
    const plate = document.createElement('span');
    plate.className = 'sy-plate';
    plate.textContent = label;
    bay.setAttribute('aria-hidden', 'true');
    bay.append(rivets, plate, makeGear(gearClass));
  };
  decorateBay(bayTop, 'RAIL · I', 'sy-gear--top');
  decorateBay(bayBottom, 'RAIL · II', 'sy-gear--bottom');

  // 凹槽：放在 iframe 下面，窗口才有深色底
  const makeWell = cls => {
    const well = document.createElement('div');
    well.className = `sy-well ${cls}`;
    well.setAttribute('aria-hidden', 'true');
    scene.insertBefore(well, frame);
    return well;
  };
  const wellTop = makeWell('sy-well--top');
  const wellBottom = makeWell('sy-well--bottom');

  // 蒸汽管：两根，S 形连接上下两舱，放在 iframe 下面，轨道骑在管子上
  const pipeSvg = svgEl('svg', { class: 'sy-pipes', 'aria-hidden': 'true', focusable: 'false' });
  const pipes = [-1, 1].map(side => {
    const parts = {
      shadow: svgEl('path', { class: 'sy-pipe-shadow' }),
      body: svgEl('path', { class: 'sy-pipe-body' }),
      ring: svgEl('path', { class: 'sy-pipe-ring', 'stroke-dasharray': '3 37' }),
      ringHi: svgEl('path', { class: 'sy-pipe-ringhi', 'stroke-dasharray': '1 39', 'stroke-dashoffset': '-1' }),
      shine: svgEl('path', { class: 'sy-pipe-shine' }),
      flangeTop: svgEl('line', { class: 'sy-flange' }),
      flangeTopHi: svgEl('line', { class: 'sy-flange-hi' }),
      flangeBottom: svgEl('line', { class: 'sy-flange' }),
      flangeBottomHi: svgEl('line', { class: 'sy-flange-hi' }),
    };
    const group = svgEl('g');
    group.append(...Object.values(parts));
    pipeSvg.append(group);
    return { side, parts };
  });
  scene.insertBefore(pipeSvg, frame);

  // 压力表：指针指向当前状态
  const buttons = [...card.querySelectorAll('.sy-state-btn')];
  const codeEl = card.querySelector('.sy-code');
  const labels = buttons.map(button => (button.lastChild?.textContent || '').trim());
  if (info) {
    const gauge = svgEl('svg', { class: 'sy-gauge', viewBox: '0 0 32 32', 'aria-hidden': 'true', focusable: 'false' });
    gauge.innerHTML =
      '<circle cx="16" cy="16" r="14.5" fill="#f5ecd9" stroke="#7a4a14" stroke-width="2"/>' +
      '<path d="M8.2 23.8A11 11 0 1 1 23.8 23.8" fill="none" stroke="#7a4a14" stroke-width="1.2" stroke-dasharray="1.6 3.1"/>' +
      '<g class="sy-needle"><line x1="16" y1="17" x2="16" y2="6.5" stroke="#b3281c" stroke-width="1.8" stroke-linecap="round"/></g>' +
      '<circle cx="16" cy="16" r="2.4" fill="#17110a"/>';
    info.insertBefore(gauge, info.firstChild);
  }

  /* ================================================================== 度量 */

  let M = { slotW: 280, slotH: 190, gap: GAP_FALLBACK, vw: 0 };
  let fitOverride = null;
  let fitTries = 0;
  let lastSig = '';
  const cache = new Map();            // 状态序号 → 该状态下量到的轨道边界

  // 真正的"单格"：第一张可见、不在展开/收起途中的普通作品卡（展开时用留在原位的占位卡）。
  const pickReference = () => [...grid.querySelectorAll('.preview-card')].find(el =>
    el !== card &&
    !el.classList.contains('hidden') &&
    !el.classList.contains('is-open') &&
    !el.classList.contains('is-closing') &&
    el.offsetWidth > 0 && el.offsetHeight > 0);

  const measure = () => {
    const ref = pickReference();
    if (!ref) return false;
    const gap = parseFloat(getComputedStyle(grid).rowGap) || GAP_FALLBACK;
    const next = { slotW: ref.offsetWidth, slotH: ref.offsetHeight, gap, vw: scroll.clientWidth };
    const changed = Math.abs(next.slotW - M.slotW) > 0.5 || Math.abs(next.slotH - M.slotH) > 0.5 ||
      Math.abs(next.gap - M.gap) > 0.5 || Math.abs(next.vw - M.vw) > 0.5;
    if (Math.abs(next.slotW - M.slotW) > 2) { fitOverride = null; fitTries = 0; }
    M = next;

    const stageH = M.slotH * 3 + M.gap * 2 + PAD;
    card.style.setProperty('--sy-slot-width', `${M.slotW}px`);
    card.style.setProperty('--sy-slot-height', `${M.slotH}px`);
    card.style.setProperty('--sy-scene-gap', `${M.gap}px`);
    card.style.setProperty('--sy-pad', `${PAD}px`);
    card.style.setProperty('--sy-stage-height', `${stageH}px`);

    // 长舞台只增加可移动的空间，不当作轨道缩放的基准。
    const sceneW = Math.max(scroll.clientWidth * 2.4, M.slotW * 2 + M.gap);
    scene.style.width = `${sceneW}px`;
    pipeSvg.setAttribute('width', sceneW);
    pipeSvg.setAttribute('height', stageH);
    pipeSvg.setAttribute('viewBox', `0 0 ${sceneW} ${stageH}`);
    return changed;
  };

  /* ================================================================== 与轨道 iframe 通信 */

  const ORIGIN = (() => {
    try { return new URL(frame.getAttribute('src'), location.href).origin; }
    catch (_) { return '*'; }
  })();
  const post = message => {
    try { frame.contentWindow?.postMessage(message, ORIGIN); }
    catch (_) { /* iframe 还没就绪 */ }
  };
  const askState = () => post({ type: '3sy:state' });

  const syncViewport = () => {
    const width = scroll.clientWidth;
    const fitWidth = fitOverride || Math.max(80, M.slotW - 16);
    const sig = `${width}|${Math.round(fitWidth)}|${M.slotH}|${M.gap}`;
    if (sig !== lastSig) { lastSig = sig; cache.clear(); }   // 视口变了，缓存的边界就过期了
    post({ type: '3sy:viewport', width, fitWidth, frameHeight: M.slotH, gap: M.gap });
  };

  /* ================================================================== 弹簧：舱框 / 管路 / 滚动同步运动 */

  const body = () => ({ x: 0, v: 0, to: 0 });
  const bodies = { top: body(), bottom: body(), scroll: body() };
  let ready = false;
  let scrollFollow = false;
  let raf = 0;
  let lastT = 0;

  const step = (b, dt) => {
    let rest = dt;
    while (rest > 0) {
      const h = Math.min(rest, 1 / 120);
      b.v += ((b.to - b.x) * SPRING_K - b.v * SPRING_C) * h;
      b.x += b.v * h;
      rest -= h;
    }
  };

  const drawPipes = () => {
    if (!ready) return;
    const pw = clamp(M.slotW * 0.045, 6, 12);
    const off = M.slotW * 0.2;
    const y0 = M.slotH - 2;                         // 管子两端藏到舱框下面
    const y1 = 2 * (M.slotH + M.gap) + 2;
    const ym = (y0 + y1) / 2;
    const cxTop = bodies.top.x + M.slotW / 2;
    const cxBottom = bodies.bottom.x + M.slotW / 2;
    const half = pw / 2 + 4;
    for (const { side, parts } of pipes) {
      const x1 = (cxTop + side * off).toFixed(1);
      const x2 = (cxBottom + side * off).toFixed(1);
      const d = `M${x1} ${y0} C${x1} ${ym} ${x2} ${ym} ${x2} ${y1}`;
      const width = {
        shadow: pw + 4, body: pw, ring: pw + 4, ringHi: pw + 2, shine: Math.max(1.5, pw * 0.22),
      };
      for (const key in width) {
        parts[key].setAttribute('d', d);
        parts[key].setAttribute('stroke-width', width[key]);
      }
      parts.shine.setAttribute('transform', `translate(${(-pw * 0.2).toFixed(1)} 0)`);
      const fy0 = M.slotH + 5;
      const fy1 = y1 - 7;
      const line = (el, x, y, w) => {
        el.setAttribute('x1', (+x - half).toFixed(1));
        el.setAttribute('x2', (+x + half).toFixed(1));
        el.setAttribute('y1', y);
        el.setAttribute('y2', y);
        el.setAttribute('stroke-width', w);
      };
      line(parts.flangeTop, x1, fy0, 5);
      line(parts.flangeTopHi, x1, fy0, 1.6);
      line(parts.flangeBottom, x2, fy1, 5);
      line(parts.flangeBottomHi, x2, fy1, 1.6);
    }
  };

  const render = () => {
    const topT = `translate3d(${bodies.top.x}px,0,0)`;
    const bottomT = `translate3d(${bodies.bottom.x}px,0,0)`;
    bayTop.style.transform = topT;
    wellTop.style.transform = topT;
    bayBottom.style.transform = bottomT;
    wellBottom.style.transform = bottomT;
    drawPipes();
    if (scrollFollow) scroll.scrollLeft = bodies.scroll.x;
  };

  const tick = now => {
    raf = 0;
    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 1 / 60);
    lastT = now;
    let moving = false;
    for (const key of ['top', 'bottom', 'scroll']) {
      if (key === 'scroll' && !scrollFollow) continue;
      const b = bodies[key];
      step(b, dt);
      if (Math.abs(b.to - b.x) < 0.4 && Math.abs(b.v) < 3) {
        b.x = b.to;
        b.v = 0;
        if (key === 'scroll') { scroll.scrollLeft = b.x; scrollFollow = false; }
      } else {
        moving = true;
      }
    }
    render();
    if (moving) raf = requestAnimationFrame(tick);
    else lastT = 0;
  };
  const kick = () => {
    if (raf) return;
    lastT = 0;
    raf = requestAnimationFrame(tick);
  };

  // 用户自己滑动时，马上放弃自动跟随。
  ['pointerdown', 'touchstart', 'wheel', 'keydown'].forEach(type =>
    scroll.addEventListener(type, () => { scrollFollow = false; }, { passive: true }));

  /** 把舱框、管路和横向视口送到某个状态的轨道边界。 */
  const goTo = (bounds, { snap = false } = {}) => {
    const topB = bounds.top || bounds.bottom;
    const bottomB = bounds.bottom || bounds.top;
    if (!topB || !bottomB) return;
    const half = M.slotW / 2;
    const maxScroll = Math.max(0, scroll.scrollWidth - scroll.clientWidth);
    bodies.top.to = topB.center - half;
    bodies.bottom.to = bottomB.center - half;
    bodies.scroll.to = clamp((topB.center + bottomB.center) / 2 - scroll.clientWidth / 2, 0, maxScroll);

    if (snap || !ready || reduceMotion()) {
      for (const key of ['top', 'bottom', 'scroll']) { bodies[key].x = bodies[key].to; bodies[key].v = 0; }
      scrollFollow = false;
      scroll.scrollLeft = bodies.scroll.x;
      if (!ready) { ready = true; card.classList.add('is-ready'); }
      render();
      return;
    }
    bodies.scroll.x = scroll.scrollLeft;
    bodies.scroll.v = 0;
    scrollFollow = true;
    kick();
  };

  /* ================================================================== 状态 */

  const markActive = (index, label) => {
    buttons.forEach(button => {
      const on = Number(button.dataset.index) === index;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (codeEl) codeEl.textContent = `ST-0${index + 1} ${label || labels[index] || ''}`.trim();
    card.style.setProperty('--sy-needle', `${NEEDLE[index] ?? 0}deg`);
  };

  const applyState = data => {
    const index = Number(data.index);
    if (!Number.isFinite(index)) return;
    markActive(index, data.label);

    const bounds = data.frameBounds;
    if (!bounds || !(bounds.top || bounds.bottom)) return;
    const topB = bounds.top || bounds.bottom;
    const bottomB = bounds.bottom || bounds.top;

    // 越界：轨道比窗口宽，就让 iframe 里的比例缩紧一点，再重新量。最多 3 次，不会无限缩。
    const safe = Math.max(0, M.slotW - 16);
    const widest = Math.max(topB.width, bottomB.width);
    if (widest > safe + 1 && fitTries < 3) {
      fitTries += 1;
      const base = fitOverride || Math.max(80, M.slotW - 16);
      fitOverride = Math.max(base * 0.5, base * (safe / widest) * 0.96);
      cache.clear();
      syncViewport();
      askState();
      return;
    }

    cache.set(index, bounds);
    goTo(bounds);
  };

  let gotState = false;
  window.addEventListener('message', event => {
    if (event.source !== frame.contentWindow) return;
    const data = event.data;
    if (!data || data.type !== '3sy:state') return;
    gotState = true;
    applyState(data);
  });

  buttons.forEach(button => {
    button.setAttribute('aria-pressed', button.classList.contains('is-active') ? 'true' : 'false');
    button.addEventListener('click', () => {
      const index = Number(button.dataset.index);
      markActive(index);
      post({ type: '3sy:preset', index });
      // 这个状态量过：舱框立刻和轨道一起起步；没量过：等 iframe 报告后再去（只发生一次）。
      const known = cache.get(index);
      if (known) goTo(known);
    });
  });

  /* ================================================================== 跟随布局变化 */

  let measureRaf = 0;
  let askTimer = 0;
  const scheduleMeasure = () => {
    cancelAnimationFrame(measureRaf);
    measureRaf = requestAnimationFrame(() => {
      measureRaf = 0;
      const changed = measure();
      syncViewport();
      if (ready) render();
      if (changed) {
        clearTimeout(askTimer);
        askTimer = setTimeout(askState, 160);     // 等 iframe 按新尺寸重排完再量轨道
      }
    });
  };

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(grid);
    observer.observe(scroll);
  }
  window.addEventListener('resize', scheduleMeasure, { passive: true });

  // 滚出屏幕就暂停齿轮
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      const last = entries[entries.length - 1];
      card.classList.toggle('is-offscreen', !last.isIntersecting);
    }).observe(card);
  }

  /* ================================================================== 启动 */

  measure();
  syncViewport();
  askState();
  frame.addEventListener('load', () => { syncViewport(); askState(); });
  // iframe 偶尔晚于宿主就绪：一旦拿到第一份状态就不再重试。
  [500, 1500, 3500].forEach(delay => setTimeout(() => {
    if (gotState) return;
    syncViewport();
    askState();
  }, delay));
  // 兜底：轨道始终没报告，也把舱框放到视口中间，别让它一直隐身。
  setTimeout(() => {
    if (ready) return;
    const center = scroll.clientWidth / 2;
    goTo({ top: { center }, bottom: { center } }, { snap: true });
  }, 4500);
})();
