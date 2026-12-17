/* Pixel Orbit scene switcher — lazy, sequential scene warm-up.
   Keep each loaded scene mounted for instant switching, but never boot all
   three heavy artwork documents at the same time. */
(() => {
  const PREVIEW_ORIGIN = 'https://gsvegetable.github.io';
  const card = document.getElementById('pixel-orbit-card');
  const panel = document.getElementById('orbit-detail-panel');
  const originalFrame = card?.querySelector('.preview-mount iframe[data-composition-frame]');
  if (!card || !panel || !originalFrame) return;

  const SCENE_VERSION = '1.4.1';
  const buttons = [...panel.querySelectorAll('[data-orbit-version]')];
  const storageKey = 'pixel-orbit-home-scene-v2';
  const valid = new Set(['countryside', 'planet', 'world']);
  const composition = card.dataset.composition === 'full' ? 'full' : 'art';
  const sourceFor = scene =>
    'https://gsvegetable.github.io/gongshui-open-source/showcase.html?v=' + SCENE_VERSION +
    '&scene=' + scene + '&composition=' + composition;

  let selected = 'planet';
  try {
    const saved = localStorage.getItem(storageKey);
    if (valid.has(saved)) selected = saved;
  } catch (_) {}

  const initialSrc = originalFrame.getAttribute('src') || originalFrame.getAttribute('data-src') || sourceFor('planet');
  const currentUrl = new URL(initialSrc, location.href);
  const needsSwap = currentUrl.searchParams.get('scene') !== selected ||
                    currentUrl.searchParams.get('v') !== SCENE_VERSION;
  // Drop the in-flight navigation only when it points at the wrong artwork.
  // Touching a frame that is already correct (removing src, moving it through the
  // DOM) destroys its browsing context and makes the heavy artwork load twice.
  if (needsSwap) originalFrame.removeAttribute('src');

  const mount = originalFrame.parentElement;
  const stack = document.createElement('div');
  stack.className = 'orbit-frame-stack';
  mount.insertBefore(stack, originalFrame);

  // Attaching an already connected iframe with appendChild destroys its browsing
  // context and reloads the artwork, so use the atomic move where it exists.
  const attachToStack = frame => {
    if (frame.parentNode === stack) return;
    if (frame.isConnected && typeof stack.moveBefore === 'function') {
      try { stack.moveBefore(frame, null); return; } catch (_) {}
    }
    stack.appendChild(frame);
  };

  const frames = new Map();
  const ready = new Set();
  const frameScenes = new Map();
  let activeScene = selected;
  let pendingScene = null;
  let preloadIndex = 0;
  let preloadWaitingFor = null;
  let preloadStarted = false;

  const updateButtons = scene => {
    buttons.forEach(button => {
      const active = button.dataset.orbitVersion === scene;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  };

  const sendActive = scene => {
    const frame = frames.get(scene);
    frame?.contentWindow?.postMessage(
      { type: 'pixel-orbit-active', active: scene === activeScene },
      PREVIEW_ORIGIN
    );
  };

  const registerFrame = (frame, scene) => {
    frame.dataset.orbitScene = scene;
    frame.classList.toggle('is-visible', scene === activeScene);
    frames.set(scene, frame);

    // Map the window as soon as it exists so an early ready message is not lost.
    const remember = () => { if (frame.contentWindow) frameScenes.set(frame.contentWindow, scene); };
    const ping = () => {
      remember();
      // A frame whose document has not committed yet still holds its initial
      // about:blank page and inherits the host origin: a ping there cannot reach
      // the artwork and only logs a console warning. The load listener pings later.
      if (frame.contentDocument?.location?.href === 'about:blank') return;
      frame.contentWindow?.postMessage({ type: 'pixel-orbit-ping' }, PREVIEW_ORIGIN);
    };
    remember();
    frame.addEventListener('load', ping);
    frame.addEventListener('error', () => {
      ready.delete(scene);
      frameScenes.delete(frame.contentWindow);
      frames.delete(scene);
      frame.remove();
      if (pendingScene === scene) {
        pendingScene = null;
        selected = activeScene;
        try { localStorage.setItem(storageKey, activeScene); } catch (_) {}
        updateButtons(activeScene);
      }
      if (preloadWaitingFor === scene) {
        preloadWaitingFor = null;
        scheduleNextPreload();
      }
    }, { once: true });
    attachToStack(frame);
  };

  const ensureFrame = scene => {
    let frame = frames.get(scene);
    if (frame) return frame;
    frame = document.createElement('iframe');
    frame.title = scene === 'planet' ? 'Pixel Orbit 星球版'
      : scene === 'world' ? 'Pixel Orbit 环形世界版'
      : 'Pixel Orbit 田园版';
    frame.dataset.compositionFrame = '';
    frame.loading = 'eager';
    frame.referrerPolicy = 'no-referrer';
    frame.allow = 'fullscreen';
    frame.className = 'orbit-frame-preload';
    registerFrame(frame, scene);
    frame.src = sourceFor(scene);
    return frame;
  };

  const activate = scene => {
    if (!valid.has(scene)) return;
    const next = ensureFrame(scene);
    if (!ready.has(scene)) {
      pendingScene = scene;
      return;
    }
    pendingScene = null;
    if (scene === activeScene) {
      next.classList.add('is-visible');
      sendActive(scene);
      updateButtons(scene);
      try { localStorage.setItem(storageKey, scene); } catch (_) {}
      return;
    }

    const previousScene = activeScene;
    activeScene = scene;
    next.classList.add('is-visible');
    frames.get(previousScene)?.classList.remove('is-visible');
    sendActive(scene);
    // Stop the old artwork shortly after the host-side cross-fade completes.
    window.setTimeout(() => sendActive(previousScene), 165);
    updateButtons(scene);
    try { localStorage.setItem(storageKey, scene); } catch (_) {}
    window.siteSync?.patchPrefs({ orbitScene: scene });
  };

  window.addEventListener('message', event => {
    if (event.origin !== PREVIEW_ORIGIN || !event.data || event.data.type !== 'pixel-orbit-ready') return;
    const scene = frameScenes.get(event.source);
    if (!scene) return;
    ready.add(scene);
    sendActive(scene);
    if (pendingScene === scene) activate(scene);
    if (preloadWaitingFor === scene) {
      preloadWaitingFor = null;
      scheduleNextPreload();
    }
  });

  const preloadOrder = [...valid].filter(scene => scene !== selected);
  const scheduleIdle = callback => {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(callback, { timeout: 2400 });
    } else {
      window.setTimeout(callback, 900);
    }
  };
  const preloadNext = () => {
    if (preloadIndex >= preloadOrder.length) return;
    const scene = preloadOrder[preloadIndex++];
    if (ready.has(scene)) {
      scheduleNextPreload();
      return;
    }
    ensureFrame(scene);
    preloadWaitingFor = scene;
  };
  function scheduleNextPreload() {
    if (!preloadStarted || preloadWaitingFor) return;
    scheduleIdle(preloadNext);
  }

  registerFrame(originalFrame, selected);
  if (needsSwap) {
    // 还没被首屏启动门放行的卡片：只改待启动地址，不要在这里直接建连——
    // 那会让 11 个作品又退回首屏一次性齐发。
    if (originalFrame.dataset.previewBooted) originalFrame.src = sourceFor(selected);
    else originalFrame.dataset.src = sourceFor(selected);
  }

  buttons.forEach(button => button.addEventListener('click', event => {
    event.stopPropagation();
    const scene = button.dataset.orbitVersion;
    if (!valid.has(scene)) return;
    selected = scene;
    updateButtons(scene);
    activate(scene);
  }));

  const startPreloading = () => {
    if (preloadStarted) return;
    preloadStarted = true;
    scheduleNextPreload();
  };
  // 预热另外两个场景要等访客真的打开这个作品的详情面板：只是滚动经过就预热，
  // 等于让首页同时跑三份重量级作品文档，首屏直接被拖垮。
  if (panel) {
    if (panel.classList.contains('is-active')) {
      startPreloading();
    } else if ('MutationObserver' in window) {
      const panelObserver = new MutationObserver(() => {
        if (!panel.classList.contains('is-active')) return;
        panelObserver.disconnect();
        startPreloading();
      });
      panelObserver.observe(panel, { attributes: true, attributeFilter: ['class'] });
    }
  }

  updateButtons(selected);
})();