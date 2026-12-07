(() => {
  'use strict';

  const PROJECT_ROOT = 'https://gsvegetable.github.io/gongshui-open-source/';
  const PROJECTS = {
    globe: PROJECT_ROOT + 'contributors-globe/',
    corridor: PROJECT_ROOT + 'bookmark-hall/',
    navigation: PROJECT_ROOT + 'navigation-interaction/'
  };
  const instances = Object.create(null);
  let pendingGlobeWork = '';
  // The liquid engine selection is shared by the detail controls and embed loader.
  let pendingLiquidVersion = 'math2';
  let pendingGlobeNight = false;
  let hasPendingGlobeNight = false;
  let globeNightRevision = 0;
  const pendingNavigationConfig = { iconColor: 'black', animations: true, clickBehavior: 'rebound', reboundDelay: 360, groupBehavior: 'exclusive' };

  const applyGlobeNight = api => {
    const revision = globeNightRevision;
    Promise.resolve(api && api.ready).then(ok => {
      if (ok && revision === globeNightRevision && typeof api.setNight === 'function') api.setNight(pendingGlobeNight);
    }).catch(() => {});
  };

  // Loading UI belongs to each artwork mount, not to the whole page.
  const LOADING_MARKUP = '<span class="card-load-pixels" aria-hidden="true"><i></i><i></i><i></i></span><span class="card-load-label">正在载入作品</span>';
  const loadingTimers = new WeakMap();
  const retryHandlers = new WeakMap();
  const retryCounts = new WeakMap();
  const getLoader = mount => {
    let loader = mount.querySelector(':scope > .card-load-state');
    if (loader) return loader;
    loader = document.createElement('div');
    loader.className = 'card-load-state';
    loader.setAttribute('role', 'status');
    loader.setAttribute('aria-live', 'polite');
    loader.innerHTML = LOADING_MARKUP;
    mount.appendChild(loader);
    mount.classList.add('is-loading');
    return loader;
  };
  const resolvePreviewMount = element => element && (
    element.matches && element.matches('.preview-mount')
      ? element
      : element.closest ? element.closest('.preview-mount') : null
  );
  const setLoaderLabel = (mount, text) => {
    const label = mount.querySelector(':scope > .card-load-state .card-load-label');
    if (label) label.textContent = text;
  };

  const setMountState = (element, state, message, retry) => {
    // Live embed events originate from the inner slot, while the loader and
    // timeout belong to its .preview-mount parent. Always update that same node.
    const mount = resolvePreviewMount(element);
    if (!mount) return;
    // Once an artwork has reported ready it never goes back to loading or error.
    if (mount.classList.contains('is-loaded')) return;
    const loader = getLoader(mount);
    const timer = loadingTimers.get(mount);
    if (timer) { clearTimeout(timer); loadingTimers.delete(mount); }
    mount.classList.remove('is-loading', 'is-load-error');
    if (state === 'ready') {
      mount.classList.add('is-loaded');
      loader.classList.remove('is-error');
      loader.innerHTML = LOADING_MARKUP;
      const placeholder = mount.querySelector('.portfolio-live-placeholder');
      if (placeholder) placeholder.hidden = true;
      loader.classList.add('is-hidden');
      window.setTimeout(() => loader.remove(), 260);
      return;
    }
    if (state === 'error') {
      mount.classList.add('is-load-error');
      loader.classList.add('is-error');
      loader.innerHTML = '<span class="card-load-error-mark" aria-hidden="true">!</span><span class="card-load-label"></span>';
      loader.querySelector('.card-load-label').textContent = (message || '暂时无法载入，请稍后重试') + (retry ? ' · 点击重试' : '');
      if (retry) retryHandlers.set(mount, retry);
      else retryHandlers.delete(mount);
    }
  };

  // Tap an error overlay to retry that one artwork.
  document.addEventListener('click', event => {
    const loader = event.target.closest && event.target.closest('.card-load-state.is-error');
    if (!loader) return;
    const mount = loader.closest('.preview-mount');
    const retry = mount && retryHandlers.get(mount);
    if (!retry) return;
    event.stopPropagation();
    event.preventDefault();
    retryHandlers.delete(mount);
    mount.classList.remove('is-load-error');
    mount.classList.add('is-loading');
    loader.classList.remove('is-error');
    loader.innerHTML = LOADING_MARKUP;
    retry();
  }, true);

  const watchVisibleMount = (mount, onTimeout, delay = 15000) => {
    let started = false;
    const start = () => {
      if (started || mount.classList.contains('is-loaded')) return;
      started = true;
      loadingTimers.set(mount, window.setTimeout(onTimeout, delay));
    };
    if (!('IntersectionObserver' in window)) { start(); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        start();
        observer.disconnect();
      }
    }, { rootMargin: '180px' });
    observer.observe(mount);
  };
  const PREVIEW_ORIGIN = 'https://gsvegetable.github.io';
  const previewFrames = [...document.querySelectorAll('.preview-card .preview-mount iframe')];
  window.addEventListener('message', event => {
    if (event.origin !== PREVIEW_ORIGIN || !event.data) return;
    const frame = previewFrames.find(item => item.contentWindow === event.source);
    if (!frame) return;
    const mount = frame.closest('.preview-mount');
    if (frame.matches('[data-pds-preview]') && event.data.type === 'pds-preview-ready') {
      setMountState(mount, 'ready');
    } else if (frame.matches('[data-composition-frame]') && event.data.type === 'pixel-orbit-ready') {
      setMountState(mount, 'ready');
    }
  });

  const pingPreview = frame => {
    if (!frame.contentWindow) return;
    const type = frame.matches('[data-pds-preview]') ? 'pds-ping'
      : frame.matches('[data-composition-frame]') ? 'pixel-orbit-ping' : '';
    if (type) frame.contentWindow.postMessage({ type }, PREVIEW_ORIGIN);
  };

  // A single ping can be lost (the child may not be listening yet), so keep
  // asking until the artwork answers or we give up.
  const startHandshake = (frame, mount) => {
    let tries = 0;
    const tick = () => {
      if (!mount.isConnected || mount.classList.contains('is-loaded')) return;
      pingPreview(frame);
      tries += 1;
      if (tries < 40) window.setTimeout(tick, 600);
    };
    tick();
  };

  const loadTracker = window.__siteFrameLoaded;
  const reloadFrame = frame => {
    const src = frame.getAttribute('src');
    if (!src) return false;
    try { if (loadTracker && loadTracker.reset) loadTracker.reset(frame); } catch (_) {}
    frame.setAttribute('src', src);
    return true;
  };

  // Live (script-embedded) artworks are restarted through gallery-boot.js.
  const retryLive = mount => {
    const slot = mount.querySelector('[data-live-preview]');
    const boot = window.siteGalleryBoot;
    if (!slot || !boot || typeof boot.reactivate !== 'function') return false;
    const kind = slot.getAttribute('data-live-preview');
    try { if (slot.gongshuiEmbed) slot.gongshuiEmbed.destroy(); } catch (_) {}
    delete instances[kind];
    return boot.reactivate(mount.closest('.preview-card'));
  };

  const initArtworkLoading = () => {
    document.querySelectorAll('.preview-card .preview-mount').forEach(mount => {
      const live = mount.querySelector('[data-live-preview]');
      const frame = mount.querySelector('iframe');
      getLoader(mount);
      if (live) {
        // Live embeds report readiness through gongshui:embed:ready. They only
        // start booting near the viewport, so allow a generous window.
        const armLive = () => watchVisibleMount(mount, () => {
          const tries = retryCounts.get(mount) || 0;
          if (tries < 1 && retryLive(mount)) {
            retryCounts.set(mount, tries + 1);
            setLoaderLabel(mount, '加载较慢，正在重试…');
            armLive();
            return;
          }
          setMountState(mount, 'error', '作品初始化超时', () => {
            retryCounts.set(mount, 0);
            retryLive(mount);
            armLive();
          });
        }, 45000);
        armLive();
        return;
      }
      if (frame) {
        const needsHandshake = frame.matches('[data-pds-preview], [data-composition-frame]');
        const onLoaded = () => {
          // Only the two host-controlled pixel previews need a postMessage
          // handshake. Ordinary standalone pages (including pure-black Red)
          // are ready as soon as their iframe document fires load.
          if (frame.hasAttribute('data-ready-on-load') || !needsHandshake) {
            setMountState(mount, 'ready');
            return;
          }
          if (mount.classList.contains('is-loading')) setLoaderLabel(mount, '作品文档已载入，正在确认画面就绪');
          startHandshake(frame, mount);
        };
        const timeoutMs = needsHandshake ? 25000 : 35000;
        const timeoutText = needsHandshake ? '作品初始化超时' : '作品文档加载超时';
        const armFrame = () => watchVisibleMount(mount, onTimeout, timeoutMs);
        const onTimeout = () => {
          const tries = retryCounts.get(mount) || 0;
          if (tries < 1 && reloadFrame(frame)) {
            retryCounts.set(mount, tries + 1);
            setLoaderLabel(mount, '加载较慢，正在重试…');
            armFrame();
            return;
          }
          setMountState(mount, 'error', timeoutText, () => {
            retryCounts.set(mount, 0);
            reloadFrame(frame);
            armFrame();
          });
        };
        frame.addEventListener('load', onLoaded);
        frame.addEventListener('error', () => setMountState(mount, 'error', '作品画面加载失败', () => {
          reloadFrame(frame);
          armFrame();
        }), { once: true });
        // The iframe may already have finished loading before this script ran
        // (cached reloads); load-tracker.js remembers that for us.
        if (loadTracker && loadTracker.has(frame)) onLoaded();
        // Ordinary documents get a longer navigation window. Only PDS / Orbit
        // wait for their explicit ready message after document load.
        armFrame();
      } else {
        setMountState(mount, 'ready');
      }
    });
  };
  // Version switcher for works that publish several editions.
  // Each edition keeps its own iframe after its first load, so re-visiting a
  // version swaps an already-loaded document instead of navigating again.
  const createVersionSwitcher = options => {
    const { frame, mount, panel, attr, order, links, labels, defaultVersion, warm, allow, notes, onChange } = options;
    if (!frame || !mount) return null;
    const frames = new Map([[defaultVersion, frame]]);
    const loaded = new Set();
    let active = defaultVersion;
    let pending = null;
    if (mount.classList.contains('is-loaded')) loaded.add(defaultVersion);
    frame.addEventListener('load', () => {
      loaded.add(defaultVersion);
      if (pending === defaultVersion) activate(defaultVersion);
    }, { once: true });
    if (loadTracker && loadTracker.has(frame)) loaded.add(defaultVersion);

    const updateButtons = version => {
      document.querySelectorAll('[' + attr + ']').forEach(item => {
        const isActive = item.getAttribute(attr) === version;
        item.classList.toggle('is-active', isActive);
        item.setAttribute('aria-pressed', String(isActive));
      });
      if (notes) {
        document.querySelectorAll(notes.selector).forEach(item => {
          item.hidden = item.getAttribute(notes.attr) !== version;
        });
      }
      if (typeof onChange === 'function') onChange(version);
    };
    const activate = version => {
      const target = frames.get(version);
      if (!target || !loaded.has(version)) {
        pending = version;
        return;
      }
      const previous = frames.get(active);
      if (previous && previous !== target) previous.style.display = 'none';
      target.style.display = 'block';
      target.title = labels[version] || '';
      active = version;
      pending = null;
      updateButtons(version);
    };
    const ensureFrame = version => {
      if (frames.has(version)) return frames.get(version);
      const created = document.createElement('iframe');
      created.className = frame.className;
      created.title = labels[version] || '';
      created.loading = 'eager';
      created.referrerPolicy = 'no-referrer';
      if (allow) created.allow = allow;
      created.style.display = 'none';
      created.addEventListener('load', () => {
        loaded.add(version);
        if (pending === version) activate(version);
      }, { once: true });
      created.addEventListener('error', () => {
        frames.delete(version);
        if (pending === version) pending = null;
        created.remove();
      }, { once: true });
      frames.set(version, created);
      mount.appendChild(created);
      created.src = links[version];
      return created;
    };

    document.querySelectorAll('[' + attr + ']').forEach(button => {
      button.addEventListener('click', () => {
        const version = order.includes(button.getAttribute(attr)) ? button.getAttribute(attr) : defaultVersion;
        updateButtons(version);
        if (version === active) { pending = null; updateButtons(version); return; }
        const target = ensureFrame(version);
        if (loaded.has(version)) activate(version);
        else pending = version;
      });
    });

    // Warm the other editions only after the visitor opens this work; keep
    // them out of the page's initial load.
    const warmList = warm || [];
    if (panel && warmList.length && 'MutationObserver' in window) {
      const panelObserver = new MutationObserver(() => {
        if (!panel.classList.contains('is-active')) return;
        panelObserver.disconnect();
        const warmUp = () => warmList.forEach(version => ensureFrame(version));
        if ('requestIdleCallback' in window) window.requestIdleCallback(warmUp, { timeout: 1800 });
        else window.setTimeout(warmUp, 500);
      });
      panelObserver.observe(panel, { attributes: true, attributeFilter: ['class'] });
    }
    updateButtons(defaultVersion);
    return { activate: activate, ensureFrame: ensureFrame };
  };

  // Chrome Cube: V4 is the current edition, V3 the earlier one, V5 the newest.
  // Siri Glass keeps 2.2.0 as the untouched default and loads later studies on demand.
  createVersionSwitcher({
    frame: document.querySelector('#siri-glass-card iframe'),
    mount: document.querySelector('#siri-glass-card .preview-mount'),
    panel: document.getElementById('siri-glass-work-panel'),
    attr: 'data-siri-glass-version',
    defaultVersion: 'v220',
    order: ['v220', 'v230', 'v240'],
    warm: ['v230', 'v240'],
    allow: 'fullscreen',
    links: {
      v220: 'https://gsvegetable.github.io/gongshui-open-source/siri-glass/',
      v230: 'https://gsvegetable.github.io/gongshui-open-source/siri-glass/versions/2.3.0/',
      v240: 'https://gsvegetable.github.io/gongshui-open-source/siri-glass/versions/2.4.0/'
    },
    labels: {
      v220: 'Siri Glass 2.2.0 原版',
      v230: 'Siri Glass 2.3.0 光学实验',
      v240: 'Siri Glass 2.4.0 参数实验'
    },
    onChange: version => {
      const open = document.getElementById('siri-glass-open-link');
      const source = document.getElementById('siri-glass-source-link');
      if (!open || !source) return;
      const paths = {
        v220: ['', ''],
        v230: ['versions/2.3.0/', 'versions/2.3.0'],
        v240: ['versions/2.4.0/', 'versions/2.4.0']
      };
      const [sitePath, sourcePath] = paths[version] || paths.v220;
      open.href = 'https://gsvegetable.github.io/gongshui-open-source/siri-glass/' + sitePath;
      source.href = 'https://github.com/GSvegetable/gongshui-open-source/tree/main/projects/siri-glass' + (sourcePath ? '/' + sourcePath : '');
    }
  });

  createVersionSwitcher({
    frame: document.querySelector('#chrome-cube-card iframe'),
    mount: document.querySelector('#chrome-cube-card .preview-mount'),
    panel: document.getElementById('chrome-cube-work-panel'),
    attr: 'data-chrome-cube-version',
    defaultVersion: 'v4',
    order: ['v3', 'v4', 'v5'],
    warm: ['v3'],
    allow: 'fullscreen',
    links: {
      v4: 'https://gsvegetable.github.io/gongshui-open-source/chrome-cube/',
      v3: 'https://gsvegetable.github.io/gongshui-open-source/chrome-cube/versions/v3/',
      v5: 'https://gsvegetable.github.io/gongshui-open-source/chrome-cube/versions/v5/'
    },
    labels: {
      v4: 'Chrome Cube V4 镀铬立方体展示',
      v3: 'Chrome Cube V3 镀铬立方体展示',
      v5: 'Chrome Cube V5 镀铬立方体展示'
    }
  });

  // Pause previews at the host layer. This leaves artwork source and
  // rendering parameters untouched, while preventing hidden WebGL/Canvas loops
  // from competing with what the visitor is actually looking at:
  //  · cards that are off-screen are paused;
  //  · while one work is open (or flying back), every other card is paused too,
  //    so the open / close animation gets the whole GPU.
  if ('IntersectionObserver' in window) {
    const inViewport = new WeakMap();
    const previewCards = [...document.querySelectorAll('.preview-card')];
    const isBusy = card => card.classList.contains('is-open') ||
      card.classList.contains('is-animating') ||
      card.classList.contains('is-closing');
    const isFocused = card => card.classList.contains('is-open') || card.classList.contains('is-closing');
    let refreshQueued = false;
    const refreshActivity = () => {
      refreshQueued = false;
      const workOpen = previewCards.some(isFocused);
      previewCards.forEach(card => {
        const offscreen = inViewport.has(card) && !inViewport.get(card);
        card.classList.toggle('site-preview-paused', !isBusy(card) && (offscreen || workOpen));
      });
    };
    const scheduleRefresh = () => {
      if (refreshQueued) return;
      refreshQueued = true;
      window.requestAnimationFrame(refreshActivity);
    };
    const previewVisibility = new IntersectionObserver(entries => {
      entries.forEach(entry => inViewport.set(entry.target, entry.isIntersecting));
      scheduleRefresh();
    }, { rootMargin: '420px 0px' });
    previewCards.forEach(card => previewVisibility.observe(card));
    if ('MutationObserver' in window) {
      const stateObserver = new MutationObserver(scheduleRefresh);
      previewCards.forEach(card => stateObserver.observe(card, { attributes: true, attributeFilter: ['class'] }));
    }
    document.addEventListener('click', event => {
      const card = event.target.closest?.('.preview-card');
      if (card) card.classList.remove('site-preview-paused');
    }, true);
  }

  initArtworkLoading();
  // Re-ping in case an eager iframe finished before this script installed its listener.
  previewFrames.forEach(pingPreview);

  const readState = () => {
    try {
      return {
        bookmarks: typeof AppState !== 'undefined' && Array.isArray(AppState.bookmarks) ? AppState.bookmarks : [],
        folders: typeof AppState !== 'undefined' && Array.isArray(AppState.bookmarkFolders) ? AppState.bookmarkFolders : []
      };
    } catch (_) {
      return { bookmarks: [], folders: [] };
    }
  };

  const collectBookmarkItems = () => {
    const cards = [...document.querySelectorAll('.preview-card[data-id]')];
    const byId = new Map();
    cards.forEach(card => {
      const id = card.dataset.id;
      const panel = card.dataset.detail ? document.getElementById(card.dataset.detail) : null;
      const mount = card.querySelector('.preview-mount');
      const iframe = mount && mount.querySelector('iframe');
      const knownProject = id === 'contributors-globe' ? PROJECTS.globe
        : id === 'bookmarks-corridor' ? PROJECTS.corridor
        : id === 'navigation-system' ? PROJECTS.navigation : id === 'pressure-button' ? PROJECT_ROOT + 'pressure-button/' : '';
      const src = knownProject || (iframe && iframe.getAttribute('src')) || '';
      byId.set(id, {
        id,
        title: (card.querySelector('.card-title') || {}).textContent || id,
        en: card.dataset.en || '',
        desc: ((panel && panel.querySelector('.detail-description')) || {}).textContent || '',
        github: (panel && panel.querySelector('.project-link') && panel.querySelector('.project-link').href) || '',
        src,
        ratio: mount ? (parseFloat(getComputedStyle(mount).getPropertyValue('--mount-ratio')) || 1.6439) : 1.6439,
        folder: ''
      });
    });

    const { bookmarks, folders } = readState();
    const ordered = [], seen = new Set(), folderNames = new Map();
    folders.forEach(folder => (Array.isArray(folder.works) ? folder.works : []).forEach(id => {
      if (byId.has(id) && !seen.has(id)) {
        seen.add(id); ordered.push(id); folderNames.set(id, String(folder.name || ''));
      }
    }));
    bookmarks.forEach(id => {
      if (byId.has(id) && !seen.has(id)) { seen.add(id); ordered.push(id); }
    });
    return ordered.map(id => ({ ...byId.get(id), folder: folderNames.get(id) || '' }));
  };

  const openWorkCard = workId => {
    if (typeof workId !== 'string' || !workId) return;
    const card = [...document.querySelectorAll('.preview-card[data-id]')].find(item => item.dataset.id === workId);
    if (card) card.click();
  };

  const sendBookmarkData = () => {
    const api = instances.corridor;
    if (api && typeof api.setItems === 'function') api.setItems(collectBookmarkItems());
  };

  const liveReadySignals = {
    globe: 'gongshui:contributors-globe:ready',
    corridor: 'gongshui:bookmark-hall:ready',
    liquid: 'gongshui:liquid-toggle:ready',
    pressure: 'gongshui:pressure-button:ready'
  };
  window.addEventListener('message', event => {
    if (event.origin !== 'https://gsvegetable.github.io' || !event.data) return;
    for (const kind of Object.keys(liveReadySignals)) {
      const api = instances[kind];
      if (!api || !api.iframe || api.iframe.contentWindow !== event.source) continue;
      if (event.data.type !== liveReadySignals[kind]) return;
      const mount = document.querySelector('[data-live-preview="' + kind + '"]');
      setMountState(mount, 'ready');
      return;
    }
  });

  const registerEmbed = detail => {
    if (!detail || !detail.api || !detail.element || !detail.iframe) return;
    const kind = ({
      'contributors-globe': 'globe',
      'bookmark-hall': 'corridor',
      'navigation-interaction': 'navigation',
      'liquid-toggle': 'liquid',
      'pressure-button': 'pressure'
    })[detail.kind];
    if (!kind || instances[kind] === detail.api) return;
    const mount = document.querySelector('[data-live-preview="' + kind + '"]');
    if (mount !== detail.element) return;

    instances[kind] = detail.api;
    if (kind === 'globe' && hasPendingGlobeNight) applyGlobeNight(detail.api);
    if (kind === 'navigation' && typeof detail.api.configure === 'function') detail.api.configure(pendingNavigationConfig);
    // The wrapper's ready event only means its API object exists. Wait for the
    // embedded document itself; globe and corridor send explicit first-frame signals.
    Promise.resolve(detail.api.ready).then(ok => {
      // A retry may have replaced this instance while we were waiting.
      if (instances[kind] !== detail.api) return;
      if (!ok) {
        setMountState(mount, 'error', '作品内部页面加载失败', () => {
          retryCounts.set(resolvePreviewMount(mount), 0);
          retryLive(resolvePreviewMount(mount));
        });
        return;
      }
      if (kind === 'liquid' && typeof detail.api.setVersion === 'function') {
        detail.api.setVersion(pendingLiquidVersion);
        if (pendingLiquidVersion === 'legacy') detail.api.setMode(pendingLiquidMode);
      }
      if (kind === 'navigation' || kind === 'eight') {
        requestAnimationFrame(() => requestAnimationFrame(() => setMountState(mount, 'ready')));
      } else {
        // One ping can be lost if the artwork is not listening yet: keep asking
        // until it answers with its ready signal.
        let tries = 0;
        const ping = () => {
          if (instances[kind] !== detail.api || mount.closest('.preview-mount')?.classList.contains('is-loaded')) return;
          try {
            const frame = detail.api.iframe || detail.iframe;
            const origin = new URL(frame.src).origin;
            frame.contentWindow.postMessage({ type: 'gongshui:embed:ping' }, origin);
          } catch (_) {}
          tries += 1;
          if (tries < 40) window.setTimeout(ping, 700);
        };
        ping();
      }
    }).catch(() => {
      if (instances[kind] !== detail.api) return;
      setMountState(mount, 'error', '作品内部页面加载失败');
    });
    if (kind === 'globe') {
      detail.api.onOpenWork(message => openWorkCard(message.workId));
      if (pendingGlobeWork) detail.api.selectWork(pendingGlobeWork);
    } else if (kind === 'corridor') {
      detail.api.onOpen(message => openWorkCard(message.id));
      detail.api.setItems(collectBookmarkItems());
    }
  };

  window.addEventListener('gongshui:embed:ready', event => registerEmbed(event.detail));
  ['globe', 'corridor', 'navigation', 'liquid', 'pressure'].forEach(kind => {
    const mount = document.querySelector('[data-live-preview="' + kind + '"]');
    if (mount && mount.gongshuiEmbed) {
      registerEmbed({
        kind: kind === 'globe' ? 'contributors-globe' : kind === 'corridor' ? 'bookmark-hall' : kind === 'navigation' ? 'navigation-interaction' : kind === 'liquid' ? 'liquid-toggle' : 'pressure-button',
        element: mount,
        iframe: mount.gongshuiEmbed.iframe,
        api: mount.gongshuiEmbed
      });
    }
  });

  const navigationControls = {
    iconColor: document.getElementById('navigation-icon-color'),
    animations: document.getElementById('navigation-animations'),
    clickBehavior: document.getElementById('navigation-click-behavior'),
    reboundDelay: document.getElementById('navigation-rebound-delay'),
    groupBehavior: document.getElementById('navigation-group-behavior'),
    groupRow: document.getElementById('navigation-group-behavior')?.closest('.navigation-setting-row'),
    delayRow: document.getElementById('navigation-delay-row'),
    reset: document.getElementById('navigation-settings-reset'),
    status: document.getElementById('navigation-settings-status')
  };
  const applyNavigationSettings = () => {
    const controls = navigationControls;
    if (!controls.iconColor || !controls.animations || !controls.clickBehavior || !controls.reboundDelay || !controls.groupBehavior) return;
    pendingNavigationConfig.iconColor = controls.iconColor.value === 'white' ? 'white' : 'black';
    pendingNavigationConfig.animations = controls.animations.checked;
    pendingNavigationConfig.clickBehavior = ['none','hold','rebound'].includes(controls.clickBehavior.value) ? controls.clickBehavior.value : 'rebound';
    pendingNavigationConfig.reboundDelay = Math.max(0, Math.min(5000, Number(controls.reboundDelay.value) || 360));
    pendingNavigationConfig.groupBehavior = ['independent','exclusive'].includes(controls.groupBehavior.value) ? controls.groupBehavior.value : 'exclusive';
    if (controls.delayRow) controls.delayRow.hidden = pendingNavigationConfig.clickBehavior !== 'rebound';
    if (controls.groupBehavior) controls.groupBehavior.disabled = pendingNavigationConfig.clickBehavior === 'none';
    if (controls.groupRow) controls.groupRow.classList.toggle('is-disabled', pendingNavigationConfig.clickBehavior === 'none');
    const api = instances.navigation;
    if (api && typeof api.configure === 'function') api.configure({ ...pendingNavigationConfig });
    if (controls.status) controls.status.textContent = api ? '已应用 · 点击上方按钮查看交互' : '设置已保存，预览载入后自动应用';
  };
  Object.values(navigationControls).forEach(control => {
    if (control && control.addEventListener && control !== navigationControls.status && control !== navigationControls.reset && control !== navigationControls.delayRow) {
      control.addEventListener('change', applyNavigationSettings);
    }
  });
  if (navigationControls.reset) navigationControls.reset.addEventListener('click', () => {
    if (navigationControls.iconColor) navigationControls.iconColor.value = 'black';
    if (navigationControls.animations) navigationControls.animations.checked = true;
    if (navigationControls.clickBehavior) navigationControls.clickBehavior.value = 'rebound';
    if (navigationControls.reboundDelay) navigationControls.reboundDelay.value = '360';
    if (navigationControls.groupBehavior) navigationControls.groupBehavior.value = 'exclusive';
    if (instances.navigation && typeof instances.navigation.reset === 'function') instances.navigation.reset();
    applyNavigationSettings();
    if (navigationControls.status) navigationControls.status.textContent = '已恢复默认设置';
  });
  applyNavigationSettings();


  let pendingLiquidMode = 'return';
  const liquidModeControls = document.getElementById('liquid-mode-controls');
  const syncLiquidModeVisibility = version => {
    if (liquidModeControls) liquidModeControls.hidden = version !== 'legacy';
  };

  const liquidVersionNotes = {
    legacy: '原始版本 1.7.3：原样保留弹簧动力学、Metaball 融合场、拖尾与原有交互。',
    math: '数学版本 3.1.0：保留原有质量、动量、阻力、重力、表面张力与液滴碰撞模型。',
    math2: '数学版本 2.0.4：改进银色金属反射、静止表面稳定性与自适应物理步进。',
    v4: '第四版 4.0.0：独立的弹簧驱动水银主体、液滴飞溅与回流、WebGL2 金属渲染及 Canvas 2D 兼容回退。'
  };
  document.querySelectorAll('[data-liquid-version]').forEach(button => {
    button.addEventListener('click', () => {
      const version = ['legacy','math','math2','v4'].includes(button.dataset.liquidVersion) ? button.dataset.liquidVersion : 'math2';
      pendingLiquidVersion = version;
      const api = instances.liquid;
      if (api && typeof api.setVersion === 'function') {
        api.setVersion(version);
        if (version === 'legacy') api.setMode(pendingLiquidMode);
      }
      syncLiquidModeVisibility(version);
      document.querySelectorAll('[data-liquid-version]').forEach(item => {
        const active = item.dataset.liquidVersion === version;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      const note = document.getElementById('liquid-version-note');
      if (note) note.textContent = liquidVersionNotes[version];
    });
  });

  const liquidModeNotes = {
    return: '自动回流：飞溅液滴短暂停留后回到开关主体。',
    pulse: '脉冲：每次切换都会注入惯性冲击，水银向四周飞散、回弹，再逐渐回流。',
    gyro: '陀螺仪：倾斜设备只改变胶囊外独立液滴的运动，开关主体不受影响。'
  };
  document.querySelectorAll('[data-liquid-mode]').forEach(button => {
    button.addEventListener('click', () => {
      const mode = button.dataset.liquidMode;
      if (!['return', 'pulse', 'gyro'].includes(mode)) return;
      pendingLiquidMode = mode;
      const api = instances.liquid;
      if (api && typeof api.setMode === 'function') api.setMode(mode);
      document.querySelectorAll('[data-liquid-mode]').forEach(item => {
        const active = item.dataset.liquidMode === mode;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      const note = document.getElementById('liquid-mode-note');
      if (note) note.textContent = liquidModeNotes[mode] + (mode === 'gyro' ? ' 如未响应，请检查浏览器的设备动作权限。' : '');
    });
  });
  syncLiquidModeVisibility(pendingLiquidVersion);

  // Live embed-code builder for the Liquid Mercury detail panel.
  const liquidEmbedFields = {
    version: document.getElementById('liquid-embed-version'),
    width: document.getElementById('liquid-embed-width'),
    height: document.getElementById('liquid-embed-height'),
    glow: document.getElementById('liquid-embed-glow'),
    checked: document.getElementById('liquid-embed-checked'),
    disabled: document.getElementById('liquid-embed-disabled'),
    code: document.getElementById('liquid-embed-code'),
    copy: document.getElementById('liquid-embed-copy'),
    status: document.getElementById('liquid-embed-status')
  };
  const safeEmbedDimension = (value, fallback) => {
    const clean = String(value || '').trim();
    return /^(auto|[0-9]+(?:\.[0-9]+)?(?:px|%|vw|vh|rem|em))$/i.test(clean) ? clean : fallback;
  };
  const refreshLiquidEmbedCode = () => {
    const f = liquidEmbedFields;
    if (!f.code || !f.version || !f.width || !f.height || !f.glow) return;
    const version = ['legacy','math','math2','v4'].includes(f.version.value) ? f.version.value : 'math2';
    const width = safeEmbedDimension(f.width.value, '100%');
    const height = safeEmbedDimension(f.height.value, '180px');
    const attrs = [
      'data-target="mercury-toggle-embed"',
      'data-engine="' + version + '"',
      'data-width="' + width + '"',
      'data-height="' + height + '"',
      'data-glow="' + f.glow.value + '"'
    ];
    if (f.checked && f.checked.checked) attrs.push('data-checked="true"');
    if (f.disabled && f.disabled.checked) attrs.push('data-disabled="true"');
    f.code.value = '<div id="mercury-toggle-embed"></div>\n' +
      '<script src="https://gsvegetable.github.io/gongshui-open-source/liquid-toggle/embed.js" ' +
      attrs.join(' ') + '></script>';
  };
  Object.values(liquidEmbedFields).forEach(field => {
    if (field && field.addEventListener && field !== liquidEmbedFields.code && field !== liquidEmbedFields.copy && field !== liquidEmbedFields.status) {
      field.addEventListener('input', refreshLiquidEmbedCode);
      field.addEventListener('change', refreshLiquidEmbedCode);
    }
  });
  if (liquidEmbedFields.copy) liquidEmbedFields.copy.addEventListener('click', async () => {
    const f = liquidEmbedFields;
    if (!f.code) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(f.code.value);
      } else {
        f.code.focus();
        f.code.select();
        if (!document.execCommand('copy')) throw new Error('copy failed');
      }
      if (f.status) f.status.textContent = '已复制。把代码粘贴到你网页的 HTML 中即可显示水银开关。';
      f.copy.textContent = '已复制';
      window.setTimeout(() => { f.copy.textContent = '复制代码'; }, 1600);
    } catch (_) {
      f.code.focus();
      f.code.select();
      if (f.status) f.status.textContent = '自动复制不可用，代码已选中，请手动复制。';
    }
  });
  refreshLiquidEmbedCode();


  // Preserve the website's existing main.js integration point; it now delegates
  // to the independent component API rather than reaching into the artwork iframe.
  window.siteGlobe = {
    selectWork(workId) {
      pendingGlobeWork = String(workId || '');
      if (instances.globe) instances.globe.selectWork(pendingGlobeWork);
    },
    setNight(enabled) {
      pendingGlobeNight = !!enabled;
      hasPendingGlobeNight = true;
      globeNightRevision += 1;
      if (instances.globe) applyGlobeNight(instances.globe);
    }
  };

  document.querySelectorAll('[data-globe-theme-toggle]').forEach(button => {
    button.addEventListener('click', () => {
      const night = button.getAttribute('aria-pressed') !== 'true';
      button.setAttribute('aria-pressed', String(night));
      button.textContent = night ? '切换至白天' : '切换至夜晚';
      window.siteGlobe.setNight(night);
    });
  });

  ['site:bookmarkchange', 'site:folders', 'site:synced'].forEach(name => {
    document.addEventListener(name, sendBookmarkData);
  });
})();
