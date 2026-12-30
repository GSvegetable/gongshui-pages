const TRUSTED_PREVIEW_ORIGIN = 'https://gsvegetable.github.io';

/* =========================================================
   0. 作品自动发现 + 全局状态
   ---------------------------------------------------------
   页面里每个 <article class="preview-card" data-id="..." data-detail="详情面板的id">
   就是一个作品。不需要在这里登记任何东西，新作品复制卡片进 index.html 就自动生效。
   ========================================================= */
const works = [...document.querySelectorAll('.preview-card[data-id]')].map(card => ({
  id: card.dataset.id,
  card,
  mount: card.querySelector('.preview-mount'),
  panel: card.dataset.detail ? document.getElementById(card.dataset.detail) : null,
  ghost: null,   // 展开期间留在原位的占位卡片
  stageW: 0      // 作品内容(舞台)的固定像素宽度
}));

/* 关闭作品 / 打开另一件作品时，把其它 iframe 里还在响的声音全部停掉。
   作品侧由 _embed/pause-shim.js 统一接管：收到 silence 就挂起所有 AudioContext、
   暂停所有 <audio>/<video>，并且不会在之后的 resume 里自己回来。 */
const postWorkSilence = card => {
  if (!card) return;
  card.querySelectorAll('.preview-mount iframe').forEach(frame => {
    if (frame.contentDocument?.location?.href === 'about:blank') return;
    try {
      frame.contentWindow?.postMessage({ type: 'gongshui:embed:silence' }, TRUSTED_PREVIEW_ORIGIN);
    } catch (_) {}
  });
};
const silenceWorkAudio = keepCard => {
  works.forEach(work => { if (work.card !== keepCard) postWorkSilence(work.card); });
};

/* 打开作品时：这一件优先启动，后台预览队列暂停，
   其它已经就绪的预览立刻停帧 —— 打开动画和作品体验不再和十几张卡抢 GPU / 网络。 */
const focusOnWork = work => {
  if (!work) return;
  window.sitePreviewBoot?.bootNow?.(work.card);
  window.sitePreviewBoot?.hold?.(true);
  window.sitePreviewActivity?.pauseAllExcept?.(work.card);
};
const releaseWorkFocus = () => {
  window.sitePreviewBoot?.hold?.(false);
};

const AppState = {
  currentTab: 'home', // 'home' | 'bookmarks'
  searchQuery: '',
  bookmarks: [],            // 所有文件夹里作品的并集（老接口 / 云端同步仍用它）
  bookmarkFolders: [],      // [{ id, name, works: [workId] }]
  openFolderId: null,       // 收藏页当前打开的文件夹（null = 文件夹列表）
  activeWorkId: works.length ? works[0].id : null
};

try {
  const savedBookmarks = localStorage.getItem('ui-archive-bookmarks');
  if (savedBookmarks) AppState.bookmarks = JSON.parse(savedBookmarks);
} catch (_) {}

const saveBookmarks = () => {
  try { localStorage.setItem('ui-archive-bookmarks', JSON.stringify(AppState.bookmarks)); } catch (_) {}
};

/* =========================================================
   0.6 收藏夹：文件夹模式
   ---------------------------------------------------------
   收藏从「平铺的一串 id」升级成「文件夹 → 作品 id 列表」：
   · 文件夹结构存 localStorage 'ui-archive-bookmark-folders'，
     并跟偏好一起同步到云端（sync.js 的 bookmarkFolders）。
   · 老版本只有一串收藏 id：第一次加载时自动迁移进「我的收藏」文件夹。
   ========================================================= */
const FOLDERS_KEY = 'ui-archive-bookmark-folders';
const folderUid = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const workIdSet = () => new Set(works.map(w => w.id));

const normalizeFolders = list => (Array.isArray(list) ? list : [])
  .filter(f => f && typeof f.id === 'string' && typeof f.name === 'string')
  .map(f => ({
    id: f.id,
    name: String(f.name).slice(0, 24),
    works: (Array.isArray(f.works) ? f.works : []).filter(id => workIdSet().has(id))
  }));

const deriveBookmarkIds = () => {
  const set = new Set();
  AppState.bookmarkFolders.forEach(folder => folder.works.forEach(id => set.add(id)));
  AppState.bookmarks = Array.from(set);
};

const loadFolders = () => {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(FOLDERS_KEY) || '[]'); } catch (_) {}
  list = normalizeFolders(list);
  // 老数据迁移：没有文件夹但有收藏 → 装进一个「我的收藏」
  if (!list.length && AppState.bookmarks.length) {
    const works_ = AppState.bookmarks.filter(id => workIdSet().has(id));
    if (works_.length) list = [{ id: 'default', name: '我的收藏', works: works_ }];
  }
  AppState.bookmarkFolders = list;
  deriveBookmarkIds();
};

const saveFolders = ({ sync = true } = {}) => {
  deriveBookmarkIds();
  try { localStorage.setItem(FOLDERS_KEY, JSON.stringify(AppState.bookmarkFolders)); } catch (_) {}
  saveBookmarks();
  if (sync) {
    try { window.siteSync?.patchPrefs?.({ bookmarkFolders: JSON.stringify(AppState.bookmarkFolders) }); } catch (_) {}
  }
};

const folderById = id => AppState.bookmarkFolders.find(f => f.id === id) || null;
const folderOfWork = workId => AppState.bookmarkFolders.filter(f => f.works.includes(workId));

const workTitleOf = workId => {
  const w = works.find(item => item.id === workId);
  return w ? (w.card.querySelector('.card-title')?.textContent || '') : '';
};

/* 新建 / 重命名 / 删除 / 文件夹成员切换 */
const createFolder = (name, { workId = null } = {}) => {
  const folder = {
    id: folderUid(),
    name: (String(name || '').trim() || tr('folders.new', '新建文件夹')).slice(0, 24),
    works: workId ? [workId] : []
  };
  AppState.bookmarkFolders.push(folder);
  saveFolders();
  if (workId) window.siteSync?.setBookmark?.(workId, true);
  document.dispatchEvent(new CustomEvent('site:bookmarkchange'));
  return folder;
};

const toggleWorkInFolder = (workId, folderId) => {
  const folder = folderById(folderId);
  if (!folder || !workId) return;
  const had = AppState.bookmarks.includes(workId);
  if (folder.works.includes(workId)) folder.works = folder.works.filter(id => id !== workId);
  else folder.works.push(workId);
  const now = AppState.bookmarkFolders.some(f => f.works.includes(workId));
  saveFolders();
  if (had !== now) window.siteSync?.setBookmark?.(workId, now);
  document.dispatchEvent(new CustomEvent('site:bookmarkchange'));
  renderGallery();
};

const removeWorkFromFolder = (workId, folderId) => {
  const folder = folderById(folderId);
  if (!folder) return;
  folder.works = folder.works.filter(id => id !== workId);
  const still = AppState.bookmarkFolders.some(f => f.works.includes(workId));
  saveFolders();
  if (!still) window.siteSync?.setBookmark?.(workId, false);
  document.dispatchEvent(new CustomEvent('site:bookmarkchange'));
  renderGallery();
};

const renameFolder = (folderId, name) => {
  const folder = folderById(folderId);
  if (!folder) return;
  const next = String(name || '').trim().slice(0, 24);
  if (!next || next === folder.name) return;
  folder.name = next;
  saveFolders();
  renderGallery();
};

const deleteFolder = (folderId) => {
  const folder = folderById(folderId);
  if (!folder) return;
  if (!window.confirm('删除文件夹「' + folder.name + '」？')) return;
  const orphaned = folder.works.filter(id => !AppState.bookmarkFolders.some(f => f.id !== folderId && f.works.includes(id)));
  AppState.bookmarkFolders = AppState.bookmarkFolders.filter(f => f.id !== folderId);
  if (AppState.openFolderId === folderId) AppState.openFolderId = null;
  saveFolders();
  orphaned.forEach(id => window.siteSync?.setBookmark?.(id, false));
  document.dispatchEvent(new CustomEvent('site:bookmarkchange'));
  renderGallery();
};

/* =========================================================
   0.5 站点文案取词：中文回退写在调用处，英文走 index.html 的 siteI18n
   ---------------------------------------------------------
   语言切换后，搜索状态、空状态、放大按钮这些动态文案要跟着换，
   否则英文态里会残留中文。
   ========================================================= */
const siteLang = () => (document.documentElement.lang === 'en' ? 'en' : document.documentElement.lang === 'ja' ? 'ja' : 'zh');
const tr = (key, fallback, vars) => {
  // 中文就是页面上的原文，只有切到英文才查字典
  if (siteLang() === 'zh') return fallback;
  const i18n = window.siteI18n;
  if (i18n && typeof i18n.t === 'function') {
    const value = i18n.t(key, vars);
    if (value != null) return value;
  }
  return fallback;
};

/* =========================================================
   1. 导航、搜索与列表渲染
   ========================================================= */
const galleryCards = works.map(work => work.card);
const emptyState = document.getElementById('empty-state');
const galleryGrid = document.querySelector('main > .grid');

const emptyDesc = document.getElementById('empty-desc');
const searchInput = document.getElementById('search-input');
const searchWrapper = document.getElementById('search-wrapper');
const searchClear = document.getElementById('search-clear');

/* 搜索栏自动避让右上角工具组：根据实际按钮组宽度计算，不使用写死的预留值。
   按钮组宽度同时写进 --top-tools-w：style.css 里搜索栏的 right 默认值就是
   calc(28px + var(--top-tools-w) + 16px)，所以脚本还没执行的首屏也是对的宽度，
   不会先拉长再被脚本收回来。 */
(() => {
  const bar = document.getElementById('top-bar');
  const tools = document.getElementById('top-utility');
  if (!bar || !tools) return;
  const root = document.documentElement;
  const GAP = 16;
  const update = () => {
    const barStyle = getComputedStyle(bar);
    const toolsStyle = getComputedStyle(tools);
    const t = tools.getBoundingClientRect();
    if (toolsStyle.display !== 'none' && toolsStyle.visibility !== 'hidden' && t.width > 0) {
      root.style.setProperty('--top-tools-w', Math.round(t.width * 100) / 100 + 'px');
    }
    if (barStyle.display === 'none' || toolsStyle.display === 'none' ||
        toolsStyle.visibility === 'hidden') return;
    const b = bar.getBoundingClientRect();
    const overlapsVertically = b.top < t.bottom && b.bottom > t.top;
    const right = overlapsVertically
      ? Math.max(14, window.innerWidth - t.left + GAP)
      : 24;
    bar.style.right = `${right}px`;
  };
  update();
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(update);
    observer.observe(tools);
  }
  window.addEventListener('resize', update, { passive: true });
  window.addEventListener('orientationchange', update, { passive: true });
  window.addEventListener('load', update, { once: true });
})();


/* ---------- 模糊搜索 ----------
   整段包含算命中；再往前一步，查询的字符按顺序散落在标题里也算命中
   （搜「像素环」能命中「像素圆环」）。标题、英文名、标签、编号一起参与匹配；
   详情描述只做整段包含，否则长句会让模糊匹配变得毫无意义。 */
const norm = value => (value || '').toLowerCase().replace(/\s+/g, '');
const fuzzyMatch = (text, query) => {
  if (!query) return true;
  const t = norm(text);
  const q = norm(query);
  if (!q) return true;
  if (t.includes(q)) return true;
  let at = 0;
  for (const ch of q) {
    at = t.indexOf(ch, at);
    if (at === -1) return false;
    at += 1;
  }
  return true;
};

const searchTextOf = card => {
  const title = card.querySelector('.card-title')?.textContent || '';
  const tags = [...card.querySelectorAll('.work-tag')].map(t => t.textContent).join(' ');
  return [title, card.dataset.en || '', tags, card.dataset.id || ''].join(' ');
};

const searchDescOf = card => {
  const panel = card.dataset.detail ? document.getElementById(card.dataset.detail) : null;
  return panel?.querySelector('.detail-description')?.textContent || '';
};

/* 搜索过渡：没命中的卡片留在原地（absolute）往下滑出屏幕再隐藏，
   新命中的卡片从屏幕下方滑上来落进网格。用 Web Animations + CSS 类，
   不改 DOM 节点，卡片里的 iframe 不会重载。 */
const leavingAnimations = new Map();
const clearLeavingStyle = item => {
  item.classList.remove('is-leaving');
  item.style.left = '';
  item.style.top = '';
  item.style.width = '';
  item.style.height = '';
};

const renderGallery = () => {
  // The site is a single portfolio page; the old bookmarks tab is no longer navigable.
  AppState.currentTab = 'home';
  document.body.classList.remove('is-bookmarks');
  const query = norm(AppState.searchQuery);
  const reducedMotion = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const grid = document.getElementById('works');
  const gridRect = grid?.getBoundingClientRect();
  const leaving = [];
  const entering = [];
  let visibleWorks = 0;

  galleryCards.forEach(item => {
    const searchMatch = query
      ? (fuzzyMatch(searchTextOf(item), query) || norm(searchDescOf(item)).includes(query))
      : true;
    const wasHidden = item.classList.contains('hidden');
    const wasLeaving = item.classList.contains('is-leaving');
    if (searchMatch) {
      if (wasLeaving) {
        // 搜索词又改回来了：停下下滑动画，把卡片拉回网格原位。
        leavingAnimations.get(item)?.cancel();
        leavingAnimations.delete(item);
        clearLeavingStyle(item);
      } else if (wasHidden) {
        item.classList.remove('hidden');
        if (!reducedMotion) entering.push(item);
      }
      visibleWorks++;
    } else if (!wasHidden && !wasLeaving) {
      if (reducedMotion) item.classList.add('hidden');
      else leaving.push(item);
    }
  });

  if (leaving.length && grid && gridRect) {
    const gridStyle = getComputedStyle(grid);
    const borderLeft = parseFloat(gridStyle.borderLeftWidth) || 0;
    const borderTop = parseFloat(gridStyle.borderTopWidth) || 0;
    leaving.forEach(item => {
      const rect = item.getBoundingClientRect();
      item.style.left = (rect.left - gridRect.left - borderLeft) + 'px';
      item.style.top = (rect.top - gridRect.top - borderTop) + 'px';
      item.style.width = rect.width + 'px';
      item.style.height = rect.height + 'px';
      item.classList.add('is-leaving');
      const distance = Math.max(180, window.innerHeight - rect.top + 60);
      const anim = item.animate(
        [
          { transform: 'translateY(0)', opacity: 1 },
          { transform: 'translateY(' + distance + 'px)', opacity: 0 }
        ],
        { duration: 360, easing: 'cubic-bezier(.4, 0, .6, 1)' }
      );
      leavingAnimations.set(item, anim);
      const settle = () => {
        if (leavingAnimations.get(item) !== anim) return;
        leavingAnimations.delete(item);
        clearLeavingStyle(item);
        item.classList.add('hidden');
      };
      anim.addEventListener('finish', settle);
      anim.addEventListener('cancel', () => {
        if (leavingAnimations.get(item) === anim) leavingAnimations.delete(item);
      });
    });
  }

  if (entering.length) {
    requestAnimationFrame(() => {
      entering.forEach(item => {
        if (!item.isConnected || item.classList.contains('hidden')) return;
        const rect = item.getBoundingClientRect();
        const distance = Math.max(160, window.innerHeight - rect.top + 24);
        item.animate(
          [
            { transform: 'translateY(' + distance + 'px)', opacity: 0 },
            { transform: 'none', opacity: 1 }
          ],
          { duration: 420, easing: 'cubic-bezier(.22, .8, .2, 1)' }
        );
      });
    });
  }

  if (!visibleWorks) {
    emptyDesc.textContent = query
      ? tr('empty.noMatch', '没有找到匹配的作品')
      : tr('empty.noWorks', '还没有添加作品');
    emptyState.classList.add('visible');
  } else {
    emptyState.classList.remove('visible');
  }
};

const syncSearchUI = () => {
  const query = AppState.searchQuery;
  searchWrapper.classList.toggle('is-active', query.length > 0);
  searchClear.hidden = query.length === 0;
  searchInput.value = query;
};

const updateSearch = value => {
  AppState.searchQuery = value.trim();
  renderGallery();
  syncSearchUI();
};

/* ---------- Single-page portfolio: no side navigation or secondary page views. ---------- */
const setCompassView = () => {};

searchInput.addEventListener('input', event => updateSearch(event.target.value));
searchClear.addEventListener('click', () => { updateSearch(''); searchInput.focus(); });
searchWrapper.addEventListener('click', event => { if (event.target !== searchClear) searchInput.focus({ preventScroll: true }); });

document.addEventListener('keydown', event => {
  const target = event.target;
  const isTyping = target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
  if ((event.key === '/' && !isTyping) || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')) {
    event.preventDefault(); searchInput.focus(); searchInput.select(); return;
  }
  if (event.key === 'Escape' && document.activeElement === searchInput) {
    if (AppState.searchQuery) updateSearch(''); else searchInput.blur();
  }
});

loadFolders();
renderGallery();
syncSearchUI();

/* ---------- 文件夹内作品：右上角「移出文件夹」按钮 ---------- */
(() => {
  works.forEach(work => {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'bookmark-remove';
    remove.textContent = '✕';
    remove.addEventListener('click', event => {
      event.stopPropagation();
      if (!AppState.openFolderId) return;
      removeWorkFromFolder(work.id, AppState.openFolderId);
    });
    work.card.appendChild(remove);
  });

  const syncMeta = () => {
    const label = tr('folders.remove', '移出文件夹');
    works.forEach(work => {
      const remove = work.card.querySelector('.bookmark-remove');
      if (remove) {
        remove.setAttribute('aria-label', label);
        remove.title = label;
      }
    });
  };
  syncMeta();
  document.addEventListener('site:languagechange', syncMeta);
})();

/* =========================================================
   0.7 收藏夹 UI：工具栏 / 新建 / 返回 / 「收藏到文件夹」弹层
   ========================================================= */
(() => {
  // 云端偏好 / 其他设备把文件夹结构同步回来
  document.addEventListener('site:folders', () => {
    loadFolders();
    renderGallery();
    document.dispatchEvent(new CustomEvent('site:bookmarkchange'));
  });

  // 登录同步完成：把云端收藏并进文件夹（不在任何文件夹里的收进默认文件夹）
  document.addEventListener('site:synced', () => {
    const merged = new Set(Array.isArray(AppState.bookmarks) ? AppState.bookmarks : []);
    const known = new Set();
    AppState.bookmarkFolders.forEach(folder => {
      folder.works = folder.works.filter(id => merged.has(id));
      folder.works.forEach(id => known.add(id));
    });
    const orphan = Array.from(merged).filter(id => !known.has(id));
    if (orphan.length) {
      let def = AppState.bookmarkFolders.find(f => f.id === 'default') || AppState.bookmarkFolders[0];
      if (!def) {
        def = { id: 'default', name: '我的收藏', works: [] };
        AppState.bookmarkFolders.push(def);
      }
      def.works.push(...orphan);
    }
    saveFolders({ sync: false });
    renderGallery();
    document.dispatchEvent(new CustomEvent('site:bookmarkchange'));
  });

  /* ---------- 「收藏到文件夹」弹层 ---------- */
  let picker = null;
  let outsideHandler = null;
  const isMobileUI = () => window.matchMedia('(max-width: 600px)').matches;

  const build = () => {
    picker = document.createElement('div');
    picker.className = 'folder-picker';
    picker.id = 'folder-picker';
    picker.hidden = true;
    picker.setAttribute('role', 'dialog');
    picker.innerHTML =
      '<div class="fp-head"><span class="fp-title"></span>' +
      '<button class="fp-close" type="button" aria-label="关闭">×</button></div>' +
      '<div class="fp-list"></div>' +
      '<form class="fp-new"><input type="text" maxlength="24" autocomplete="off" />' +
      '<button type="submit" aria-label="新建文件夹">＋</button></form>';
    document.body.appendChild(picker);
    picker.querySelector('.fp-close').addEventListener('click', close);
    picker.addEventListener('click', event => event.stopPropagation());
    picker.querySelector('.fp-new').addEventListener('submit', event => {
      event.preventDefault();
      const input = picker.querySelector('.fp-new input');
      const name = input.value.trim();
      if (!name) { input.focus(); return; }
      createFolder(name, { workId: AppState.activeWorkId });
      input.value = '';
      renderList();
      position();
    });
  };

  const renderList = () => {
    if (!picker) return;
    picker.querySelector('.fp-title').textContent = tr('folders.picker.title', '收藏到文件夹');
    picker.querySelector('.fp-new input').placeholder = tr('folders.picker.new', '新建文件夹名…');
    const list = picker.querySelector('.fp-list');
    list.replaceChildren();
    const workId = AppState.activeWorkId;
    if (!AppState.bookmarkFolders.length) {
      const empty = document.createElement('p');
      empty.className = 'fp-empty';
      empty.textContent = tr('folders.empty', '还没有文件夹，下面新建一个');
      list.appendChild(empty);
    }
    AppState.bookmarkFolders.forEach(folder => {
      const inFolder = folder.works.includes(workId);
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'fp-row' + (inFolder ? ' is-in' : '');
      row.setAttribute('aria-pressed', String(inFolder));
      const check = document.createElement('span');
      check.className = 'fp-check';
      check.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.className = 'fp-name';
      name.textContent = folder.name;
      const count = document.createElement('span');
      count.className = 'fp-count';
      count.textContent = folder.works.length
        ? tr('folders.count', folder.works.length + ' 件', { n: folder.works.length })
        : '';
      row.append(check, name, count);
      row.addEventListener('click', () => {
        toggleWorkInFolder(workId, folder.id);
        renderList();
      });
      list.appendChild(row);
    });
  };

  const position = () => {
    if (!picker || picker.hidden) return;
    if (isMobileUI()) {
      picker.style.left = '';
      picker.style.top = '';
      return;
    }
    const btn = document.getElementById('bookmark-card');
    const rect = btn ? btn.getBoundingClientRect() : { right: window.innerWidth - 28, bottom: 84, top: 40 };
    const width = picker.offsetWidth || 264;
    const height = picker.offsetHeight || 300;
    let left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
    let top = rect.bottom + 12;
    if (top + height > window.innerHeight - 12) top = Math.max(12, rect.top - height - 12);
    picker.style.left = left + 'px';
    picker.style.top = top + 'px';
  };

  const open = () => {
    if (picker && !picker.hidden) { close(); return; }
    if (!picker) build();
    renderList();
    picker.hidden = false;
    position();
    setTimeout(() => {
      if (outsideHandler) document.removeEventListener('click', outsideHandler, true);
      outsideHandler = event => {
        if (picker.contains(event.target)) return;
        if (event.target.closest && event.target.closest('#bookmark-card')) return;
        close();
      };
      document.addEventListener('click', outsideHandler, true);
    }, 0);
  };

  const close = () => {
    if (!picker) return;
    picker.hidden = true;
    if (outsideHandler) {
      document.removeEventListener('click', outsideHandler, true);
      outsideHandler = null;
    }
  };

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && picker && !picker.hidden) close();
  });
  window.addEventListener('resize', position);

  window.siteFolderPicker = { open, close };
})();

/* =========================================================
   1.5 主页画廊双指缩放：只改变卡片网格密度，不缩放导航和搜索栏
   ========================================================= */
(() => {
  const gallery = document.querySelector('main .grid');
  const main = document.querySelector('main');
  if (!gallery || !main) return;
  const MIN = 230, MAX = 560, DEFAULT = 300;
  let cardMin = DEFAULT;
  let pinchStart = null;
  const applyZoom = (next, focalX = window.innerWidth / 2, focalY = window.innerHeight / 2) => {
    const before = gallery.getBoundingClientRect();
    const ratio = Math.max(.1, (focalY - before.top) / Math.max(1, before.height));
    const oldScroll = window.scrollY;
    cardMin = Math.max(MIN, Math.min(MAX, next));
    main.style.setProperty('--gallery-card-min', cardMin + 'px');
    requestAnimationFrame(() => {
      const after = gallery.getBoundingClientRect();
      const delta = (after.height - before.height) * ratio;
      window.scrollTo({top: Math.max(0, oldScroll + delta), behavior:'instant'});
    });
  };
  try {
    const stored = Number(localStorage.getItem('ui-archive-gallery-zoom'));
    if (Number.isFinite(stored) && stored >= MIN && stored <= MAX) cardMin = stored;
  } catch (_) {}
  main.style.setProperty('--gallery-card-min', cardMin + 'px');
  const distance = (a,b) => Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  document.addEventListener('touchstart', event => {
    if (!event.touches || event.touches.length !== 2) return;
    if (!event.target.closest('main')) return;
    pinchStart = {distance:distance(event.touches[0],event.touches[1]), zoom:cardMin,
      x:(event.touches[0].clientX+event.touches[1].clientX)/2,
      y:(event.touches[0].clientY+event.touches[1].clientY)/2};
  }, {passive:true,capture:true});
  document.addEventListener('touchmove', event => {
    if (!pinchStart || !event.touches || event.touches.length !== 2) return;
    event.preventDefault();
    const currentDistance = distance(event.touches[0],event.touches[1]);
    const midpointX=(event.touches[0].clientX+event.touches[1].clientX)/2;
    const midpointY=(event.touches[0].clientY+event.touches[1].clientY)/2;
    applyZoom(pinchStart.zoom * currentDistance / Math.max(1,pinchStart.distance),midpointX,midpointY);
  }, {passive:false,capture:true});
  const clearPinch = () => {
    if (!pinchStart) return;
    pinchStart = null;
    try { localStorage.setItem('ui-archive-gallery-zoom',String(cardMin)); } catch (_) {}
    window.siteSync?.patchPrefs({ zoom: cardMin });
  };
  document.addEventListener('touchend', clearPinch, {passive:true,capture:true});
  document.addEventListener('touchcancel', clearPinch, {passive:true,capture:true});
  main.addEventListener('wheel', event => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    applyZoom(cardMin * Math.exp(-event.deltaY * .003),event.clientX,event.clientY);
    try { localStorage.setItem('ui-archive-gallery-zoom',String(cardMin)); } catch (_) {}
    window.siteSync?.patchPrefs({ zoom: cardMin });
  }, {passive:false});
})();


/* =========================================================
   1.6 主页画廊布局切换：平板固定三列起步，手动切换增加一列
   ========================================================= */
(() => {
  const main = document.querySelector('main');
  const gallery = main?.querySelector('.grid');
  const button = document.getElementById('layout-toggle');
  if (!main || !gallery || !button) return;

  const KEY = 'ui-archive-gallery-layout';
  const GAP_FALLBACK = 24;
  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let mode = 'auto';
  let resizeFrame = 0;
  let lastMeasuredWidth = -1;
  let lastViewportWidth = -1;
  let lastViewportHeight = -1;

  const getGridContentWidth = () => {
    const style = getComputedStyle(gallery);
    const rect = gallery.getBoundingClientRect();
    return Math.max(1, rect.width
      - (parseFloat(style.paddingLeft) || 0)
      - (parseFloat(style.paddingRight) || 0));
  };

  // 平板不再依赖 1024px 断点：Android/iPad 等触控设备在横屏时
  // 视口宽度往往超过 1024px，仍应保留平板布局规则。
  const isLargeTouchDevice = () => {
    const touch = (navigator.maxTouchPoints || 0) > 0
      || !!window.matchMedia?.('(pointer: coarse)').matches;
    const shortSide = Math.min(window.innerWidth || 0, window.innerHeight || 0);
    return touch && shortSide >= 600;
  };

  const getDefaultColumnCount = () => {
    const style = getComputedStyle(gallery);
    const usableWidth = getGridContentWidth();
    const gap = parseFloat(style.columnGap) || GAP_FALLBACK;
    const viewport = document.documentElement.clientWidth || window.innerWidth;
    const currentCardMin = parseFloat(getComputedStyle(main).getPropertyValue('--gallery-card-min')) || 300;
    const zoomScale = Math.max(0.5, Math.min(1.87, currentCardMin / 300));
    const minCardWidth = (viewport <= 680 ? 200 : viewport <= 1099 ? 190 : 280) * zoomScale;
    const measured = Math.max(1, Math.floor((usableWidth + gap) / (minCardWidth + gap)));

    // 大屏触控平板（包括 iQOO Pad 2 横屏）统一默认三列，切换后四列。
    if (isLargeTouchDevice()) return 3;
    if (viewport <= 680) return Math.max(2, measured);
    if (viewport <= 1099) return Math.max(3, measured);
    return measured;
  };

  const syncButton = () => {
    button.dataset.layoutMode = mode;
  };

  const tapFeedback = () => {
    button.classList.remove('is-tapping');
    void button.offsetWidth;
    button.classList.add('is-tapping');
  };
  button.addEventListener('animationend', event => {
    if (event.animationName === 'layout-button-tap') button.classList.remove('is-tapping');
  });

  const applyColumns = () => {
    const baseColumns = getDefaultColumnCount();
    const columns = mode === 'more' ? baseColumns + 1 : baseColumns;
    gallery.style.setProperty('--gallery-columns', String(columns));
    button.dataset.columns = String(columns);
    button.dataset.defaultColumns = String(baseColumns);
    lastMeasuredWidth = gallery.getBoundingClientRect().width;
    lastViewportWidth = window.innerWidth || 0;
    lastViewportHeight = window.innerHeight || 0;
  };

  const setLayout = (next, options = {}) => {
    const normalized = next === 'more' || next === 'two' ? 'more' : 'auto';
    if (normalized === mode) { applyColumns(); syncButton(); return; }

    const cards = [...gallery.querySelectorAll(':scope > .preview-card:not(.hidden)')];
    const firstRects = new Map(cards.map(card => [card, card.getBoundingClientRect()]));
    mode = normalized;
    applyColumns();
    syncButton();
    document.dispatchEvent(new CustomEvent('site:layoutchange', { detail: { layout: mode } }));

    requestAnimationFrame(() => {
      if (reducedMotion()) return;
      for (const card of cards) {
        const first = firstRects.get(card);
        if (!first || !card.isConnected) continue;
        const last = card.getBoundingClientRect();
        if (!first.width || !first.height || !last.width || !last.height) continue;
        const dx = first.left - last.left;
        const dy = first.top - last.top;
        const sx = first.width / last.width;
        const sy = first.height / last.height;
        if (!dx && !dy && sx === 1 && sy === 1) continue;

        const duration = 520;
        const easing = 'cubic-bezier(.2,.75,.25,1)';
        const keyframes = [
          { transformOrigin: 'top left', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
          { transformOrigin: 'top left', transform: 'none' }
        ];

        // FLIP 仍然让整张卡片平滑过渡尺寸，但不能让信息区和标题也被
        // 一起压扁/拉长。下巴的宽度继续跟随新卡片宽度；高度抵消纵向缩放，
        // 标题不做反向放大：跟随卡片自然过渡，避免列数增加时文字短暂显大。
        card.animate(keyframes, { duration, easing });

        const info = card.querySelector('.card-info');
        if (info && sy !== 1) {
          info.animate([
            { transformOrigin: 'top left', transform: `scaleY(${1 / sy})` },
            { transformOrigin: 'top left', transform: 'none' }
          ], { duration, easing });
        }

      }
    });

    if (options.persist !== false) {
      try { localStorage.setItem(KEY, mode); } catch (_) {}
    }
    if (options.sync !== false) {
      try { window.siteSync?.patchPrefs({ layout: mode }); } catch (_) {}
    }
  };

  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'two' || saved === 'more') mode = 'more';
  } catch (_) {}
  applyColumns();
  syncButton();
  document.addEventListener('site:languagechange', syncButton);

  // 不只比较网格宽度：固定 max-width 容器在断点变化时宽度可能不变，
  // 但视口方向/尺寸已经改变，必须重新评估设备类型与列数。
  const scheduleResize = () => {
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      const width = gallery.getBoundingClientRect().width;
      const viewportWidth = window.innerWidth || 0;
      const viewportHeight = window.innerHeight || 0;
      if (Math.abs(width - lastMeasuredWidth) < 1
          && viewportWidth === lastViewportWidth
          && viewportHeight === lastViewportHeight) return;
      applyColumns();
    });
  };
  if ('ResizeObserver' in window) {
    const galleryObserver = new ResizeObserver(scheduleResize);
    galleryObserver.observe(gallery);
    galleryObserver.observe(main);
  }
  window.addEventListener('resize', scheduleResize, { passive: true });
  window.visualViewport?.addEventListener('resize', scheduleResize, { passive: true });
  window.addEventListener('orientationchange', scheduleResize, { passive: true });

  window.siteGalleryLayout = {
    get: () => mode,
    set: (next, options = {}) => setLayout(next, options),
    refresh: scheduleResize,
    tap: tapFeedback
  };
})();
/* =========================================================
   2. 万能作品展示框架 (Work Controller)
   ---------------------------------------------------------
   做法（FLIP）：
   ① 先拍下卡片现在的位置/大小（First）
   ② 直接把卡片切到最终状态，量出最终的位置/大小（Last）
   ③ 用 Web Animations 从 First 走到 Last
   动画结束时，最终状态本来就已经是真实样式，所以落地时没有任何"收尾替换"，不会抖，不会回弹。

   作品内容不跟着卡片重新布局：它是固定像素尺寸的"舞台"，只用 scale 贴合作品框。
   ========================================================= */
(() => {
  if (!works.length) return;

  const root = document.documentElement;
  const body = document.body;
  const closeBtn = document.getElementById('close-card');
  const expandBtn = document.getElementById('expand-artwork');
  const bookmarkBtn = document.getElementById('bookmark-card');

  /* ---------- 节奏：和 CSS 共用 :root 里的 --dur / --ease ---------- */
  const readCss = name => getComputedStyle(root).getPropertyValue(name).trim();
  const cssMs = raw => {
    const n = parseFloat(raw);
    if (!Number.isFinite(n)) return null;
    return /ms$/.test(raw) ? n : /s$/.test(raw) ? n * 1000 : n;
  };
  const getDuration = () => cssMs(readCss('--dur')) ?? 460;
  // 打开作品单独走一条更慢的入场节奏，和详情面板 / 遮罩 / 按钮同一条时钟。
  const getEnterDuration = () => cssMs(readCss('--dur-enter')) ?? getDuration();
  const getEasing = () => readCss('--ease') || 'cubic-bezier(.22,.8,.2,1)';

  /* ---------- 把 --ease 的 cubic-bezier 变成可以逐帧算的函数 ---------- */
  // 关闭作品时，页面回位和卡片回位必须走同一条曲线、同一个时长。
  // 只要有一条自己另算，卡片就会先落到旧位置，页面再瞬移一下 —— 看着像"跳"。
  const bezierEase = (x1, y1, x2, y2) => {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const sx = t => ((ax * t + bx) * t + cx) * t;
    const sy = t => ((ay * t + by) * t + cy) * t;
    const dx = t => (3 * ax * t + 2 * bx) * t + cx;
    return x => {
      let t = x;
      for (let i = 0; i < 8; i++) {
        const d = dx(t);
        if (!d) break;
        const err = sx(t) - x;
        if (Math.abs(err) < 1e-6) break;
        t -= err / d;
      }
      t = Math.max(0, Math.min(1, t));
      return sy(t);
    };
  };
  const easeOf = () => {
    const m = /cubic-bezier\(([^)]+)\)/.exec(getEasing());
    if (!m) return t => t;
    const n = m[1].split(',').map(v => parseFloat(v));
    if (n.length < 4 || n.some(v => !Number.isFinite(v))) return t => t;
    return bezierEase(n[0], n[1], n[2], n[3]);
  };
  const clampNum = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- 尺寸常量（和 style.css 对应） ---------- */
  const DEFAULT_RATIO = 1.6439;
  const CLOSED_CHROME = 26; // 缩略卡：边框 3×2 + 内边距 8×2 + 作品框边框 2×2
  const OPEN_CHROME = 34;   // 展开卡：边框 3×2 + 内边距 12×2 + 作品框边框 2×2

  let mode = 'closed';      // closed | opening | open | expanding | closing
  let current = null;       // 当前作品
  let expanded = false;     // 是否处于"放大作品展示区域"
  let anim = null;          // 正在跑的动画
  let scrollAnim = null;    // 正在跑的"页面回位"滚动

  /* ---------- 作品视图：左侧随页面滚动（取消吸顶），右侧面板独立滚动 ---------- */
  let settled = false;
  let compareOn = false;
  let selectedView = null; // 'main' | 'sub' | null
  let scrollY0 = 0;

  const scopeOf = workId => (workId === 'pixel-orbit' ? 'orbit' : 'pds');
  const workSpacer = document.getElementById('work-spacer');
  const workExtras = document.getElementById('work-extras');
  const compareToggle = document.getElementById('compare-toggle');
  const compareView = document.getElementById('compare-view');

  const mainVersion = () => {
    try {
      if (current && scopeOf(current.id) === 'orbit') return localStorage.getItem('pixel-orbit-home-scene-v2') || 'planet';
      return window.sitePdsScene?.get?.() || 'seaside';
    } catch (_) { return 'seaside'; }
  };

  const positionWorkExtras = () => {
    if (!workExtras || !current || !current.mount) return;
    const mr = current.mount.getBoundingClientRect();
    const cr = current.card.getBoundingClientRect();
    workExtras.style.left = Math.round(mr.left) + 'px';
    workExtras.style.width = Math.round(mr.width) + 'px';
    // v2.8.4：用整张卡片的底部定位，而不是作品框（mount）的底部。
    // mount 下面还有卡片的标题栏，之前 mount.bottom + 14 会让开关
    // 正好压在标题栏上，被卡片（z-index 21）整个盖住，点不到也看不见。
    workExtras.style.top = Math.round(cr.bottom + window.scrollY + 14) + 'px';
    // v2.8.5：手机上作品和详情面板（底部抽屉）上下分屏，
    // 对比副视图改为放在主视图右侧、同一水平线上，两边各占一半宽度。
    if (isMobile() && compareOn) {
      workExtras.style.left = Math.round(cr.left + cr.width + 12) + 'px';
      workExtras.style.width = Math.round(mr.width) + 'px';
      workExtras.style.top = Math.round(mr.top + window.scrollY) + 'px';
    }
  };

  const updateWorkSpacer = () => {
    if (!workSpacer) return;
    if (!settled || !current) { workSpacer.style.height = ''; return; }
    const gridEl = document.querySelector('main .grid');
    const gridBottom = gridEl ? gridEl.getBoundingClientRect().bottom + window.scrollY : 0;
    let contentBottom = current.card.getBoundingClientRect().bottom + window.scrollY;
    if (workExtras && !workExtras.hidden) {
      contentBottom = Math.max(contentBottom, workExtras.getBoundingClientRect().bottom + window.scrollY);
    }
    if (isStacked() && current.panel && current.panel.classList.contains('is-active')) {
      contentBottom = Math.max(contentBottom, current.panel.getBoundingClientRect().bottom + window.scrollY);
    }
    workSpacer.style.height = Math.max(0, Math.round(contentBottom + 40 - gridBottom)) + 'px';
  };

  const clearSelection = () => {
    selectedView = null;
    current?.card.classList.remove('is-compare-selected');
    compareView?.classList.remove('is-selected');
  };
  const selectView = view => {
    if (!compareOn) return;
    selectedView = view;
    current?.card.classList.toggle('is-compare-selected', view === 'main');
    compareView?.classList.toggle('is-selected', view === 'sub');
  };

  const syncCompareUI = () => {
    if (compareToggle) compareToggle.setAttribute('aria-pressed', String(compareOn));
    if (compareView) compareView.hidden = !(compareOn && !!current);
    document.body.classList.toggle('compare-mode', compareOn && !!current);
    if (!compareOn) clearSelection();
  };

  const setCompareOn = on => {
    if (!current || !['pixel-daylight-switch', 'pixel-orbit'].includes(current.id)) return;
    compareOn = on;
    if (on) {
      window.siteCompare?.show?.(scopeOf(current.id), mainVersion());
      // 默认选中主视图，场景选择马上就有明确的作用对象
      selectView('main');
    } else {
      window.siteCompare?.hide?.();
      clearSelection();
    }
    syncCompareUI();
    if (settled) {
      if (isStacked()) applyMobileWorkBox(on ? mobileCompareBox() : openBox());
      positionWorkExtras();
      updateWorkSpacer();
    }
  };

  /* ---------- 双轨卡片空间：纵向滚动归谁 ----------
     卡片态把纵向滚动让给页面（否则画廊滚不动）；点开之后由作品自己吃掉，
     这样在「已点开」这一级就能上下滑动作品内部，不必再点放大。 */
  const setDualTrackScroll = owner => {
    const frame = document.querySelector('#dual-track-card-space-card iframe');
    if (!frame?.contentWindow) return;
    try {
      frame.contentWindow.postMessage({ type: '3sy:scroll', mode: owner }, 'https://gsvegetable.github.io');
    } catch (_) {}
  };

  /* 打开动画结束后：卡片转成文档坐标绝对定位，随页面上下自然滚动（取消吸顶） */
  const settle = () => {
    if (!current) return;
    const card = current.card;
    const r = card.getBoundingClientRect();
    card.style.position = 'absolute';
    card.style.top = Math.round(r.top + window.scrollY) + 'px';
    card.style.left = Math.round(r.left) + 'px';
    card.style.width = Math.round(r.width) + 'px';
    card.classList.add('is-settled');
    settled = true;
    unlockScroll();
    if (workExtras) workExtras.hidden = !['pixel-daylight-switch', 'pixel-orbit'].includes(current.id);
    // 手机上如果对比是开着的（极少见：动画途中点的开关），落地时直接按并排版式收好
    if (isStacked() && compareOn) applyMobileWorkBox(mobileCompareBox());
    syncCompareUI();
    positionWorkExtras();
    positionDetailPanel();
    updateWorkSpacer();
    setDualTrackScroll('internal');
  };

  /* 关闭 / 放大前：转回视口固定坐标 */
  const unsettle = () => {
    if (!settled || !current) return;
    const card = current.card;
    const r = card.getBoundingClientRect();
    card.classList.remove('is-settled');
    card.style.position = 'fixed';
    card.style.top = Math.round(r.top) + 'px';
    card.style.left = Math.round(r.left) + 'px';
    card.style.width = Math.round(r.width) + 'px';
    settled = false;
    lockScroll();
    if (workExtras) workExtras.hidden = true;
    // 这里不能清占位高度：文档一收窄，浏览器会立刻把滚动位置夹回去，
    // 页面"啪"地弹一下，卡片也就跟着落错位置。
    // 高度留到 finishClose() 再撤，动画全程文档高度不变，滚动位置不会被动。
  };

  /* ---------- 几何：展开后卡片 / 放大作品后卡片应该在哪 ---------- */
  const isMobile = () => window.matchMedia('(max-width: 680px)').matches;
  // The detail panel stacks under the artwork only on a narrow screen that is tall
  // enough to scroll down to it. A phone held sideways is short: there is no room
  // below the artwork, so the panel stays beside it.
  const isStacked = () => window.matchMedia('(max-width: 680px) and (min-height: 520px)').matches;

  // Keep the detail rail and artwork geometry on the same responsive scale.
  const detailPanelWidth = () => window.innerWidth <= 1099
    ? Math.min(396, Math.max(320, window.innerWidth * 0.38))
    : Math.min(500, Math.max(420, window.innerWidth * 0.40));

  const openBox = () => {
    if (isStacked()) return { left: 14, top: 18, width: Math.max(220, window.innerWidth - 28) };
    const detailWidth = detailPanelWidth();
    // Center the artwork + detail as one composition; the two surfaces meet edge-to-edge.
    const width = Math.min(860, window.innerWidth - 36 - detailWidth);
    const left = Math.round((window.innerWidth - width - detailWidth) / 2);
    return { left, top: 18, width: Math.max(320, width) };
  };

  const positionDetailPanel = () => {
    if (!current?.panel) return;
    const panel = current.panel;
    if (isStacked()) {
      const rect = current.card.getBoundingClientRect();
      let panelTop = rect.bottom + window.scrollY;
      if (workExtras && !workExtras.hidden && compareView && !compareView.hidden) {
        panelTop = Math.max(panelTop, workExtras.getBoundingClientRect().bottom + window.scrollY);
      }
      panel.style.position = 'absolute';
      panel.style.left = '14px';
      panel.style.right = '14px';
      panel.style.top = Math.round(panelTop) + 'px';
      panel.style.bottom = 'auto';
      panel.style.width = 'auto';
    } else {
      const box = openBox();
      panel.style.position = 'fixed';
      // Anchor the detail panel to the artwork's RIGHT edge, not to the same edge.
      // This prevents the panel from covering the artwork and removes the dead space
      // that the previous right-aligned positioning left beside the composition.
      panel.style.left = Math.round(box.left + box.width) + 'px';
      panel.style.right = 'auto';
      panel.style.top = '18px';
      panel.style.bottom = '18px';
      panel.style.width = Math.round(detailPanelWidth()) + 'px';
    }
  };

  /* v2.8.5 — 手机上打开「版本对比」时，主视图缩到左半屏，副视图并排右半屏。
     详情面板是底部抽屉，场景选择仍在抽屉里，两个视图都完整可见。 */
  const mobileCompareBox = () => {
    const width = Math.max(150, Math.floor((window.innerWidth - 28 - 12) / 2));
    // 往下让开顶部那排浮动按钮（收藏 / 放大 / 关闭），
    // 否则副视图顶边的外框热区会被按钮压住点不到。
    return { left: 14, top: 62, width };
  };

  const applyMobileWorkBox = box => {
    if (!current) return;
    const card = current.card;
    card.style.left = box.left + 'px';
    if (box.top != null) card.style.top = box.top + 'px';
    card.style.width = box.width + 'px';
    card.style.removeProperty('height');
  };

  const ratioOf = work => parseFloat(getComputedStyle(work.mount).getPropertyValue('--mount-ratio')) || DEFAULT_RATIO;

  const expandedBox = work => {
    const ratio = ratioOf(work);
    const availW = window.innerWidth - 36;
    const availH = window.innerHeight - 36;
    // 托盘四边对称：左右/上下均为边框3 + 内边距15 + 作品框边框2
    const chrome = 40;
    const contentW = Math.max(160, Math.floor(Math.min(availW - chrome, (availH - chrome) * ratio)));
    const width = contentW + chrome;
    const height = Math.round(contentW / ratio + chrome);
    return {
      left: Math.round((window.innerWidth - width) / 2),
      top: Math.round((window.innerHeight - height) / 2),
      width, height
    };
  };

  const applyBox = (card, box) => {
    card.style.left = box.left + 'px';
    card.style.top = box.top + 'px';
    card.style.width = box.width + 'px';
    if (box.height == null) card.style.removeProperty('height');
    else card.style.height = box.height + 'px';
  };

  /* ---------- 拍快照（First / Last） ---------- */
  const snapshot = el => {
    const rect = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const title = el.querySelector('.card-title');
    return {
      left: rect.left, top: rect.top, width: rect.width, height: rect.height,
      padding: cs.paddingTop + ' ' + cs.paddingRight + ' ' + cs.paddingBottom + ' ' + cs.paddingLeft,
      titleSize: title ? getComputedStyle(title).fontSize : null
    };
  };

  /* ---------- 作品内容"舞台"：固定像素尺寸 + scale ---------- */
  const setScale = (work, contentWidth) => {
    if (!work.stageW || !(contentWidth > 0)) return;
    const k = contentWidth / work.stageW;
    work.mount.style.setProperty('--k', Math.abs(k - 1) < 0.002 ? '1' : String(k));
  };

  // 舞台宽度 = 展开态作品内容的宽度（这样详情页里内容是原生 1:1 渲染），
  // 如果缩略卡反而更宽（比如手机单列），就取更大的，保证缩略图永远只缩小、不放大变糊。
  const refreshStages = () => {
    // 只有两列时（手机），大卡独占前两行，行高没有普通卡片来撑 —— 按普通卡片的实测高度
    // 把「两行 + 行距」直接写给它，下面从第三行起的卡片间距才和它完全对得上。
    // 三列以上时它和普通卡片共享前两行，行高由别的卡片决定，不写死高度。
    const featured = works.find(work => work.card.classList.contains('is-featured'));
    if (featured && mode === 'closed' && !featured.card.classList.contains('hidden')) {
      const grid = featured.card.parentElement;
      const gridStyle = getComputedStyle(grid);
      const columns = parseInt(gridStyle.getPropertyValue('--gallery-columns'), 10) || 0;
      const ref = works.find(work => work !== featured && !work.card.classList.contains('hidden'));
      if (columns === 2 && ref) {
        const rowHeight = ref.card.getBoundingClientRect().height;
        if (rowHeight > 0) featured.card.style.height = (2 * rowHeight + (parseFloat(gridStyle.rowGap) || 0)) + 'px';
      } else {
        featured.card.style.height = '';
      }
    }
    // 占 2×2 格的固定大卡（data-pinned / .is-featured）：作品框的高度是两行行高加起来，
    // 不是固定的 1.6439。先把实测的宽高比写回 --mount-ratio，舞台（iframe）才正好铺满这个框。
    works.forEach(work => {
      if (!work.mount || !work.card.classList.contains('is-featured')) return;
      const rect = work.mount.getBoundingClientRect();
      const width = rect.width - 4, height = rect.height - 4;   // 作品框左右各 2px 边框
      if (width > 0 && height > 0) work.mount.style.setProperty('--mount-ratio', (width / height).toFixed(4));
    });
    const openInner = openBox().width - OPEN_CHROME;
    // Read every measurement first, then write every style. Interleaving reads and
    // writes (the old shape) forces one synchronous layout per work — 11 of them at
    // the end of every close, on a page full of iframes.
    const closedInner = works.map(work => {
      const base = work.ghost || work.card;
      return base.getBoundingClientRect().width - CLOSED_CHROME;
    });
    const mountInner = works.map(work => work.mount ? work.mount.getBoundingClientRect().width - 4 : 0);
    const ratios = works.map(work => ratioOf(work));
    works.forEach((work, index) => {
      if (!work.mount) return;
      work.stageW = Math.max(openInner, closedInner[index]);
      work.mount.style.setProperty('--stage-w', work.stageW + 'px');
      work.mount.style.setProperty('--stage-h', (work.stageW / ratios[index]) + 'px');
      setScale(work, mountInner[index]);
    });
  };

  const byMount = new Map(works.filter(w => w.mount).map(w => [w.mount, w]));
  const resizeObserver = 'ResizeObserver' in window
    ? new ResizeObserver(entries => {
        // 卡片在动画里每一帧改变大小，这里同一帧内就把内容的 scale 跟上，不会错一帧
        entries.forEach(entry => {
          const work = byMount.get(entry.target);
          if (work && !work.card.classList.contains('is-animating')) setScale(work, entry.contentRect.width);
        });
      })
    : null;

  refreshStages();
  if (resizeObserver) works.forEach(work => work.mount && resizeObserver.observe(work.mount));

  /* ---------- 占位：展开期间原位置留一张看不见的"影子卡片" ---------- */
  // 它是真卡片的克隆（去掉 iframe / 脚本），布局和真卡片一模一样，
  // 所以周围作品绝不会移位；关闭时它的实时位置就是动画的终点。
  const makeGhost = card => {
    const ghost = card.cloneNode(true);
    ['id', 'tabindex', 'aria-label', 'data-id', 'data-detail'].forEach(a => ghost.removeAttribute(a));
    ghost.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    const mount = ghost.querySelector('.preview-mount');
    if (mount) mount.replaceChildren();
    ghost.classList.add('preview-card-placeholder');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    return ghost;
  };

  /* ---------- 滚动锁定（补上滚动条宽度，页面宽度不变） ---------- */
  const lockScroll = () => {
    root.style.setProperty('--sbw', Math.max(0, window.innerWidth - root.clientWidth) + 'px');
    body.classList.add('scroll-locked');
  };
  const unlockScroll = () => {
    body.classList.remove('scroll-locked');
    root.style.removeProperty('--sbw');
  };

  /* ---------- 详情面板：谁是当前作品，谁的面板就 is-active ---------- */
  const setActivePanel = work => {
    works.forEach(w => {
      if (!w.panel) return;
      const on = w === work;
      w.panel.classList.toggle('is-active', on);
      w.panel.setAttribute('aria-hidden', String(!on));
      if (!on) {
        ['position', 'left', 'right', 'top', 'bottom', 'width'].forEach(prop => w.panel.style.removeProperty(prop));
      }
    });
    // 版本对比只属于具备可切换视觉版本的两个像素作品。
    // 其他作品不显示空的对比入口，也不误调用 Pixel Daylight / Pixel Orbit 的对比路由。
    const control = document.getElementById('compare-control');
    const host = document.getElementById('work-extras');
    const canCompare = !!work && (work.id === 'pixel-daylight-switch' || work.id === 'pixel-orbit');
    if (control && host) {
      if (canCompare && work.panel) {
        const embed = work.panel.querySelector('.embed-snippet');
        if (embed) work.panel.insertBefore(control, embed);
        else work.panel.appendChild(control);
        control.hidden = false;
      } else {
        host.insertBefore(control, host.firstChild);
        control.hidden = true;
      }
    }
    if (host) host.hidden = !canCompare;
  };

  /* ---------- 可切换展示构图的作品：打开时完整显示，关闭时回到首页裁切 ---------- */
  const setComposition = (work, composition) => {
    if (!work || (composition !== 'art' && composition !== 'full')) return;
    work.card.dataset.composition = composition;
    const frames = work.mount?.querySelectorAll('iframe[data-composition-frame]');
    frames?.forEach(frame => {
      // The outer showcase iframe may still be loading when the card changes state.
      // A postMessage sent before its listener exists is silently lost, leaving the
      // artwork in its cropped home-preview composition. Replay the latest state
      // once the iframe document is ready; the showcase page then relays it to the
      // nested artwork iframe as soon as that document loads.
      if (!frame.dataset.compositionSyncBound) {
        frame.dataset.compositionSyncBound = 'true';
        frame.addEventListener('load', () => {
          const latest = work.card.dataset.composition;
          frame.contentWindow?.postMessage(
            { type: 'pixel-orbit-composition', composition: latest },
            TRUSTED_PREVIEW_ORIGIN
          );
        });
      }
      // Skip a frame that has not committed its document yet; the load listener
      // above replays the state. Posting to its about:blank page only logs a warning.
      if (frame.contentDocument?.location?.href !== 'about:blank') {
        frame.contentWindow?.postMessage({ type: 'pixel-orbit-composition', composition }, TRUSTED_PREVIEW_ORIGIN);
      }
    });
  };

  /* ---------- 动画 ---------- */
  // 快照里的 padding 是 "上 右 下 左" 四个值。
  const parsePadding = padding => {
    const parts = String(padding || '').split(/\s+/).map(parseFloat);
    const top = Number.isFinite(parts[0]) ? parts[0] : 0;
    const right = Number.isFinite(parts[1]) ? parts[1] : top;
    const bottom = Number.isFinite(parts[2]) ? parts[2] : top;
    const left = Number.isFinite(parts[3]) ? parts[3] : right;
    return [top, right, bottom, left];
  };
  // 作品框里的内容宽度只随卡片的 width / padding 线性变化（边框固定 2+2、作品框边框 2+2）。
  // 动画进度可以直接从 Web Animations 读出来，所以每帧算宽度就行 —— 不用再
  // getBoundingClientRect() 强制同步布局（那一读一写每帧都在逼浏览器重新布局整页）。
  const mountContentWidth = box => {
    const [, right, , left] = parsePadding(box.padding);
    return box.width - 8 - left - right;
  };

  /* ---------- 打开作品的弧线 ----------
     不是从缩略图直线飞到终点：把卡片中心的轨迹换成一条二次贝塞尔，
     控制点放在「起点中点的正上方」，偏移量 = 两中心距离 × ARC_BEND（有上下限），
     所以不论卡片在网格的哪个方向，飞过去的时候都会轻轻拐一个弯、先抬起再落位。
     宽度 / 高度 / padding 仍然线性插值 —— 弧线的参数 u 就等于动画进度 p，
     这样 syncAnimatedScale 用进度算出来的缩放和卡片当下的大小严格对得上。 */
  const ARC_BEND = 0.18;
  const ARC_MIN_BEND = 26;
  const ARC_MAX_BEND = 190;
  const ARC_STEPS = 28;

  const straightFrames = (first, last) => [
    { left: first.left + 'px', top: first.top + 'px', width: first.width + 'px', height: first.height + 'px', padding: first.padding },
    { left: last.left + 'px', top: last.top + 'px', width: last.width + 'px', height: last.height + 'px', padding: last.padding }
  ];

  const arcFrames = (first, last) => {
    const x0 = first.left + first.width / 2, y0 = first.top + first.height / 2;
    const x1 = last.left + last.width / 2, y1 = last.top + last.height / 2;
    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (dist < 8) return straightFrames(first, last);
    const bend = Math.min(ARC_MAX_BEND, Math.max(ARC_MIN_BEND, dist * ARC_BEND));
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2 - bend;
    const padFrom = parsePadding(first.padding);
    const padTo = parsePadding(last.padding);
    const frames = [];
    for (let i = 0; i <= ARC_STEPS; i++) {
      const u = i / ARC_STEPS;
      const inv = 1 - u;
      const px = inv * inv * x0 + 2 * inv * u * cx + u * u * x1;
      const py = inv * inv * y0 + 2 * inv * u * cy + u * u * y1;
      const width = first.width + (last.width - first.width) * u;
      const height = first.height + (last.height - first.height) * u;
      const padding = padFrom.map((value, index) => (value + (padTo[index] - value) * u) + 'px').join(' ');
      frames.push({
        left: (px - width / 2) + 'px',
        top: (py - height / 2) + 'px',
        width: width + 'px',
        height: height + 'px',
        padding
      });
    }
    return frames;
  };

  const animateCard = (work, first, last, done, options = {}) => {
    const card = work.card;
    // Match the detail panel's CSS --dur / --ease exactly, in both directions.
    // The card and side panel must arrive and leave together. Opening uses the
    // slower --dur-enter clock and an arced path; everything else stays on --dur.
    const duration = Number.isFinite(options.duration) ? options.duration : getDuration();
    const easing = getEasing();

    card.classList.add('is-animating');

    const frames = options.arc ? arcFrames(first, last) : straightFrames(first, last);
    const animations = [card.animate(frames, { duration, easing, fill: 'backwards' })];

    const title = card.querySelector('.card-title');
    if (title && first.titleSize && last.titleSize && first.titleSize !== last.titleSize) {
      animations.push(title.animate(
        [{ fontSize: first.titleSize }, { fontSize: last.titleSize }],
        { duration, easing, fill: 'backwards' }
      ));
    }

    const token = { animations, cancelled: false, scaleFrame: 0 };
    anim = token;

    // Keep the artwork's scale on the same eased timeline as the card box, but read
    // the progress from the animation instead of measuring the DOM every frame.
    const widthFrom = mountContentWidth(first);
    const widthTo = mountContentWidth(last);
    const geometry = animations[0];
    const syncAnimatedScale = () => {
      if (token.cancelled || !card.classList.contains('is-animating')) return;
      const progress = geometry.effect.getComputedTiming().progress;
      // 动画走完后 progress 会变成 null（fill: backwards 不填充结束之后）：这一帧
      // 什么都不做、保持上一帧，由 finished 回调一次性落到终点 —— 不能把它当成 0，
      // 否则作品画面会在最后一帧被缩回起点大小。
      if (Number.isFinite(progress)) setScale(work, widthFrom + (widthTo - widthFrom) * progress);
      token.scaleFrame = requestAnimationFrame(syncAnimatedScale);
    };
    token.scaleFrame = requestAnimationFrame(syncAnimatedScale);

    Promise.all(animations.map(a => a.finished)).then(() => {
      if (token.cancelled) return;
      anim = null;
      cancelAnimationFrame(token.scaleFrame);
      setScale(work, widthTo);
      card.classList.remove('is-animating');
      if (done) done();
    }).catch(() => {});
  };

  /* ---------- 页面回位：和卡片同曲线、同时长的一段滚动 ---------- */
  // 关闭作品时页面可能已经被用户滚下去过。回位必须和卡片同步走，
  // 否则卡片先落到"旧位置"，页面再瞬移一下 —— 这正是之前看到的错位。
  const stopScrollAnim = () => {
    if (!scrollAnim) return;
    cancelAnimationFrame(scrollAnim.raf);
    scrollAnim = null;
  };
  const animateScrollTo = (from, to, duration, ease) => {
    stopScrollAnim();
    if (!Number.isFinite(to) || duration <= 0 || Math.abs(to - from) < 1) {
      window.scrollTo(0, Number.isFinite(to) ? to : from);
      return;
    }
    const t0 = performance.now();
    const step = now => {
      const p = Math.min(1, (now - t0) / duration);
      window.scrollTo(0, from + (to - from) * ease(p));
      if (p < 1) scrollAnim.raf = requestAnimationFrame(step);
      else scrollAnim = null;
    };
    scrollAnim = { raf: requestAnimationFrame(step) };
  };

  const stopAnim = () => {
    stopScrollAnim();
    if (!anim) return;
    anim.cancelled = true;
    anim.animations.forEach(a => a.cancel());
    cancelAnimationFrame(anim.scaleFrame);
    anim = null;
    if (current) current.card.classList.remove('is-animating');
  };

  /* ---------- 展开 ---------- */
  const openWork = work => {
    if (mode !== 'closed') return;
    const card = work.card;
    scrollY0 = window.scrollY;

    // 只留下将要打开的这一件：其它作品全部静音（它们本来也会被暂停）。
    silenceWorkAudio(card);
    focusOnWork(work);

    current = work;
    mode = 'opening';
    expanded = false;
    AppState.activeWorkId = work.id;
    updateBookmarkBtn();
    setExpandControl(false);

    const first = snapshot(card);                 // ① First：现在的样子
    // 记住"当初被点中的那个槽位"在视口里的高度。关闭时页面回到这个高度，
    // 卡片就正好落回点击它时的那个位置，不会落到别处再瞬移。
    work.openViewTop = first.top;

    work.ghost = makeGhost(card);                 // 原位放占位，周围不动
    card.parentNode.insertBefore(work.ghost, card);
    lockScroll();
    setActivePanel(work);
    setComposition(work, 'full');
    // 详情面板不记滚动位置：每次打开都从最上面开始
    if (work.panel) work.panel.scrollTop = 0;

    body.classList.remove('artwork-only');
    body.classList.add('viewing');
    card.classList.add('is-open');
    applyBox(card, openBox());                    // ② 直接切到最终状态
    positionDetailPanel();
    const last = snapshot(card);                  //    量出 Last

    window.siteNav?.open('work', () => closeWork());
    animateCard(work, first, last, () => {
      mode = 'open';
      closeBtn.focus({ preventScroll: true });
      settle();
    }, { duration: getEnterDuration(), arc: true });
  };

  /* ---------- 关闭 ---------- */
  const finishClose = work => {
    const card = work.card;
    // v2.8.5：position 必须一起清掉。unsettle() 会把 position: fixed 写成行内样式，
    // 只清 left/top/width/height 的话，卡片关完还残留 fixed + width:100% →
    // 直接铺满整个视口，把页面撑爆（用户报的「点 X 关闭后作品放大铺满全屏」）。
    ['position', 'left', 'top', 'width', 'height'].forEach(p => card.style.removeProperty(p));
    card.classList.remove('is-closing', 'is-animating');
    if (work.ghost) { work.ghost.remove(); work.ghost = null; }
    body.classList.remove('view-closing');
    unlockScroll();
    setActivePanel(null);
    setDualTrackScroll('host');

    mode = 'closed';
    current = null;
    expanded = false;
    settled = false;
    releaseWorkFocus();
    compareOn = false;
    selectedView = null;
    if (workExtras) workExtras.hidden = true;
    if (workSpacer) workSpacer.style.height = '';
    // 撤掉占位高度后文档变矮，浏览器可能把滚动位置夹回去；
    // 把它钉回回位目标，页面和卡片就停在同一个地方。
    if (Number.isFinite(work.finalScroll) && Math.abs(window.scrollY - work.finalScroll) > 1) {
      window.scrollTo(0, work.finalScroll);
    }
    document.body.classList.remove('compare-mode');
    if (compareView) compareView.hidden = true;
    window.siteCompare?.hide?.();
    AppState.activeWorkId = works[0].id;
    if (AppState.currentTab === 'bookmarks') renderGallery();
    updateBookmarkBtn();
    refreshStages();
    card.focus({ preventScroll: true });
  };

  const doCloseWork = () => {
    if (mode === 'closed' || mode === 'closing' || !current) return;
    const work = current;
    const card = work.card;
    if (settled) unsettle();

    // 关闭的第一步就静音：不管是点红叉、按 Esc 还是浏览器返回，
    // 这一刻起这件作品不能再有任何声音；其它卡片也一并清干净。
    silenceWorkAudio(null);

    const scrollFrom = window.scrollY;
    const first = snapshot(card);                 // 中途点关闭，也从当前画面接着走
    stopAnim();

    const ghost = snapshot(work.ghost);           // 终点 = 占位卡片的实时位置
    // 占位卡片留在网格原位，它的文档坐标不会变；
    // 只要页面滚回"打开时的高度"，它就回到当初被点中的那个槽位。
    const ghostDocTop = work.ghost.getBoundingClientRect().top + window.scrollY;
    const homeTop = Number.isFinite(work.openViewTop) ? work.openViewTop : ghost.top;
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const scrollTo = clampNum(ghostDocTop - homeTop, 0, maxScroll);
    work.finalScroll = scrollTo;
    const last = { left: ghost.left, top: homeTop, width: ghost.width, height: ghost.height, padding: ghost.padding, titleSize: ghost.titleSize };

    mode = 'closing';
    expanded = false;
    setExpandControl(false);
    setComposition(work, 'art');

    // 导航、搜索框不在这里动：它们本来就站在遮罩下面，遮罩淡出时自然显露
    body.classList.remove('viewing', 'artwork-only');
    body.classList.add('view-closing');
    card.classList.remove('is-open', 'is-artwork-expanded');
    card.classList.add('is-closing');
    applyBox(card, last);

    animateCard(work, first, last, () => finishClose(work));
    // 页面和卡片一起回位：同一条曲线、同一个时长。
    // 以前这里是 scrollTo(0) —— 页面先瞬移到顶部，卡片再从瞬移后的画面飞回去，
    // 于是先落到一个错位置，再跳到正确位置。
    animateScrollTo(scrollFrom, scrollTo, getDuration(), easeOf());
  };

  const closeWork = () => {
    if (switching) return;
    if (mode === 'closed' || mode === 'closing' || !current) return;
    window.siteFolderPicker?.close?.();
    window.siteNav?.close('work');
    if (compareOn) setCompareOn(false);
    doCloseWork();
  };

  /* ---------- 放大 / 还原作品展示区域 ---------- */
  // 打开 / 放大还在动画途中就点按钮，也要接得住：从当前画面接着走。
  // 以前 mode !== 'open' 直接 return，点击等于被吞掉，要等动画走完再点才有反应。
  const toggleExpand = () => {
    if (switching || !current || mode === 'closed' || mode === 'closing') return;
    const work = current;
    const card = work.card;
    if (settled) unsettle();

    const first = snapshot(card);
    stopAnim();
    mode = 'expanding';
    expanded = !expanded;

    if (expanded) {
      body.classList.add('artwork-only');
      card.classList.add('is-artwork-expanded');
      applyBox(card, expandedBox(work));
    } else {
      body.classList.remove('artwork-only');
      card.classList.remove('is-artwork-expanded');
      applyBox(card, openBox());
    }
    setExpandControl(expanded);
    setDualTrackScroll('internal');

    const last = snapshot(card);
    animateCard(work, first, last, () => {
      mode = 'open';
      if (!expanded) settle();
    });
  };

  const setExpandControl = isExpanded => {
    expandBtn.innerHTML = isExpanded
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v5H3M16 3v5h5M3 16h5v5M21 16h-5v5" /></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5" /></svg>';
    expandBtn.setAttribute('aria-label', isExpanded
      ? tr('action.restore', '返回作品介绍')
      : tr('action.expand', '放大作品展示区域'));
    expandBtn.setAttribute('aria-pressed', String(isExpanded));
  };

  const updateBookmarkBtn = () => {
    bookmarkBtn.setAttribute('aria-pressed', String(AppState.bookmarks.includes(AppState.activeWorkId)));
  };

  /* ---------- 上一件 / 下一件 ----------
     顺序就是画廊当下的顺序（每次刷新都重排过），首尾相接。
     切换不重走「从网格飞出来」的入场弧线：旧卡片与旧面板先淡出，
     新作品按打开态的版式直接摆好、再淡入，中间不留空档，也不会两张卡同时占位。 */
  let switching = false;
  const neighborOf = (work, step) => {
    const i = works.indexOf(work);
    if (i < 0 || !works.length) return null;
    return works[(i + step + works.length) % works.length];
  };

  const switchWork = (target, dir) => {
    if (!target || target === current || !current) return;
    if (mode !== 'open' || expanded || switching || !target.panel) return;
    const from = current;
    const fromCard = from.card;
    const to = target;
    const toCard = to.card;
    const ease = getEasing();
    const outMs = Math.min(getDuration(), 200);

    switching = true;
    mode = 'opening';
    // 下一件立刻开始加载，趁旧作品 200ms 淡出的空档把网络先占上
    window.sitePreviewBoot?.bootNow?.(toCard);

    const cardOut = fromCard.animate(
      [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.985)' }],
      { duration: outMs, easing: ease, fill: 'forwards' }
    );
    const panelOut = from.panel.animate(
      [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(16px)' }],
      { duration: outMs, easing: ease, fill: 'forwards' }
    );

    Promise.allSettled([cardOut.finished, panelOut.finished]).then(() => {
      if (current !== from) return;
      cardOut.cancel();
      panelOut.cancel();

      // ② 新作品优先启动，其它预览继续让路（队列保持暂停，直到关闭作品）
      focusOnWork(to);

      // ① 旧作品退场：撤掉占位、卡片放回网格原位、构图回到首页裁切
      if (from.ghost) { from.ghost.remove(); from.ghost = null; }
      ['position', 'left', 'top', 'width', 'height'].forEach(p => fromCard.style.removeProperty(p));
      fromCard.classList.remove('is-open', 'is-animating', 'is-closing', 'is-artwork-expanded');
      setComposition(from, 'art');
      if (compareOn) setCompareOn(false);

      // ② 新作品进场：记下它原来的槽位，关闭时页面要回到「槽位落在视口中间」的位置
      silenceWorkAudio(toCard);
      AppState.activeWorkId = to.id;
      updateBookmarkBtn();
      setExpandControl(false);

      if (to.ghost) { to.ghost.remove(); to.ghost = null; }
      const slot = snapshot(toCard);
      const center = Math.round((window.innerHeight - slot.height) / 2);
      const slotDocTop = slot.top + window.scrollY;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      to.openViewTop = slot.top + clampNum(slotDocTop - center, 0, maxScroll) - window.scrollY;
      to.ghost = makeGhost(toCard);
      toCard.parentNode.insertBefore(to.ghost, toCard);

      current = to;
      setActivePanel(to);
      setComposition(to, 'full');
      if (to.panel) to.panel.scrollTop = 0;
      toCard.classList.add('is-open');
      applyBox(toCard, openBox());
      positionDetailPanel();
      settle();
      mode = 'open';
      switching = false;

      toCard.animate(
        [{ opacity: 0, transform: 'scale(.985)' }, { opacity: 1, transform: 'scale(1)' }],
        { duration: getEnterDuration(), easing: ease }
      );
      // 焦点跟到新面板同方向的按钮上，连点就能一件一件往下翻
      to.panel.querySelector('.detail-nav-btn[data-nav="' + dir + '"]')?.focus({ preventScroll: true });
    });
  };

  /* ---------- 详情面板的六个像素按钮 ----------
     参考「像素按钮组」：16×16 像素图标 + 像素缺角边框（四条 4px 阴影）+ 3u 厚底投影。
     这里只把图标塞进现有的 a / button 里（按钮结构和 data-i18n 文案都不动），
     排版（整行金块 / 两列 / 整行虚线）全交给 detail-card.css 的 grid order。 */
  const PIXEL = {
    K: '#1a1712', W: '#fffdf4', Y: '#ffc21c', B: '#6c8cff', L: '#b9c8ff', R: '#e8605a', T: '#c98b52'
  };
  const ARROW_LEFT = [
    [7, 1, 2, 14, 'K'], [5, 3, 2, 10, 'K'], [3, 5, 2, 6, 'K'], [1, 7, 2, 2, 'K'],
    [9, 5, 6, 6, 'K'], [7, 3, 1, 10, 'B'], [5, 5, 2, 6, 'B'], [3, 7, 2, 2, 'B'],
    [8, 6, 6, 4, 'B'], [7, 3, 1, 2, 'L'], [5, 5, 2, 1, 'L'], [3, 7, 2, 1, 'L'], [8, 6, 6, 1, 'L']
  ];
  const PIXEL_ICONS = {
    prev: ARROW_LEFT,
    next: ARROW_LEFT.map(([x, y, w, h, c]) => [16 - x - w, y, w, h, c]),
    open: [
      [2, 4, 2, 10, 'K'], [2, 4, 8, 2, 'K'], [2, 12, 10, 2, 'K'], [10, 10, 2, 4, 'K'],
      [6, 11, 2, 2, 'B'], [8, 9, 2, 2, 'B'], [10, 7, 2, 2, 'B'], [12, 5, 2, 2, 'B'],
      [9, 2, 7, 2, 'K'], [14, 2, 2, 7, 'K'],
      [10, 3, 4, 1, 'W'], [13, 3, 1, 4, 'L']
    ],
    copy: [
      [2, 2, 12, 14, 'K'], [3, 3, 10, 12, 'T'], [4, 4, 8, 10, 'W'], [5, 0, 6, 4, 'K'], [6, 1, 4, 2, 'Y'],
      [5, 6, 6, 1, 'K'], [5, 8, 4, 1, 'K'], [5, 10, 6, 1, 'K'], [4, 13, 8, 1, 'L']
    ],
    done: [
      [1, 7, 3, 3, 'K'], [3, 9, 3, 3, 'K'], [5, 11, 3, 3, 'K'], [7, 9, 3, 3, 'K'],
      [9, 7, 3, 3, 'K'], [11, 5, 3, 3, 'K'], [13, 3, 3, 3, 'K']
    ],
    source: [
      [4, 4, 2, 1, 'K'], [3, 5, 2, 1, 'K'], [2, 6, 2, 1, 'K'], [1, 7, 2, 2, 'K'], [2, 9, 2, 1, 'K'],
      [3, 10, 2, 1, 'K'], [4, 11, 2, 1, 'K'],
      [10, 4, 2, 1, 'K'], [11, 5, 2, 1, 'K'], [12, 6, 2, 1, 'K'], [13, 7, 2, 2, 'K'], [12, 9, 2, 1, 'K'],
      [11, 10, 2, 1, 'K'], [10, 11, 2, 1, 'K'],
      [8, 2, 2, 3, 'R'], [7, 5, 2, 3, 'R'], [7, 8, 2, 3, 'R'], [6, 11, 2, 3, 'R']
    ],
    submit: [
      [0, 3, 16, 11, 'K'], [1, 4, 14, 9, 'W'], [1, 4, 2, 1, 'L'], [2, 5, 2, 1, 'K'], [4, 6, 2, 1, 'K'],
      [6, 7, 4, 1, 'K'], [10, 6, 2, 1, 'K'], [12, 5, 2, 1, 'K'], [1, 12, 14, 1, 'L'], [6, 7, 1, 3, 'K'],
      [9, 7, 1, 3, 'K'], [7, 7, 2, 4, 'R'], [6, 8, 4, 2, 'R']
    ]
  };
  const pixelIconSvg = name => '<svg class="detail-ico detail-ico--' + name + '" viewBox="0 0 16 16" aria-hidden="true" focusable="false">'
    + (PIXEL_ICONS[name] || []).map(([x, y, w, h, c]) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + PIXEL[c] + '"/>').join('')
    + '</svg>';

  const decorateDetailButtons = () => {
    works.forEach(work => {
      const actions = work.panel?.querySelector('.detail-actions');
      if (!actions) return;
      actions.querySelectorAll('.project-link').forEach(el => el.insertAdjacentHTML('afterbegin', pixelIconSvg('open')));
      actions.querySelectorAll('.prompt-link').forEach(el => el.insertAdjacentHTML('afterbegin', pixelIconSvg('copy') + pixelIconSvg('done')));
      actions.querySelectorAll('.creator-link').forEach(el => el.insertAdjacentHTML('afterbegin', pixelIconSvg('source')));
      actions.querySelectorAll('.submit-link').forEach(el => el.insertAdjacentHTML('afterbegin', pixelIconSvg('submit')));
    });
  };

  // 每张详情面板里放一对「上一件 / 下一件」，跟其它动作同处一个像素按钮组。
  const buildDetailNav = () => {
    const items = [
      ['prev', 'nav.prev', '上一个'],
      ['next', 'nav.next', '下一个']
    ];
    works.forEach(work => {
      const actions = work.panel?.querySelector('.detail-actions');
      if (!actions) return;
      items.forEach(([dir, key, label]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'detail-nav-btn';
        btn.dataset.nav = dir;
        btn.innerHTML = pixelIconSvg(dir) + '<span class="detail-ico-label" data-i18n="' + key + '">' + label + '</span>';
        btn.addEventListener('click', event => {
          event.stopPropagation();
          switchWork(neighborOf(work, dir === 'prev' ? -1 : 1), dir);
        });
        actions.appendChild(btn);
      });
    });
  };
  decorateDetailButtons();
  buildDetailNav();

  /* ---------- 排序：菜单里的五种排法 ----------
     默认是每次刷新随机（shuffle-works.js）。选排序时用 CSS order 重排网格、不动 DOM 节点 ——
     卡片里的 iframe 一旦被搬走就会重载。顺序同时写回 works 数组，
     所以「上一件 / 下一件」翻的也是排好序的这一列。 */
  const sortState = { option: 'random', key: null, dir: 'desc' };
  const SORT_OPTIONS = {
    'random': null,
    'updated-desc': ['updated', 'desc'],
    'updated-asc': ['updated', 'asc'],
    'size-desc': ['size', 'desc'],
    'size-asc': ['size', 'asc']
  };
  const sortValueOf = (work, key) => key === 'updated'
    ? (work.panel?.querySelector('.detail-updated')?.getAttribute('datetime') || '')
    : (parseInt(work.card.dataset.lines, 10) || 0);

  // data-pinned 的卡片（糸守湖）固定第一格：随机、更新时间、源码量五种排法都不动它，
  // 剩下的作品在它后面排。它不参加比较，所以也不会被挤到第二格去。
  const isPinnedWork = work => work.card.hasAttribute('data-pinned');
  const withPinnedFirst = list => {
    const pinned = works.filter(isPinnedWork);
    return pinned.length ? pinned.concat(list.filter(work => !isPinnedWork(work))) : list;
  };

  const reorderCards = ordered => {
    // 先量旧位置，再改 order，再量新位置 —— 然后让每张卡从旧位置滑到新位置。
    const firstRects = new Map(works.map(w => [w.card, w.card.getBoundingClientRect()]));
    ordered.forEach((work, index) => { work.card.style.order = String(index); });
    ordered.forEach((work, index) => { works[index] = work; });
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ordered.forEach(work => {
      const card = work.card;
      if (card.classList.contains('hidden') || card.classList.contains('is-leaving')) return;
      const first = firstRects.get(card);
      const last = card.getBoundingClientRect();
      const dx = Math.round(first.left - last.left);
      const dy = Math.round(first.top - last.top);
      if (!dx && !dy) return;
      card.animate(
        [{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }],
        { duration: 420, easing: 'cubic-bezier(.22,.8,.2,1)' }
      );
    });
  };

  const applySortOption = option => {
    const spec = SORT_OPTIONS[option] || null;
    sortState.option = option;
    if (!spec) {
      // 随机：Fisher–Yates 给每张卡一个随机 order（同样走动画，不刷新页面）
      sortState.key = null;
      sortState.dir = 'desc';
      const shuffled = works.filter(work => !isPinnedWork(work));
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      reorderCards(withPinnedFirst(shuffled));
      return;
    }
    sortState.key = spec[0];
    sortState.dir = spec[1];
    const sign = spec[1] === 'asc' ? 1 : -1;
    const ordered = works.filter(work => !isPinnedWork(work)).sort((a, b) => {
      const av = sortValueOf(a, spec[0]), bv = sortValueOf(b, spec[0]);
      if (av === bv) return 0;
      return (av > bv ? 1 : -1) * sign;
    });
    reorderCards(withPinnedFirst(ordered));
  };

  /* ---------- 右上角「布局与排序」菜单 ---------- */
  const menuButton = document.getElementById('layout-toggle');
  const utilityMenu = document.getElementById('utility-menu');

  const refreshUtilityMenu = () => {
    if (!utilityMenu) return;
    utilityMenu.querySelectorAll('[data-sort-option]').forEach(btn => {
      const on = btn.dataset.sortOption === sortState.option;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    });
    const layoutMode = window.siteGalleryLayout?.get?.() === 'more' ? 'more' : 'auto';
    utilityMenu.querySelectorAll('[data-layout-option]').forEach(btn => {
      const on = btn.dataset.layoutOption === layoutMode;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    });
  };

  const setUtilityMenuOpen = open => {
    if (!utilityMenu || !menuButton) return;
    if (utilityMenu.hidden === !open) return;
    if (open) refreshUtilityMenu();
    utilityMenu.hidden = !open;
    menuButton.setAttribute('aria-expanded', String(open));
    if (open) window.siteNav?.open('utility-menu', () => setUtilityMenuOpen(false));
    else window.siteNav?.close('utility-menu');
  };

  if (menuButton && utilityMenu) {
    menuButton.addEventListener('click', event => {
      event.stopPropagation();
      window.siteGalleryLayout?.tap?.();
      setUtilityMenuOpen(utilityMenu.hidden);
    });
    utilityMenu.addEventListener('click', event => {
      const sortBtn = event.target.closest('[data-sort-option]');
      const layoutBtn = event.target.closest('[data-layout-option]');
      if (sortBtn) {
        applySortOption(sortBtn.dataset.sortOption);
        refreshUtilityMenu();
        setUtilityMenuOpen(false);
        return;
      }
      if (layoutBtn) {
        window.siteGalleryLayout?.set?.(layoutBtn.dataset.layoutOption);
        refreshUtilityMenu();
        setUtilityMenuOpen(false);
        return;
      }
      if (event.target.closest('.utility-menu-submit')) setUtilityMenuOpen(false);
    });
    document.addEventListener('click', event => {
      if (utilityMenu.hidden) return;
      if (utilityMenu.contains(event.target) || menuButton.contains(event.target)) return;
      setUtilityMenuOpen(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || utilityMenu.hidden) return;
      setUtilityMenuOpen(false);
      menuButton.focus();
    });
    document.addEventListener('site:layoutchange', refreshUtilityMenu);
    refreshUtilityMenu();
  }

  window.siteSort = { apply: applySortOption, state: () => Object.assign({}, sortState) };

  /* ---------- 事件 ---------- */
  works.forEach(work => {
    const card = work.card;

    card.addEventListener('click', e => {
      if (e.target.closest('.preview-mount, button, a, input, select, textarea, [role="button"]')) return;
      if (mode === 'closed') openWork(work);
    });

    card.addEventListener('keydown', e => {
      if (e.target !== card || !['Enter', ' '].includes(e.key)) return;
      e.preventDefault();
      if (mode === 'closed') openWork(work);
    });
  });

  closeBtn.addEventListener('click', closeWork);
  expandBtn.addEventListener('click', toggleExpand);

  // 外部链接可直接定位到指定作品，并在新页面中打开其放大展示状态。
  const deepLinkParams = new URLSearchParams(window.location.search);
  const deepLinkWorkId = deepLinkParams.get('work');
  const deepLinkWork = works.find(work => work.id === deepLinkWorkId);
  if (deepLinkWork) {
    openWork(deepLinkWork);
  }

  /* ---------- 版本对比：开关 / 选中 / 换版本路由 ---------- */
  compareToggle?.addEventListener('click', () => setCompareOn(!compareOn));

  /* ---------- v2.8.5：选中交互重做：点外框选中，点中间照常玩 ----------
     旧做法：对比模式下一律把作品内容的 pointer-events 关掉，点画面任意位置＝选中。
     结果只要开了对比，作品就玩不了了，必须再关掉对比才能继续体验。
     新做法：画面中间永远保持可交互；选中只认「四周 16px 的外框」——
     每个视图盖一圈边缘热区 + 虚线描边，点外框才选中，点中间照常操作作品。
     黄框 + 「已选中」角标表示「场景选择」当前作用在哪个视图。 */
  const RING_SIDES = ['top', 'right', 'bottom', 'left'];
  const ringLabel = view => (view === 'sub'
    ? tr('compare.selectSub', '选中副视图')
    : tr('compare.selectMain', '选中主视图'));
  const makeViewRing = (host, view) => {
    if (!host) return null;
    const ring = document.createElement('div');
    ring.className = 'cmp-ring';
    ring.dataset.view = view;
    RING_SIDES.forEach(side => {
      const edge = document.createElement('button');
      edge.type = 'button';
      edge.className = 'cmp-edge cmp-edge--' + side;
      edge.setAttribute('aria-label', ringLabel(view));
      ring.appendChild(edge);
    });
    const border = document.createElement('span');
    border.className = 'cmp-ring-border';
    border.setAttribute('aria-hidden', 'true');
    ring.appendChild(border);
    const badge = document.createElement('span');
    badge.className = 'cmp-ring-badge';
    badge.textContent = tr('compare.selected', '已选中');
    badge.setAttribute('aria-hidden', 'true');
    ring.appendChild(badge);
    ring.addEventListener('click', event => {
      event.stopPropagation();
      if (!compareOn || !settled) return;
      selectView(view);
    });
    host.appendChild(ring);
    return ring;
  };

  works.forEach(work => makeViewRing(work.mount, 'main'));
  makeViewRing(document.getElementById('compare-frame'), 'sub');

  const refreshRingLabels = () => {
    document.querySelectorAll('.cmp-ring').forEach(ring => {
      const view = ring.dataset.view;
      ring.querySelectorAll('.cmp-edge').forEach(edge => edge.setAttribute('aria-label', ringLabel(view)));
      const badge = ring.querySelector('.cmp-ring-badge');
      if (badge) badge.textContent = tr('compare.selected', '已选中');
    });
  };

  // 点页面空白处 → 取消黄框
  document.addEventListener('click', event => {
    if (!compareOn || !selectedView) return;
    if (event.target.closest('.preview-mount, .compare-view, .compare-toggle, .work-detail, .preview-actions, .top-utility-actions, #mario-nav')) return;
    clearSelection();
  });

  // 对比模式下选中副视图时，「场景选择 / 视觉版本」只换副视图
  [document.getElementById('detail-panel'), document.getElementById('orbit-detail-panel')].forEach(panel => {
    if (!panel) return;
    panel.addEventListener('click', event => {
      const btn = event.target.closest('[data-scene-choice], [data-orbit-version]');
      if (!btn) return;
      if (!compareOn || !settled || selectedView !== 'sub') return;
      event.stopPropagation();
      event.preventDefault();
      const v = btn.dataset.sceneChoice || btn.dataset.orbitVersion;
      window.siteCompare?.setVersion?.(v);
    }, true);
  });

  /* ---------- 详情页「开发者与贡献者」：跳去地球页并自动选中对应作者 ---------- */
  document.querySelectorAll('.creator-link[data-creator-work]').forEach(link => {
    link.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const workId = link.dataset.creatorWork;
      closeWork();
      // The separate compass page has been removed; open the contributor-globe portfolio card instead.
      setTimeout(() => {
        const globeCard = document.getElementById('contributors-globe-card');
        globeCard?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        globeCard?.click();
        if (workId) window.siteGlobe?.selectWork?.(workId);
      }, getDuration() + 80);
    });
  });

  bookmarkBtn.addEventListener('click', event => {
    event.stopPropagation();
    if (window.siteFolderPicker) window.siteFolderPicker.open();
  });

  // 文件夹归属变了，刷新收藏按钮的按下态
  document.addEventListener('site:bookmarkchange', () => updateBookmarkBtn());

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (mode === 'open' || mode === 'opening' || mode === 'expanding')) {
      if (expanded) toggleExpand(); else closeWork();
      return;
    }
    // ← → 翻到上一件 / 下一件
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && mode === 'open' && !expanded && !switching) {
      if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]')) return;
      const step = e.key === 'ArrowRight' ? 1 : -1;
      const neighbor = neighborOf(current, step);
      if (!neighbor) return;
      e.preventDefault();
      switchWork(neighbor, step > 0 ? 'next' : 'prev');
    }
  });

  // 登录后从云端拉回收藏，刷新一次列表
  document.addEventListener('site:synced', () => {
    renderGallery();
    updateBookmarkBtn();
  });

  // 语言切换后刷新动态文案：搜索状态、空状态、放大按钮标签
  document.addEventListener('site:languagechange', () => {
    renderGallery();
    syncSearchUI();
    setExpandControl(expanded);
    refreshRingLabels();
    refreshUtilityMenu();
  });

  /* 尺寸变化要重新量一遍布局。resize 在拖窗口和手机地址栏收放时会连续触发，
     每次都同步量一遍会把滚动拖卡，所以合并到一帧，尺寸没变就直接跳过。 */
  let resizeRaf = 0;
  let lastW = window.innerWidth;
  let lastH = window.innerHeight;
  const applyResize = () => {
    resizeRaf = 0;
    if (window.innerWidth === lastW && window.innerHeight === lastH) return;
    lastW = window.innerWidth;
    lastH = window.innerHeight;

    if (current && anim) stopAnim();

    if (mode === 'closing' && current) {
      finishClose(current);
      return;
    }

    refreshStages();

    if (current && ['opening', 'expanding', 'open'].includes(mode)) {
      if (settled && !expanded) {
        const box = isStacked() && compareOn ? mobileCompareBox() : openBox();
        current.card.style.left = box.left + 'px';
        if (box.top != null) current.card.style.top = box.top + 'px';
        current.card.style.width = box.width + 'px';
        positionWorkExtras();
        positionDetailPanel();
        updateWorkSpacer();
      } else {
        applyBox(current.card, expanded ? expandedBox(current) : openBox());
      }
      mode = 'open';
    }
  };
  window.addEventListener('resize', () => {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(applyResize);
  });

  /* =========================================================
     专属业务逻辑：海边灯塔的场景切换（不影响通用框架）
     预览统一运行在 iframe 内，通过消息同步场景，避免跨文档直接操作。
     ========================================================= */
  const pdsPreviewFrame = document.querySelector('#lighthouse-card iframe[data-pds-preview]');
  const syncPdsPreviewScene = scene => {
    // A frame whose document has not committed yet still holds its initial
    // about:blank page and inherits the host origin: the message cannot reach the
    // artwork there and only logs a warning. The load listener below replays it.
    if (pdsPreviewFrame?.contentDocument?.location?.href === 'about:blank') return;
    pdsPreviewFrame?.contentWindow?.postMessage({ type: 'pds-set-scene', scene }, TRUSTED_PREVIEW_ORIGIN);
  };
  if (pdsPreviewFrame) {
    pdsPreviewFrame.addEventListener('load', () => syncPdsPreviewScene(window.sitePdsScene?.get?.() || 'seaside'));
    window.addEventListener('message', event => {
      if (event.origin !== TRUSTED_PREVIEW_ORIGIN || event.source !== pdsPreviewFrame.contentWindow || event.data?.type !== 'pds-preview-ready') return;
      syncPdsPreviewScene(window.sitePdsScene?.get?.() || 'seaside');
    });
  }
  const detailPanel = document.getElementById('detail-panel');
  if (detailPanel) {
    const sceneChoices = [...detailPanel.querySelectorAll('[data-scene-choice]')];
    const validScenes = new Set(sceneChoices.map(b => b.dataset.sceneChoice));
    let selectedScene = 'seaside';
    try {
      const saved = localStorage.getItem('pds-gallery-scene');
      if (saved && validScenes.has(saved)) selectedScene = saved;
    } catch (_) {}

    const updateScenes = () => {
      sceneChoices.forEach(btn => {
        const active = btn.dataset.sceneChoice === selectedScene;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    };

    sceneChoices.forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        applyScene(btn.dataset.sceneChoice);
      });
    });

    const applyScene = value => {
      if (!validScenes.has(value)) return;
      selectedScene = value;
      try { localStorage.setItem('pds-gallery-scene', selectedScene); } catch (_) {}
      updateScenes();

      syncPdsPreviewScene(selectedScene);
      window.siteSync?.patchPrefs({ pdsScene: selectedScene });
    };

    // 给账号同步用：读/写灯塔场景
    window.sitePdsScene = {
      get: () => selectedScene,
      set: value => applyScene(value)
    };

    updateScenes();
    syncPdsPreviewScene(selectedScene);
  }


})();

/* =========================================================
   详情页里的代码块：一键复制
   ---------------------------------------------------------
   剪贴板权限拿不到时（http、非用户手势等）退回到「选中代码」，
   让用户自己按 Ctrl/⌘+C，而不是什么都不发生。
   ========================================================= */
(() => {
  document.querySelectorAll('[data-copy-code]').forEach(button => {
    button.addEventListener('click', async () => {
      const block = button.closest('.code-block');
      const code = block?.querySelector('code')?.textContent || '';
      const i18nText = (key, fallback) => {
        const i18n = window.siteI18n;
        if (i18n && typeof i18n.t === 'function') {
          const value = i18n.t(key);
          if (value != null) return value;
        }
        return fallback;
      };
      const flash = text => {
        const original = button.textContent;
        button.textContent = text;
        button.classList.add('is-done');
        setTimeout(() => { button.textContent = original; button.classList.remove('is-done'); }, 1600);
      };
      try {
        await navigator.clipboard.writeText(code);
        flash(i18nText('embed.copied', '已复制'));
      } catch (_) {
        const target = block?.querySelector('code');
        if (!target) return;
        const range = document.createRange();
        range.selectNodeContents(target);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }
    });
  });
})();
