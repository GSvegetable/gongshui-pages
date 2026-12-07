/* 记录哪些 iframe 已经加载完成。
   必须在 <head> 里同步加载：portfolio-preview.js 在页面最末尾才执行，
   那时靠缓存秒开的 iframe 早就触发过 load 了，晚绑定的监听会错过它，
   加载遮罩就永远不会消失。这里用 window 捕获阶段提前把它们记下来。 */
(() => {
  'use strict';
  const loaded = new WeakSet();
  window.addEventListener('load', event => {
    const target = event.target;
    if (!target || target.tagName !== 'IFRAME') return;
    const src = target.getAttribute('src');
    if (src && src !== 'about:blank') loaded.add(target);
  }, true);
  window.__siteFrameLoaded = {
    has: frame => loaded.has(frame),
    reset: frame => { loaded.delete(frame); }
  };
})();
