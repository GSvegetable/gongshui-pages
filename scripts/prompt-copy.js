/* Copy the AI prompt that rebuilds a work.
 *
 * Every work can carry a prompt: copy it, paste it into a coding AI, and the
 * AI writes the piece again. The text is authored in the works repository
 * (projects/<slug>/prompt.zh.txt) and generated into prompts/<slug>.json here,
 * so the site and the repository can never drift apart.
 *
 * The file is fetched on demand: one work carries a few kilobytes of prompt,
 * and the gallery must not carry all of them in its first paint.
 *
 * The button sits in the detail panel, next to "open work" and "source".
 * Clipboard access needs a secure context, so there is a textarea fallback for
 * file:// and older browsers.
 */
(() => {
  'use strict';

  const LABELS = {
    copied: { zh: '已复制', en: 'Copied', ja: 'コピーしました' },
    failed: { zh: '复制失败，请手动选中文本', en: 'Copy failed, select the text by hand', ja: 'コピー失敗。テキストを手動で選択してください' },
    empty: { zh: '这件作品还没有提示词', en: 'This work has no prompt yet', ja: 'この作品にはまだプロンプトがありません' },
    loading: { zh: '正在读取…', en: 'Loading…', ja: '読み込み中…' }
  };

  const language = () => (window.siteI18n && window.siteI18n.lang) || 'zh';

  const label = key => {
    const table = LABELS[key] || {};
    const lang = language();
    return table[lang] || table.zh || table.en || '';
  };

  const copyText = async text => {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {}
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) {}
    document.body.removeChild(area);
    return ok;
  };

  const flash = (button, message) => {
    const text = button.querySelector('[data-prompt-label]');
    if (!text) return;
    const previous = text.getAttribute('data-prompt-rest') || text.textContent;
    text.setAttribute('data-prompt-rest', previous);
    text.textContent = message;
    button.classList.add('is-done');
    window.setTimeout(() => {
      text.textContent = previous;
      button.classList.remove('is-done');
    }, 1800);
  };

  const cache = new Map();

  const loadPrompt = async slug => {
    if (cache.has(slug)) return cache.get(slug);
    const promise = fetch('./prompts/' + encodeURIComponent(slug) + '.json')
      .then(response => {
        if (!response.ok) throw new Error('http ' + response.status);
        return response.json();
      });
    cache.set(slug, promise);
    return promise;
  };

  document.addEventListener('click', event => {
    const button = event.target.closest && event.target.closest('[data-prompt-copy]');
    if (!button) return;
    const slug = button.getAttribute('data-prompt-copy');
    if (!slug) return;

    flash(button, label('loading'));
    loadPrompt(slug).then(entry => {
      const lang = language();
      const text = entry[lang] || entry.zh || entry.en;
      if (!text) {
        flash(button, label('empty'));
        return;
      }
      return copyText(text).then(ok => {
        flash(button, label(ok ? 'copied' : 'failed'));
      });
    }).catch(() => {
      flash(button, label('failed'));
    });
  });
})();
