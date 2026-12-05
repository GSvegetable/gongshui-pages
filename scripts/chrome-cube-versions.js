  // Chrome Cube: retain each edition's iframe after its first load.
  // Re-visiting a version then swaps an already-loaded document instead of navigating again.
  const chromeCubeFrame = document.querySelector('#chrome-cube-card iframe');
  const chromeCubeMount = chromeCubeFrame?.parentElement;
  const chromeCubePanel = document.getElementById('chrome-cube-work-panel');
  const chromeCubeLinks = {
    v4: 'https://gsvegetable.github.io/gongshui-open-source/chrome-cube/',
    v3: 'https://gsvegetable.github.io/gongshui-open-source/chrome-cube/versions/v3/'
  };
  if (chromeCubeFrame && chromeCubeMount) {
    const chromeFrames = new Map([['v4', chromeCubeFrame]]);
    const chromeLoaded = new Set();
    let chromeActive = 'v4';
    let chromePending = null;
    if (chromeCubeMount.classList.contains('is-loaded')) chromeLoaded.add('v4');
    chromeCubeFrame.addEventListener('load', () => {
      chromeLoaded.add('v4');
      if (chromePending === 'v4') activateChromeCube('v4');
    }, { once: true });

    const updateChromeButtons = version => {
      document.querySelectorAll('[data-chrome-cube-version]').forEach(item => {
        const active = item.dataset.chromeCubeVersion === version;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-pressed', String(active));
      });
    };
    const activateChromeCube = version => {
      const target = chromeFrames.get(version);
      if (!target || !chromeLoaded.has(version)) {
        chromePending = version;
        return;
      }
      const previous = chromeFrames.get(chromeActive);
      if (previous && previous !== target) previous.style.display = 'none';
      target.style.display = 'block';
      target.title = 'Chrome Cube ' + version.toUpperCase() + ' 镀铬立方体展示';
      chromeActive = version;
      chromePending = null;
      updateChromeButtons(version);
    };
    const ensureChromeFrame = version => {
      if (chromeFrames.has(version)) return chromeFrames.get(version);
      const frame = document.createElement('iframe');
      frame.className = chromeCubeFrame.className;
      frame.title = 'Chrome Cube ' + version.toUpperCase() + ' 镀铬立方体展示';
      frame.loading = 'eager';
      frame.referrerPolicy = 'no-referrer';
      frame.allow = 'fullscreen';
      frame.style.display = 'none';
      frame.addEventListener('load', () => {
        chromeLoaded.add(version);
        if (chromePending === version) activateChromeCube(version);
      }, { once: true });
      frame.addEventListener('error', () => {
        chromeFrames.delete(version);
        if (chromePending === version) chromePending = null;
        frame.remove();
      }, { once: true });
      chromeFrames.set(version, frame);
      chromeCubeMount.appendChild(frame);
      frame.src = chromeCubeLinks[version];
      return frame;
    };
    document.querySelectorAll('[data-chrome-cube-version]').forEach(button => {
      button.addEventListener('click', () => {
        const version = button.dataset.chromeCubeVersion === 'v3' ? 'v3' : 'v4';
        updateChromeButtons(version);
        if (version === chromeActive) { chromePending = null; updateChromeButtons(version); return; }
        const frame = ensureChromeFrame(version);
        if (chromeLoaded.has(version)) activateChromeCube(version);
        else chromePending = version;
      });
    });

    // Warm V3 only after the user opens this work; keep it out of the page's initial load.
    if (chromeCubePanel && 'MutationObserver' in window) {
      const panelObserver = new MutationObserver(() => {
        if (!chromeCubePanel.classList.contains('is-active')) return;
        panelObserver.disconnect();
        const warm = () => ensureChromeFrame('v3');
        if ('requestIdleCallback' in window) window.requestIdleCallback(warm, { timeout: 1800 });
        else window.setTimeout(warm, 500);
      });
      panelObserver.observe(chromeCubePanel, { attributes: true, attributeFilter: ['class'] });
    }
  }
