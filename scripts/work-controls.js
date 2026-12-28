/* Work controls — the site's detail panel can drive a work's own buttons.
 *
 * Some works ship their own controls (view switches, transport buttons, a
 * tuning dial). On the site those controls used to sit on top of the artwork,
 * covering the picture. Now the work hands them over: it says hello, the host
 * answers, the work hides its own buttons, and the host renders them in the
 * detail panel next to the artwork instead.
 *
 * The bridge lives in the works repository: projects/_embed/work-commands.js
 */
(() => {
  'use strict';

  const WORKS_ORIGIN = 'https://gsvegetable.github.io';

  /* 每个作品的按钮表。id 是作品内部识别的动作；roman-columns 的按钮随版本
     变化，所以按版本分组。标签三语齐全。 */
  const COLUMN_V1 = [
    { id: 'view', value: 'cap', zh: '柱头', en: 'Capital', ja: '柱頭' },
    { id: 'view', value: 'all', zh: '全景', en: 'Full view', ja: '全景' },
    { id: 'view', value: 'mid', zh: '柱身', en: 'Shaft', ja: '柱身' },
    { id: 'view', value: 'base', zh: '柱础', en: 'Base', ja: '柱礎' }
  ];
  const COLUMN_V2 = [
    { id: 'view', value: 'duo', zh: '两根', en: 'Two columns', ja: '二本の柱' },
    { id: 'view', value: 'neo', zh: '新柱', en: 'New column', ja: '新しい柱' },
    { id: 'view', value: 'ncap', zh: '新柱头', en: 'New capital', ja: '新しい柱頭' },
    { id: 'view', value: 'ped', zh: '台座', en: 'Pedestal', ja: '台座' },
    { id: 'view', value: 'all', zh: '旧柱', en: 'Old column', ja: '旧い柱' },
    { id: 'view', value: 'cap', zh: '旧柱头', en: 'Old capital', ja: '旧い柱頭' },
    { id: 'view', value: 'mid', zh: '旧柱身', en: 'Old shaft', ja: '旧い柱身' },
    { id: 'view', value: 'base', zh: '旧柱础', en: 'Old base', ja: '旧い柱礎' }
  ];
  const COLUMN_V3 = [
    { id: 'view', value: 'star', zh: '天穹柱', en: 'Sky column', ja: '天穹の柱' },
    { id: 'view', value: 'crown', zh: '天球冠', en: 'Celestial crown', ja: '天球の冠' },
    { id: 'view', value: 'lat', zh: '镂空身', en: 'Openwork shaft', ja: '透かし身の柱' },
    { id: 'view', value: 'court', zh: '环廊', en: 'Colonnade', ja: '回廊' },
    { id: 'view', value: 'trio', zh: '三根', en: 'All three', ja: '三本' },
    { id: 'view', value: 'duo', zh: '两根', en: 'Two columns', ja: '二本の柱' },
    { id: 'view', value: 'neo', zh: '新柱', en: 'New column', ja: '新しい柱' },
    { id: 'view', value: 'ncap', zh: '新柱头', en: 'New capital', ja: '新しい柱頭' },
    { id: 'view', value: 'ped', zh: '台座', en: 'Pedestal', ja: '台座' },
    { id: 'view', value: 'all', zh: '旧柱', en: 'Old column', ja: '旧い柱' },
    { id: 'view', value: 'cap', zh: '旧柱头', en: 'Old capital', ja: '旧い柱頭' },
    { id: 'view', value: 'mid', zh: '旧柱身', en: 'Old shaft', ja: '旧い柱身' },
    { id: 'view', value: 'base', zh: '旧柱础', en: 'Old base', ja: '旧い柱礎' }
  ];
  const COLUMN_V4 = [
    { id: 'view', value: 'star', zh: '人物柱', en: 'Relief column', ja: '人物の柱' },
    { id: 'view', value: 'crown', zh: '浮雕特写', en: 'Relief close-up', ja: '浮彫りの接写' },
    { id: 'view', value: 'lat', zh: '人物柱头', en: 'Relief capital', ja: '人物の柱頭' },
    { id: 'view', value: 'court', zh: '人物柱座', en: 'Relief pedestal', ja: '人物の柱座' },
    { id: 'view', value: 'trio', zh: '三根', en: 'All three', ja: '三本' },
    { id: 'view', value: 'duo', zh: '两根', en: 'Two columns', ja: '二本の柱' },
    { id: 'view', value: 'neo', zh: '新柱', en: 'New column', ja: '新しい柱' },
    { id: 'view', value: 'ncap', zh: '新柱头', en: 'New capital', ja: '新しい柱頭' },
    { id: 'view', value: 'ped', zh: '台座', en: 'Pedestal', ja: '台座' },
    { id: 'view', value: 'all', zh: '旧柱', en: 'Old column', ja: '旧い柱' },
    { id: 'view', value: 'cap', zh: '旧柱头', en: 'Old capital', ja: '旧い柱頭' },
    { id: 'view', value: 'mid', zh: '旧柱身', en: 'Old shaft', ja: '旧い柱身' },
    { id: 'view', value: 'base', zh: '旧柱础', en: 'Old base', ja: '旧い柱礎' }
  ];

  const CONTROLS = {
    'flower-numbers': {
      buttons: [
        { id: 'auto', zh: '自动', en: 'Auto', ja: '自動' },
        { id: 'next', zh: '下一个', en: 'Next', ja: '次へ' },
        { id: 'clock', zh: '时钟', en: 'Clock', ja: '時計' }
      ]
    },
    'roman-columns': {
      byVersion: { v1: COLUMN_V1, v2: COLUMN_V2, v3: COLUMN_V3, v4: COLUMN_V4 }
    },
    'pixel-music-box': {
      buttons: [
        { id: 'play', zh: '播放 / 暂停', en: 'Play / Pause', ja: '再生 / 一時停止' },
        { id: 'random', zh: '随机', en: 'Random', ja: 'ランダム' },
        { id: 'clear', zh: '清空', en: 'Clear', ja: 'クリア' },
        { id: 'speed', zh: '速度', en: 'Speed', ja: '速度' }
      ]
    },
    'pixel-radio': {
      buttons: [
        { id: 'tune-left', zh: '调频 −', en: 'Tune −', ja: '周波数 −' },
        { id: 'tune-right', zh: '调频 +', en: 'Tune +', ja: '周波数 +' },
        { id: 'volume-down', zh: '音量 −', en: 'Volume −', ja: '音量 −' },
        { id: 'volume-up', zh: '音量 +', en: 'Volume +', ja: '音量 +' },
        { id: 'power', zh: '开关机', en: 'Power', ja: '電源' }
      ]
    },
    'valley-year': {
      buttons: [
        { id: 'season', zh: '换季', en: 'Next season', ja: '次の季節' },
        { id: 'weather', zh: '换天气', en: 'Next weather', ja: '次の天気' },
        { id: 'speed', zh: '时间流速', en: 'Time speed', ja: '時間の速さ' },
        { id: 'sound', zh: '声音开关', en: 'Sound on / off', ja: '音のオン / オフ' },
        { id: 'auto', zh: '自动轮换', en: 'Auto on / off', ja: '自動のオン / オフ' }
      ]
    },
    'magnetic-switch': {
      buttons: [
        { id: 'reset', zh: '复位', en: 'Reset', ja: 'リセット' },
        { id: 'gather', zh: '聚拢', en: 'Gather', ja: '集める' },
        { id: 'scatter', zh: '散开', en: 'Scatter', ja: '散らす' }
      ]
    },
    'whale-tail': {
      buttons: [
        { id: 'kick', zh: '推一下', en: 'Push', ja: '押す' }
      ]
    },
    'water-drop': {
      buttons: [
        { id: 'pulse', zh: '涟漪', en: 'Ripple', ja: '波紋' },
        { id: 'left', zh: '左倾', en: 'Lean left', ja: '左へ傾ける' },
        { id: 'right', zh: '右倾', en: 'Lean right', ja: '右へ傾ける' }
      ]
    },
    'stone-steps': {
      buttons: [
        { id: 'gust', zh: '阵风', en: 'Gust', ja: '突風' },
        { id: 'calm', zh: '静风', en: 'Still air', ja: '無風' }
      ]
    },
    'flower-bottle': {
      byVersion: {
        v3: [
          { id: 'reset', zh: '复位视角', en: 'Reset view', ja: '視点をリセット' }
        ],
        v4: [
          { id: 'reset', zh: '复位视角', en: 'Reset view', ja: '視点をリセット' },
          { id: 'replay', zh: '重新生长', en: 'Replay bloom', ja: 'もう一度咲かせる' }
        ]
      }
    },
  };


  /* 有的按钮要贴在介绍文字旁边，而不是另开一栏。 */
  const INLINE_CONTROLS = {
    'blade-flash': {
      byVersion: {
        v1: [],
        v2: [{ id: 'tone', zh: '切换色调', en: 'Toggle tone', ja: 'トーン切替' }],
        v3: []
      }
    }
  };

  const language = () => (window.siteI18n && window.siteI18n.lang) || 'zh';

  const activeVersion = work => {
    const chosen = document.querySelector('[data-' + work + '-version].is-active');
    if (chosen) return chosen.getAttribute('data-' + work + '-version');
    return null;
  };

  const buttonsFor = work => {
    const table = CONTROLS[work];
    if (!table) return [];
    if (table.byVersion) {
      const version = activeVersion(work);
      const list = (version && table.byVersion[version]) || Object.values(table.byVersion)[0];
      return list || [];
    }
    return table.buttons || [];
  };

  const activeFrame = work => {
    const frames = [...document.querySelectorAll('#' + work + '-card .preview-mount iframe')];
    return frames.find(frame => frame.style.display !== 'none') || frames[0] || null;
  };

  const send = (work, button) => {
    const frame = activeFrame(work);
    if (!frame || !frame.contentWindow) return;
    try {
      frame.contentWindow.postMessage({
        type: 'gongshui:work:command',
        id: button.id,
        value: button.value || ''
      }, WORKS_ORIGIN);
    } catch (_) {}
  };


  const renderInline = () => {
    const lang = language();
    document.querySelectorAll('[data-inline-controls]').forEach(host => {
      const work = host.getAttribute('data-inline-controls');
      const table = INLINE_CONTROLS[work];
      if (!table) return;
      const version = activeVersion(work);
      const list = (version && table.byVersion[version]) || [];
      host.textContent = '';
      list.forEach(button => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'detail-inline-button';
        el.textContent = button[lang] || button.zh;
        el.dataset.workCommand = button.id;
        if (button.value) el.dataset.workValue = button.value;
        el.addEventListener('click', () => send(work, button));
        host.appendChild(el);
      });
    });
  };

  const render = () => {
    const lang = language();
    document.querySelectorAll('[data-work-controls]').forEach(panel => {
      const work = panel.getAttribute('data-work-controls');
      const host = panel.querySelector('.work-control-switch');
      if (!host) return;
      const buttons = buttonsFor(work);
      host.textContent = '';
      buttons.forEach(button => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'work-control-button';
        el.textContent = button[lang] || button.zh;
        el.dataset.workCommand = button.id;
        if (button.value) el.dataset.workValue = button.value;
        el.addEventListener('click', () => send(work, button));
        host.appendChild(el);
      });
    });
  };

  /* 作品问「你管不管我的按钮」——答「管」，它就把自己的按钮收起来。 */
  window.addEventListener('message', event => {
    if (event.origin !== WORKS_ORIGIN) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || data.type !== 'gongshui:work:hello') return;
    const ours = [...document.querySelectorAll('.preview-mount iframe')]
      .some(frame => frame.contentWindow === event.source);
    if (!ours) return;
    try {
      event.source.postMessage({ type: 'gongshui:work:host', host: 'panel-controls' }, WORKS_ORIGIN);
    } catch (_) {}
  });

  /* 换版本会换一套按钮（罗马立柱每个版本不一样）。 */
  window.addEventListener('gongshui:workversion', () => { render(); renderInline(); });
  document.addEventListener('site:languagechange', () => { render(); renderInline(); });

  render();
  renderInline();
})();
