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
  const loadingTimers = new WeakMap();
  const getLoader = mount => {
    let loader = mount.querySelector(':scope > .card-load-state');
    if (loader) return loader;
    loader = document.createElement('div');
    loader.className = 'card-load-state';
    loader.setAttribute('role', 'status');
    loader.setAttribute('aria-live', 'polite');
    loader.innerHTML = '<span class="card-load-pixels" aria-hidden="true"><i></i><i></i><i></i></span><span class="card-load-label">正在载入作品</span>';
    mount.appendChild(loader);
    mount.classList.add('is-loading');
    return loader;
  };
  const resolvePreviewMount = element => element && (
    element.matches && element.matches('.preview-mount')
      ? element
      : element.closest ? element.closest('.preview-mount') : null
  );

  // Set by the preview-activity section below; called when a mount becomes ready
  // so the render budget can immediately park works that are over quota.
  let activityRecompute = () => {};
  // 打开作品时让其它预览立刻让路（不等下一帧扫描）。
  let pauseAllExceptPreviews = () => {};

  const setMountState = (element, state, message) => {
    // Live embed events originate from the inner slot, while the loader and
    // timeout belong to its .preview-mount parent. Always update that same node.
    const mount = resolvePreviewMount(element);
    if (!mount) return;
    const loader = getLoader(mount);
    const timer = loadingTimers.get(mount);
    if (timer) { clearTimeout(timer); loadingTimers.delete(mount); }
    mount.classList.remove('is-loading', 'is-load-error');
    if (state === 'ready') {
      mount.classList.add('is-loaded');
      loader.classList.remove('is-error');
      loader.innerHTML = '<span class="card-load-pixels" aria-hidden="true"><i></i><i></i><i></i></span><span class="card-load-label">正在载入作品</span>';
      const placeholder = mount.querySelector('.portfolio-live-placeholder');
      if (placeholder) placeholder.hidden = true;
      loader.classList.add('is-hidden');
      window.setTimeout(() => loader.remove(), 260);
      activityRecompute();
      return;
    }
    if (state === 'error') {
      mount.classList.add('is-load-error');
      loader.classList.add('is-error');
      loader.innerHTML = '<span class="card-load-error-mark" aria-hidden="true">!</span><span class="card-load-label"></span>';
      loader.querySelector('.card-load-label').textContent = message || '暂时无法载入，请稍后重试';
      activityRecompute();
    }
  };
  // 超时从「这件作品真正开始加载」那一刻算起。启动改成队列后，远处的卡片
  // 可能排队十几秒才轮到；如果仍按进入视口计时，会把还在排队的作品误判成加载失败。
  const watchVisibleMount = (mount, onTimeout, delay = 15000) => {
    let started = false;
    const start = () => {
      if (started || mount.classList.contains('is-loaded')) return;
      started = true;
      loadingTimers.set(mount, window.setTimeout(onTimeout, delay));
    };
    if (mount.querySelector('iframe[data-preview-booted], iframe[src], script[src*="gongshui-open-source"]')) {
      start();
      return;
    }
    const card = mount.closest('.preview-card');
    if (!card) { start(); return; }
    card.addEventListener('site:previewboot', start, { once: true });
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
    // A frame whose document has not committed yet still holds its initial
    // about:blank page and inherits the host origin: the ping cannot reach the
    // artwork there and only logs a console warning. The load listener pings later.
    if (frame.contentDocument?.location?.href === 'about:blank') return;
    const type = frame.matches('[data-pds-preview]') ? 'pds-ping'
      : frame.matches('[data-composition-frame]') ? 'pixel-orbit-ping' : '';
    if (type) frame.contentWindow.postMessage({ type }, PREVIEW_ORIGIN);
  };

  // A slow network must never leave an error panel covering a work that is still
  // painting. When the timeout fires and the mount already has a frame, step aside
  // and show whatever the artwork has; only a mount without any frame is a failure.
  const settleOnTimeout = (mount, message) => {
    if (mount.querySelector('iframe')) setMountState(mount, 'ready');
    else setMountState(mount, 'error', message);
  };

  const initArtworkLoading = () => {
    document.querySelectorAll('.preview-card .preview-mount').forEach(mount => {
      const live = mount.querySelector('[data-live-preview]');
      const frame = mount.querySelector('iframe');
      getLoader(mount);
      if (live) {
        // The embed script itself is deferred and may still be downloading, so this
        // clock only guards the case where the embed never mounts at all.
        watchVisibleMount(mount, () => settleOnTimeout(mount, '作品初始化超时，请刷新页面重试'), 45000);
        return; // Live embeds report readiness through gongshui:embed:ready.
      }
      if (frame) {
        const needsHandshake = frame.matches('[data-pds-preview], [data-composition-frame]');
        // The boot gate started this frame before this script ran. If a light artwork
        // document had already finished, its load event is gone and the loader would
        // sit on top of a finished picture until the timeout.
        if (frame.dataset.previewLoaded) {
          setMountState(mount, 'ready');
          return;
        }
        frame.addEventListener('load', () => {
          // Only the two host-controlled pixel previews need a postMessage
          // handshake. Ordinary standalone pages (including pure-black Red)
          // are ready as soon as their iframe document fires load.
          if (frame.hasAttribute('data-ready-on-load') || !needsHandshake) {
            setMountState(mount, 'ready');
            return;
          }
          const label = mount.querySelector('.card-load-label');
          if (label && mount.classList.contains('is-loading')) label.textContent = '作品文档已载入，正在确认画面就绪';
          pingPreview(frame);
        }, { once: true });
        frame.addEventListener('error', () => setMountState(mount, 'error', '作品画面加载失败'), { once: true });
        // Ordinary documents get a longer navigation window. Only PDS / Orbit
        // wait for their explicit ready message after document load.
        watchVisibleMount(
          mount,
          () => settleOnTimeout(mount, needsHandshake ? '作品初始化超时，请稍后重试' : '作品文档加载超时，请检查网络后重试'),
          needsHandshake ? 25000 : 35000
        );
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
      // Keep "open the work" on the edition that is actually showing.
      const openLink = panel?.querySelector('.project-link');
      if (openLink && links[version]) openLink.href = links[version];
      if (typeof onChange === 'function') {
        // A callback bug must never abort the switch itself.
        try { onChange(version); } catch (error) { console.error('[portfolio-preview] onChange failed', error); }
      }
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

  // Version switchers are per-work extras. One failing work must never stop the
  // host adaptation that follows (loading states, live embeds, off-screen pausing).
  const safeSwitcher = options => {
    try {
      return createVersionSwitcher(options);
    } catch (error) {
      console.error('[portfolio-preview] version switcher failed', error);
      return null;
    }
  };

  // Chrome Cube: V4 is the current edition, V3 the earlier one, V5 the newest.
  // Siri Glass: 2.5.0 (Dynamic Island rebuild) is on show; 2.2.0 and the
  // 2.3.0 / 2.4.0 studies stay loadable and untouched.
  safeSwitcher({
    frame: document.querySelector('#siri-glass-card iframe'),
    mount: document.querySelector('#siri-glass-card .preview-mount'),
    panel: document.getElementById('siri-glass-work-panel'),
    attr: 'data-siri-glass-version',
    defaultVersion: 'v250',
    order: ['v220', 'v230', 'v240', 'v250'],
    warm: ['v230', 'v240'],
    allow: 'fullscreen',
    links: {
      v220: 'https://gsvegetable.github.io/gongshui-open-source/siri-glass/',
      v230: 'https://gsvegetable.github.io/gongshui-open-source/siri-glass/versions/2.3.0/',
      v240: 'https://gsvegetable.github.io/gongshui-open-source/siri-glass/versions/2.4.0/',
      v250: 'https://gsvegetable.github.io/gongshui-open-source/siri-glass/versions/2.5.0/'
    },
    labels: {
      v220: 'Siri Glass 2.2.0 原版',
      v230: 'Siri Glass 2.3.0 光学实验',
      v240: 'Siri Glass 2.4.0 参数实验',
      v250: 'Siri Glass 2.5.0 灵动岛'
    },
  });

  safeSwitcher({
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

  // Thorn Rose: keep 1.0 intact and use the newly added 2.0 as the default.
  safeSwitcher({
    frame: document.querySelector('#thorn-switch-card iframe'),
    mount: document.querySelector('#thorn-switch-card .preview-mount'),
    panel: document.getElementById('thorn-switch-work-panel'),
    attr: 'data-thorn-switch-version',
    defaultVersion: 'v20',
    order: ['v10', 'v20'],
    warm: ['v10'],
    allow: 'fullscreen',
    links: {
      v10: 'https://gsvegetable.github.io/gongshui-open-source/thorn-switch/',
      v20: 'https://gsvegetable.github.io/gongshui-open-source/thorn-switch/versions/2.0/'
    },
    labels: {
      v10: '荆棘玫瑰 1.0',
      v20: '荆棘玫瑰 2.0'
    }
  });

  // Flower Numbers: the original 1.0 stays intact, 2.0 adds the gradient
  // petals, the leaf layer and the staggered flight between numbers.
  safeSwitcher({
    frame: document.querySelector('#flower-numbers-card iframe'),
    mount: document.querySelector('#flower-numbers-card .preview-mount'),
    panel: document.getElementById('flower-numbers-work-panel'),
    attr: 'data-flower-numbers-version',
    defaultVersion: 'v2',
    order: ['v1', 'v2'],
    warm: ['v1'],
    links: {
      v1: 'https://gsvegetable.github.io/gongshui-open-source/flower-numbers/',
      v2: 'https://gsvegetable.github.io/gongshui-open-source/flower-numbers/versions/2.0/'
    },
    labels: {
      v1: '花朵数字 1.0 原版',
      v2: '花朵数字 2.0 渐变花瓣'
    }
  });

  // Roman Columns: four editions of the same column family, from a single
  // Corinthian column to the three-column court. The heavier editions load on
  // demand instead of all at once.
  safeSwitcher({
    frame: document.querySelector('#roman-columns-card iframe'),
    mount: document.querySelector('#roman-columns-card .preview-mount'),
    panel: document.getElementById('roman-columns-work-panel'),
    attr: 'data-roman-columns-version',
    defaultVersion: 'v4',
    order: ['v1', 'v2', 'v3', 'v4'],
    warm: [],
    allow: 'fullscreen',
    links: {
      v1: 'https://gsvegetable.github.io/gongshui-open-source/roman-columns/',
      v2: 'https://gsvegetable.github.io/gongshui-open-source/roman-columns/versions/2.0/',
      v3: 'https://gsvegetable.github.io/gongshui-open-source/roman-columns/versions/3.0/',
      v4: 'https://gsvegetable.github.io/gongshui-open-source/roman-columns/versions/4.0/'
    },
    labels: {
      v1: '罗马立柱 1.0 科林斯柱',
      v2: '罗马立柱 2.0 科林斯与葡萄藤柱',
      v3: '罗马立柱 3.0 三柱庭 · 天穹柱',
      v4: '罗马立柱 4.0 三柱庭 · 人物柱'
    },
    // 每个版本能看的部位不一样，详情面板里的按钮要跟着换
    onChange: version => window.dispatchEvent(new CustomEvent('gongshui:workversion', { detail: { work: 'roman-columns', version } }))
  });

  // Jungle Rally: the quiet cockpit scene is the default; the race build with
  // the driving controls and the synthesised engine loads on demand.
  safeSwitcher({
    frame: document.querySelector('#jungle-rally-card iframe'),
    mount: document.querySelector('#jungle-rally-card .preview-mount'),
    panel: document.getElementById('jungle-rally-work-panel'),
    attr: 'data-jungle-rally-version',
    defaultVersion: 'v1',
    order: ['v1', 'v2', 'v3'],
    warm: [],
    allow: 'fullscreen; autoplay',
    links: {
      v1: 'https://gsvegetable.github.io/gongshui-open-source/jungle-rally/',
      v2: 'https://gsvegetable.github.io/gongshui-open-source/jungle-rally/versions/2.0/',
      v3: 'https://gsvegetable.github.io/gongshui-open-source/jungle-rally/versions/3.0/'
    },
    labels: {
      v1: '雨林拉力 1.0 车内环视',
      v2: '雨林拉力 2.0 可驾驶的比赛',
      v3: '雨林拉力 3.0 AAA 版'
    }
  });

  // Magnetic Switch: 2.0 is the cold metal original, 3.0 turns the same
  // charge model into a translucent soft body. The jelly edition is the one on
  // show; the metal one stays intact and loads on demand.
  safeSwitcher({
    frame: document.querySelector('#magnetic-switch-card iframe'),
    mount: document.querySelector('#magnetic-switch-card .preview-mount'),
    panel: document.getElementById('magnetic-switch-work-panel'),
    attr: 'data-magnetic-switch-version',
    defaultVersion: 'v1',
    order: ['v1', 'v2'],
    warm: ['v1'],
    allow: 'fullscreen',
    links: {
      v1: 'https://gsvegetable.github.io/gongshui-open-source/magnetic-switch/',
      v2: 'https://gsvegetable.github.io/gongshui-open-source/magnetic-switch/versions/3.0/'
    },
    labels: {
      v1: '磁吸 2.0 金属版',
      v2: '磁吸 3.0 果冻版'
    }
  });

  // Stone Steps: 1.0 is the plain build, 2.0 adds the photoreal pass —
  // environment light, dew, six petal shapes, bump maps and dispersion. The
  // scene is heavy, so the plain edition is not warmed up.
  safeSwitcher({
    frame: document.querySelector('#stone-steps-card iframe'),
    mount: document.querySelector('#stone-steps-card .preview-mount'),
    panel: document.getElementById('stone-steps-work-panel'),
    attr: 'data-stone-steps-version',
    defaultVersion: 'v2',
    order: ['v1', 'v2'],
    warm: [],
    allow: 'fullscreen',
    links: {
      v1: 'https://gsvegetable.github.io/gongshui-open-source/stone-steps/',
      v2: 'https://gsvegetable.github.io/gongshui-open-source/stone-steps/versions/2.0/'
    },
    labels: {
      v1: '石阶与白花 1.0 基础版',
      v2: '石阶与白花 2.0 写实版'
    }
  });

  // Flower in a Bottle: 4.0 (the bloom timeline) is on show; the 3.0 original
  // stays intact and loads on demand.
  safeSwitcher({
    frame: document.querySelector('#flower-bottle-card iframe'),
    mount: document.querySelector('#flower-bottle-card .preview-mount'),
    panel: document.getElementById('flower-bottle-work-panel'),
    attr: 'data-flower-bottle-version',
    defaultVersion: 'v3',
    order: ['v3', 'v4'],
    warm: [],
    allow: 'fullscreen',
    links: {
      v3: 'https://gsvegetable.github.io/gongshui-open-source/flower-bottle/versions/3.0/',
      v4: 'https://gsvegetable.github.io/gongshui-open-source/flower-bottle/'
    },
    labels: {
      v3: '瓶中花 3.0 原版',
      v4: '瓶中花 4.0 生长版'
    },
    // 3.0 只有复位视角，4.0 多一个重新生长：换版本时详情面板的按钮要跟着换
    onChange: version => window.dispatchEvent(new CustomEvent('gongshui:workversion', { detail: { work: 'flower-bottle', version } }))
  });


  // Blade Flash: three editions of the same slash. The 2.0 edition (the one on
  // show) hides the G gesture, and only that edition has the tone toggle - so
  // the inline button in the detail panel follows the version.
  safeSwitcher({
    frame: document.querySelector('#blade-flash-card iframe'),
    mount: document.querySelector('#blade-flash-card .preview-mount'),
    panel: document.getElementById('blade-flash-work-panel'),
    attr: 'data-blade-flash-version',
    defaultVersion: 'v2',
    order: ['v1', 'v2', 'v3'],
    warm: [],
    allow: 'fullscreen; autoplay',
    links: {
      v1: 'https://gsvegetable.github.io/gongshui-open-source/blade-flash/',
      v2: 'https://gsvegetable.github.io/gongshui-open-source/blade-flash/versions/2.0/',
      v3: 'https://gsvegetable.github.io/gongshui-open-source/blade-flash/versions/3.0/'
    },
    labels: {
      v1: '刀光 1.0 简洁版',
      v2: '刀光 2.0 彩蛋版',
      v3: '刀光 3.0 完整渲染版'
    },
    onChange: version => window.dispatchEvent(new CustomEvent('gongshui:workversion', { detail: { work: 'blade-flash', version } }))
  });

  // Chernobyl Corridor: the same abandoned corridor in three fidelity steps. The
  // 3.0 edition (the one on show) is the photo level 2 build with day and night.
  safeSwitcher({
    frame: document.querySelector('#chernobyl-corridor-card iframe'),
    mount: document.querySelector('#chernobyl-corridor-card .preview-mount'),
    panel: document.getElementById('chernobyl-corridor-work-panel'),
    attr: 'data-chernobyl-corridor-version',
    defaultVersion: 'v3',
    order: ['v1', 'v2', 'v3'],
    warm: [],
    allow: 'fullscreen',
    links: {
      v1: 'https://gsvegetable.github.io/gongshui-open-source/chernobyl-corridor/',
      v2: 'https://gsvegetable.github.io/gongshui-open-source/chernobyl-corridor/versions/2.0/',
      v3: 'https://gsvegetable.github.io/gongshui-open-source/chernobyl-corridor/versions/3.0/'
    },
    labels: {
      v1: '切尔诺贝利辐射走廊 1.0 基础版',
      v2: '切尔诺贝利辐射走廊 2.0 照片级',
      v3: '切尔诺贝利辐射走廊 3.0 照片级 2'
    },
    onChange: version => window.dispatchEvent(new CustomEvent('gongshui:workversion', { detail: { work: 'chernobyl-corridor', version } }))
  });

  // Mahogany Cabinet: the hinged 2.0 is on show; the 1.0 track drawers stay
  // loadable and untouched.
  safeSwitcher({
    frame: document.querySelector('#mahogany-cabinet-card iframe'),
    mount: document.querySelector('#mahogany-cabinet-card .preview-mount'),
    panel: document.getElementById('mahogany-cabinet-work-panel'),
    attr: 'data-mahogany-cabinet-version',
    defaultVersion: 'v2',
    order: ['v1', 'v2'],
    warm: [],
    allow: 'fullscreen',
    links: {
      v1: 'https://gsvegetable.github.io/gongshui-open-source/mahogany-cabinet/',
      v2: 'https://gsvegetable.github.io/gongshui-open-source/mahogany-cabinet/versions/2.0/'
    },
    labels: {
      v1: '桃花心木收藏柜 1.0 轨道抽屉',
      v2: '桃花心木收藏柜 2.0 铰链抽屉'
    }
  });

  // Pixel Fridge Magnets: the twenty-eight sticker edition is on show; the
  // original six stickers stay loadable.
  safeSwitcher({
    frame: document.querySelector('#pixel-fridge-magnet-card iframe'),
    mount: document.querySelector('#pixel-fridge-magnet-card .preview-mount'),
    panel: document.getElementById('pixel-fridge-magnet-work-panel'),
    attr: 'data-pixel-fridge-magnet-version',
    defaultVersion: 'v2',
    order: ['v1', 'v2'],
    warm: [],
    allow: '',
    links: {
      v1: 'https://gsvegetable.github.io/gongshui-open-source/pixel-fridge-magnet/',
      v2: 'https://gsvegetable.github.io/gongshui-open-source/pixel-fridge-magnet/versions/2.0/'
    },
    labels: {
      v1: '像素冰箱贴 1.0 六张贴纸',
      v2: '像素冰箱贴 2.0 二十八张飘落'
    }
  });

  // Fries 360: the table scene with the post chain is on show; the plain
  // turntable stays loadable.
  safeSwitcher({
    frame: document.querySelector('#fries-card iframe'),
    mount: document.querySelector('#fries-card .preview-mount'),
    panel: document.getElementById('fries-work-panel'),
    attr: 'data-fries-version',
    defaultVersion: 'v2',
    order: ['v1', 'v2'],
    warm: [],
    allow: 'fullscreen',
    links: {
      v1: 'https://gsvegetable.github.io/gongshui-open-source/fries/',
      v2: 'https://gsvegetable.github.io/gongshui-open-source/fries/versions/2.0/'
    },
    labels: {
      v1: '薯条 360° 1.0 转盘',
      v2: '薯条 360° 2.0 桌面场景'
    }
  });

  // Pause previews at the host layer. This leaves artwork source and rendering
  // parameters untouched, while preventing hidden or surplus WebGL/Canvas loops
  // from competing with the preview the visitor is actually looking at.
  //
  // Four rules:
  //  1. Off-screen cards get .site-preview-paused (visibility:hidden) and a pause
  //     message. visibility:hidden alone only hides pixels — the iframe's rAF loop
  //     keeps running, so the work's pause shim listens for the message and stops.
  //     A visible card must never get .site-preview-paused or it would go blank.
  //  2. The whole desktop grid fits in one viewport (4×3 cards, ~226px tall), so
  //     "in viewport" alone still starts all 11 works at once. A hard cap keeps at
  //     most MAX_ACTIVE works animating; the rest hold their last frame
  //     (.site-preview-frozen). Hover / focus / opening a card promotes it.
  //  3. While one work is open (or flying open / closed), every other work is
  //     parked: the visitor only sees the open artwork behind the mask, and the
  //     click → animation feedback must not compete with ten other render loops.
  //  4. Idle groups rotate a step every ROTATE_MS so the gallery keeps moving
  //     without ever exceeding the cap.
  //
  // The cap is a ceiling, not a starting point. An earlier version raised the
  // budget whenever the *host* page reported smooth frames, up to every visible
  // card; that sampler cannot see the cost inside cross-origin artwork iframes, so
  // on a normal GPU machine it climbed straight back to all 11 works and the jank
  // returned. The sampler now stays inside [1, MAX_ACTIVE]: it steps down when the
  // host itself drops frames and may only step back up to the cap, never past it.
  const MAX_ACTIVE = window.matchMedia('(pointer: coarse)').matches ? 2 : 3;
  const ROTATE_MS = 9000;
  const postPreviewActivity = (card, paused) => {
    card.querySelectorAll('.preview-mount iframe').forEach(frame => {
      // A frame that has not committed yet still holds its about:blank page; a
      // cross-origin postMessage there only logs a warning.
      if (frame.contentDocument?.location?.href === 'about:blank') return;
      try {
        frame.contentWindow?.postMessage(
          { type: paused ? 'gongshui:embed:pause' : 'gongshui:embed:resume' },
          PREVIEW_ORIGIN
        );
      } catch (_) {}
    });
  };
  if ('IntersectionObserver' in window) {
    const inViewport = new WeakMap();
    const pausedNow = new WeakMap();
    const previewCards = [...document.querySelectorAll('.preview-card')];
    let promoted = null;
    let recomputeQueued = false;
    // Fixed ceiling; only a machine that cannot hold its own frames lowers it.
    let budget = MAX_ACTIVE;
    let sampling = false;
    let slowStreak = 0;
    let fastStreak = 0;
    let rotation = 0;
    let rotateTimer = 0;
    // Never freeze a work before it has painted its first frame: a work that is
    // paused right at "load" stays on a blank canvas until the visitor hovers it.
    const readyAt = new WeakMap();
    let graceTimer = 0;
    // 滚动时所有预览先停帧（滚停 160ms 再恢复），滚动手感不再被 WebGL 画布拖住。
    let scrollLock = false;
    let scrollTimer = 0;
    // 空闲旋转只在用户真正停下来一会儿之后才发生，不和滚动 / 操作抢帧。
    let lastInteraction = performance.now();
    const markInteraction = () => { lastInteraction = performance.now(); };

    const isReady = card => {
      const mount = card.querySelector('.preview-mount');
      const ready = !mount || mount.classList.contains('is-loaded') || mount.classList.contains('is-load-error');
      if (ready && !readyAt.has(card)) readyAt.set(card, performance.now());
      return ready;
    };
    const warmEnough = card => {
      const since = readyAt.get(card);
      if (since === undefined) return false;
      if (performance.now() - since >= 800) return true;
      if (!graceTimer) {
        graceTimer = window.setTimeout(() => { graceTimer = 0; scheduleRecompute(); }, 900);
      }
      return false;
    };
    const isAnimating = card => card.classList.contains('is-open') ||
      card.classList.contains('is-animating') || card.classList.contains('is-closing');
    const centerDistance = card => {
      const rect = card.getBoundingClientRect();
      return Math.abs((rect.top + rect.bottom) / 2 - window.innerHeight / 2);
    };
    const recompute = () => {
      recomputeQueued = false;
      const busy = previewCards.filter(isAnimating);
      const wanted = busy.length
        ? busy
        : previewCards.filter(card => inViewport.get(card) || card === promoted);
      wanted.sort((a, b) => {
        const pa = (isAnimating(a) || a === promoted) ? 0 : 1;
        const pb = (isAnimating(b) || b === promoted) ? 0 : 1;
        return pa !== pb ? pa - pb : centerDistance(a) - centerDistance(b);
      });
      // An open work gets the machine to itself; otherwise the cap applies and the
      // idle group rotates one card at a time.
      let active;
      if (busy.length) {
        active = new Set(busy);
      } else if (scrollLock) {
        active = new Set();
      } else if (wanted.length > budget && rotation) {
        const start = rotation % wanted.length;
        active = new Set(wanted.slice(start).concat(wanted.slice(0, start)).slice(0, budget));
      } else {
        active = new Set(wanted.slice(0, budget));
      }
      const quiet = busy.length > 0 || scrollLock;
      previewCards.forEach(card => {
        const hide = !inViewport.get(card) && !isAnimating(card) && card !== promoted;
        // Works that have not finished their ready handshake are left alone until then.
        // 打开作品或正在滚动时，已经就绪的作品立刻停，不必再等 800ms 预热。
        const freeze = !active.has(card) && isReady(card) && (quiet || warmEnough(card));
        const paused = hide || freeze;
        card.classList.toggle('site-preview-paused', hide);
        card.classList.toggle('site-preview-frozen', freeze);
        if (pausedNow.get(card) !== paused) {
          pausedNow.set(card, paused);
          postPreviewActivity(card, paused);
        }
      });
      // Start measuring frame pace only once every work has finished its handshake,
      // so the boot storm is not mistaken for steady-state jank.
      if (!sampling && previewCards.every(isReady)) startSampling();
    };
    const scheduleRecompute = () => {
      if (recomputeQueued) return;
      recomputeQueued = true;
      requestAnimationFrame(recompute);
    };
    activityRecompute = scheduleRecompute;

    const startSampling = () => {
      if (sampling) return;
      sampling = true;
      let sampleStart = 0;
      let sampleFrames = 0;
      // The first seconds after the last artwork reports ready are still the boot
      // tail (shader compiles, first paints). Judge only the settled gallery.
      let settleUntil = performance.now() + 4000;
      const tick = now => {
        if (!sampleStart) { sampleStart = now; sampleFrames = 0; }
        sampleFrames++;
        const elapsed = now - sampleStart;
        if (elapsed >= 1000) {
          const fps = (sampleFrames * 1000) / elapsed;
          sampleFrames = 0;
          sampleStart = now;
          // A hidden tab wakes up with one long gap, and frames drawn while a work is
          // open say nothing about the gallery: only judge the idle gallery.
          if (elapsed < 3000 && now > settleUntil && !previewCards.some(isAnimating) && !scrollLock) {
            if (fps < 40) {
              fastStreak = 0;
              slowStreak++;
              if (slowStreak >= 2 && budget > 1) { budget -= 1; slowStreak = 0; scheduleRecompute(); }
            } else if (fps > 55) {
              slowStreak = 0;
              fastStreak++;
              // Recovery is capped at MAX_ACTIVE and needs a long clean streak, so a
              // single stutter cannot ratchet the gallery back to every work at once.
              if (fastStreak >= 6 && budget < MAX_ACTIVE) { budget += 1; fastStreak = 0; scheduleRecompute(); }
            } else {
              slowStreak = 0;
              fastStreak = 0;
            }
          } else {
            slowStreak = 0;
            fastStreak = 0;
          }
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };

    // Idle rotation: briefly wake the next visible card so the gallery keeps moving
    // even though only a few works render at a time.
    const armRotation = () => {
      if (rotateTimer) return;
      rotateTimer = window.setTimeout(() => {
        rotateTimer = 0;
        if (!document.hidden && !promoted && !scrollLock && !previewCards.some(isAnimating)
            && performance.now() - lastInteraction > 6000) {
          rotation = (rotation + 1) % 1000000;
          scheduleRecompute();
        }
        armRotation();
      }, ROTATE_MS);
    };

    const previewVisibility = new IntersectionObserver(entries => {
      entries.forEach(entry => inViewport.set(entry.target, entry.isIntersecting));
      scheduleRecompute();
    }, { rootMargin: '420px 0px' });
    previewCards.forEach(card => previewVisibility.observe(card));
    if ('MutationObserver' in window) {
      const stateObserver = new MutationObserver(scheduleRecompute);
      previewCards.forEach(card => stateObserver.observe(card, { attributes: true, attributeFilter: ['class'] }));
    }
    const promote = card => {
      if (promoted === card) return;
      promoted = card;
      scheduleRecompute();
    };
    const demote = card => {
      if (promoted !== card) return;
      promoted = null;
      scheduleRecompute();
    };
    previewCards.forEach(card => {
      card.addEventListener('pointerenter', () => promote(card));
      card.addEventListener('pointerleave', () => demote(card));
      card.addEventListener('focusin', () => promote(card));
      card.addEventListener('focusout', () => demote(card));
    });
    document.addEventListener('click', event => {
      const card = event.target.closest?.('.preview-card');
      if (card) promote(card);
    }, true);

    // 滚动期间停掉所有预览帧；手停下来 160ms 再按当前能见范围恢复。
    window.addEventListener('scroll', () => {
      markInteraction();
      if (!scrollLock) {
        scrollLock = true;
        scheduleRecompute();
      }
      clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        scrollLock = false;
        scheduleRecompute();
      }, 160);
    }, { passive: true });
    ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'keydown'].forEach(type => {
      window.addEventListener(type, markInteraction, { passive: true });
    });

    // 卡片里的 iframe（尤其是嵌入脚本后建的）晚于暂停状态才载入时，补发一次 pause。
    document.addEventListener('load', event => {
      const frame = event.target;
      if (!frame || frame.tagName !== 'IFRAME') return;
      const card = frame.closest?.('.preview-card');
      if (!card || pausedNow.get(card) !== true) return;
      if (frame.contentDocument?.location?.href === 'about:blank') return;
      try {
        frame.contentWindow?.postMessage({ type: 'gongshui:embed:pause' }, PREVIEW_ORIGIN);
      } catch (_) {}
    }, true);

    // 打开作品的一瞬间就把其它已就绪的作品按下去，不等 class 变化触发的下一帧。
    pauseAllExceptPreviews = keepCard => {
      previewCards.forEach(card => {
        if (card === keepCard || !isReady(card)) return;
        if (pausedNow.get(card) === true) return;
        pausedNow.set(card, true);
        postPreviewActivity(card, true);
      });
    };

    scheduleRecompute();
    armRotation();
  }

  window.sitePreviewActivity = {
    pauseAllExcept: card => pauseAllExceptPreviews(card)
  };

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
      const src = knownProject || (iframe && (iframe.getAttribute('src') || iframe.getAttribute('data-src'))) || '';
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

  const applyEmbed = detail => {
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
      if (!ok) {
        setMountState(mount, 'error', '作品内部页面加载失败');
        return;
      }
      if (kind === 'liquid' && typeof detail.api.setVersion === 'function') {
        detail.api.setVersion(pendingLiquidVersion);
        if (pendingLiquidVersion === 'legacy') detail.api.setMode(pendingLiquidMode);
      }
      if (kind === 'navigation' || kind === 'eight') {
        requestAnimationFrame(() => requestAnimationFrame(() => setMountState(mount, 'ready')));
      } else {
        try {
          const origin = new URL(detail.iframe.src).origin;
          detail.iframe.contentWindow.postMessage({ type: 'gongshui:embed:ping' }, origin);
        } catch (_) {}
      }
    }).catch(() => setMountState(mount, 'error', '作品内部页面加载失败'));
    // Work-specific hooks are added by each loader after the runtime returns, so
    // they may be missing when a loader ships an older API.
    if (kind === 'globe') {
      if (typeof detail.api.onOpenWork === 'function') detail.api.onOpenWork(message => openWorkCard(message.workId));
      if (pendingGlobeWork && typeof detail.api.selectWork === 'function') detail.api.selectWork(pendingGlobeWork);
    } else if (kind === 'corridor') {
      if (typeof detail.api.onOpen === 'function') detail.api.onOpen(message => openWorkCard(message.id));
      if (typeof detail.api.setItems === 'function') detail.api.setItems(collectBookmarkItems());
    }
  };

  // The shared runtime dispatches gongshui:embed:ready from inside mount(), before the
  // work's own loader has finished adding its API methods. Run after the current
  // script so those methods exist when the host wires them up.
  const registerEmbed = detail => window.setTimeout(() => applyEmbed(detail), 0);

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


  /* 糸守湖：详情面板里的「黄昏 / 白昼 / 复位视角」直接对作品里的实时场景下指令。
     作品页用 postMessage 回传当前模式，按钮状态跟着场景走；
     作品文档还没载入时先记下意图，等它 ready 再补发一次。 */
  const itomoriSwitch = document.getElementById('itomori-lake-scene-switch');
  if (itomoriSwitch) {
    const frame = document.querySelector('#itomori-lake-card .preview-mount iframe');
    const modeButtons = [...itomoriSwitch.querySelectorAll('[data-itomori-mode]')];
    let pendingMode = null;
    const markMode = mode => {
      modeButtons.forEach(button => {
        const on = button.getAttribute('data-itomori-mode') === mode;
        button.classList.toggle('is-active', on);
        button.setAttribute('aria-pressed', String(on));
      });
    };
    const tell = payload => {
      if (!frame || !frame.contentWindow) return;
      if (frame.contentDocument && frame.contentDocument.location.href === 'about:blank') return;
      try { frame.contentWindow.postMessage(payload, PREVIEW_ORIGIN); } catch (_) {}
    };
    modeButtons.forEach(button => {
      button.addEventListener('click', () => {
        const mode = button.getAttribute('data-itomori-mode');
        pendingMode = mode;
        markMode(mode);
        tell({ type: 'itomori:mode', mode });
      });
    });
    const resetButton = itomoriSwitch.querySelector('[data-itomori-reset]');
    if (resetButton) {
      resetButton.addEventListener('click', () => tell({ type: 'itomori:command', command: 'reset' }));
    }
    if (frame) {
      frame.addEventListener('load', () => {
        if (pendingMode) tell({ type: 'itomori:mode', mode: pendingMode });
      }, { once: true });
    }
    window.addEventListener('message', event => {
      if (event.origin !== PREVIEW_ORIGIN || !event.data) return;
      if (event.data.type !== 'itomori:state') return;
      if (!frame || event.source !== frame.contentWindow) return;
      if (pendingMode && pendingMode !== event.data.mode) {
        // 作品还没追上我们要求的模式：再补一次指令，不要动按钮。
        tell({ type: 'itomori:mode', mode: pendingMode });
        return;
      }
      // 作品确认了：清掉待发意图，之后它报告什么按钮就跟什么。
      pendingMode = null;
      markMode(event.data.mode);
    });
  }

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