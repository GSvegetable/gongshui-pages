/* 水银液态开关 · 侧边面板的实时状态
   只读取作品对外暴露的 onChange(开/关) 事件，不碰作品内部。
   版本切换、原始版模式按钮由 portfolio-preview.js 接管，这里只同步「引擎」显示。 */
(() => {
  'use strict';
  const panel = document.getElementById('liquid-toggle-work-panel');
  if (!panel) return;
  const tube = panel.querySelector('[data-lp-tube]');
  const stateEl = panel.querySelector('[data-lp-state]');
  const countEl = panel.querySelector('[data-lp-count]');
  const engineEl = panel.querySelector('[data-lp-engine]');
  if (!tube || !stateEl || !countEl || !engineEl) return;

  const VERSIONS = { legacy: '1.7.3', math: '3.1.0', math2: '2.0.4', v4: '4.0.0' };
  let on = false;
  let count = 0;
  let bound = null;

  const render = () => {
    tube.dataset.on = String(on);
    stateEl.dataset.on = String(on);
    stateEl.textContent = on ? 'ON' : 'OFF';
    countEl.textContent = String(count);
  };

  const bind = api => {
    if (!api || bound === api || typeof api.onChange !== 'function') return;
    bound = api;
    api.onChange(detail => {
      const next = !!(detail && detail.checked);
      // 切换引擎版本时新画面会回放一次当前状态，状态没变就不算一次切换
      if (next === on) return;
      on = next;
      count += 1;
      render();
    });
  };

  const mount = document.querySelector('[data-live-preview="liquid"]');
  if (mount && mount.gongshuiEmbed) bind(mount.gongshuiEmbed);
  window.addEventListener('gongshui:embed:ready', event => {
    const detail = event.detail;
    if (detail && detail.kind === 'liquid-toggle' && detail.element === mount) bind(detail.api);
  });

  panel.querySelectorAll('[data-liquid-version]').forEach(button => {
    button.addEventListener('click', () => {
      engineEl.textContent = VERSIONS[button.dataset.liquidVersion] || engineEl.textContent;
    });
  });

  render();
})();
