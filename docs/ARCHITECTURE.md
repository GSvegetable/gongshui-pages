# 仓库职责与作品代码归属

> 适用版本：gongshui-pages v2.33.0  
> 最后核对：2026-12-24

## 一、两个仓库分别负责什么

### `GSvegetable/gongshui-pages`

宫水.com 的网站平台本体，负责页面、导航与路由、登录注册、账号、收藏与文件夹、搜索、设置、国际化、Supabase、作品目录、详情面板，以及宿主侧 iframe 和数据通信适配器。

### `GSvegetable/gongshui-open-source`

独立作品的源码与发布仓库，负责作品实现、素材、独立入口、项目文档、版本、测试和 GitHub Pages 发布。网站不复制作品渲染器，而是通过项目的 `embed.js` 加载独立 iframe。

## 二、作品清单与源码归属

| # | 作品（卡片 `data-id`） | 唯一源码位置 | 网站展示方式 |
|---|---|---|---|
| 1 | 像素昼夜开关 `pixel-daylight-switch` | `projects/pixel-daylight-switch/` | 独立 iframe |
| 2 | 像素圆环 `pixel-orbit` | `projects/pixel-orbit/` | 独立 iframe，宿主负责三个场景的切换与预加载 |
| 3 | 投稿者地球 `contributors-globe` | `projects/contributors-globe/` | `embed.js` 生成的独立 iframe，独立数据与地理素材 |
| 4 | 收藏长廊 `bookmarks-corridor` | `projects/bookmark-hall/` | `embed.js` 生成的独立 iframe，宿主传入公开收藏记录 |
| 5 | 红 `red` | `projects/red/` | 独立 iframe，没有详情面板 |
| 6 | 水银液态开关 `liquid-toggle` | `projects/liquid-toggle/` | `embed.js` 生成的独立 iframe，WebGL2 水银流体开关 |
| 7 | 双轨卡片空间 `dual-track-card-space` | `projects/3-sy/` | 独立 iframe（`?embed=1`） |
| 8 | Chrome Cube `chrome-cube` | `projects/chrome-cube/` | 独立 iframe，宿主按版本切换 |
| 9 | Marimba `marimba` | `projects/marimba/` | 独立 iframe |
| 10 | Siri Glass `siri-glass` | `projects/siri-glass/` | 独立 iframe，宿主按版本切换 |
| 11 | 荆棘玫瑰 `thorn-switch` | `projects/thorn-switch/` | 独立 iframe，宿主按版本切换 |
| 12 | 像素八音盒 `pixel-music-box` | `projects/pixel-music-box/` | 独立 iframe，宿主在卡片上放行音频（`allow="autoplay"`） |
| 13 | 像素喝水追踪器 `pixel-water-tracker` | `projects/pixel-water-tracker/` | 独立 iframe，作品内自持饮水记录 |
| 14 | 花朵数字 `flower-numbers` | `projects/flower-numbers/` | 独立 iframe，宿主按版本切换（2 个版本） |
| 15 | 罗马立柱 `roman-columns` | `projects/roman-columns/` | 独立 iframe，宿主按版本切换（4 个版本） |
| 16 | 雨林拉力 · 车内视角 `jungle-rally` | `projects/jungle-rally/` | 独立 iframe，宿主按版本切换（3 个版本）
| 17 | 像素收音机 `pixel-radio` | `projects/pixel-radio/` | 独立 iframe，宿主在详情面板提供遥控按钮
| 18 | 山谷一年 `valley-year` | `projects/valley-year/` | 独立 iframe，宿主在详情面板提供遥控按钮（换季 / 换天气 / 时间流速 / 声音 / 自动）
| 19 | 磁吸 `magnetic-switch` | `projects/magnetic-switch/` | 独立 iframe，宿主按版本切换（2.0 金属 / 3.0 果冻），详情面板提供遥控按钮 |
| 20 | 鲸尾 `whale-tail` | `projects/whale-tail/` | 独立 iframe，详情面板提供遥控按钮 |
| 21 | 一滴水 `water-drop` | `projects/water-drop/` | 独立 iframe，详情面板提供遥控按钮 |
| 22 | 石阶与白花 `stone-steps` | `projects/stone-steps/` | 独立 iframe，宿主按版本切换（1.0 / 2.0），详情面板提供遥控按钮 |
| 23 | 瓶中花 `flower-bottle` | `projects/flower-bottle/` | 独立 iframe，宿主按版本切换（3.0 / 4.0），详情面板提供遥控按钮 |
| 24 | 白教堂区酒馆 `dream-crossroad` | `projects/dream-crossroad/` | 独立 iframe，Godot 4.8 导出的 WebGL2 第一人称场景 |
| 25 | 云脊滑降 `cloud-ridge-descent` | `projects/cloud-ridge-descent/` | 独立 iframe，宿主按手势操控 |
| 26 | 刀光 `blade-flash` | `projects/blade-flash/` | 独立 iframe，宿主按版本切换（3 个版本） |
| 27 | 切尔诺贝利辐射走廊 `chernobyl-corridor` | `projects/chernobyl-corridor/` | 独立 iframe，宿主按版本切换（3 个版本） |
| 28 | 冷焰 `coldfire` | `projects/coldfire/` | 独立 iframe |
| 29 | 凝视 · 字符之眼 `gaze-eye` | `projects/gaze-eye/` | 独立 iframe |
| 30 | 糸守湖 `itomori-lake` | `projects/itomori-lake/` | 独立 iframe，详情面板提供黄昏 / 白昼场景按钮 |
| 31 | 桃花心木收藏柜 `mahogany-cabinet` | `projects/mahogany-cabinet/` | 独立 iframe，宿主按版本切换（2 个版本） |
| 32 | 像素冰箱贴 `pixel-fridge-magnet` | `projects/pixel-fridge-magnet/` | 独立 iframe，宿主按版本切换（2 个版本） |
| 33 | 薯条 360° `fries` | `projects/fries/` | 独立 iframe，宿主按版本切换（2 个版本） |

已下线的作品不再有卡片、面板或源码：导航交互系统（`navigation-interaction`）、压感按钮（`pressure-button`）。

### 3_sy 双轨卡片空间

与其它作品使用同一套标准卡片结构（`data-id` / `data-detail`），参与搜索与详情目录。源码位置是 `gongshui-open-source/projects/3-sy/`，访问路径为 `/3-sy/`。

### 作品按钮放在哪

作品可以把按钮交给宿主：作品发 `gongshui:work:hello`，宿主回 `gongshui:work:host`，作品给 `<html>` 加上 `gongshui-panel-controls` 类并用 CSS 收起自己画面上的按钮；宿主在详情面板按 `scripts/work-controls.js` 里的表画按钮，点一下往作品发 `gongshui:work:command`。作品仓库侧的桥接脚本是 `projects/_embed/work-commands.js`。

这样画面上不再压着控件（手机上尤其重要），按钮却还在手边；作品单独打开时按钮照旧在画面上。

## 三、宿主与作品的边界

网站仓库可以保留：
- 作品卡片、详情面板、收藏按钮与收藏夹管理；
- 用户身份、云同步、搜索、路由、设置与国际化；
- 通过作品 `embed.js` 加载器挂载 iframe、整理公开数据并订阅来源校验后的作品事件；
- 收到作品发出的公开事件后执行网站导航。

网站仓库不应保留：
- 作品的 Canvas / WebGL 核心渲染实现；
- 作品专属贴图、地图边界和独立数据文件；
- 与独立项目相同的第二份核心实现。

作品不得读取网站全局变量、私有 localStorage 键、宿主 DOM 或 Supabase 凭据。

## 四、作品通信接口

### Bookmark Hall

宿主发送 `gongshui:bookmark-hall:data`，传入公开作品记录；作品发出 `gongshui:bookmark-hall:open`，宿主验证来源后打开对应详情。作品本身不持有账号或收藏持久化逻辑。

### Contributors Globe

宿主通过 `gongshui:contributors-globe:select-work` 发送选中作品 ID；作品拥有自己的贡献者数据与地图资源。

### Liquid Mercury Toggle

项目提供零依赖 `<liquid-toggle>` Web Component，主渲染使用 WebGL2 metaballs，缺少 WebGL2 时降级到 Canvas 2D。独立 iframe loader 提供 `setChecked()`、`setGlow()`、`setDisabled()`、`toggle()` 和 `onChange()`。宿主验证消息的 `event.source` 与 `event.origin`；作品不读取宿主页面数据。

## 五、版本、缓存与发布

- 网站版本以三份 README 徽章和 `docs/CHANGELOG.md` 为准；当前为 **v2.53.0**。首页角落的版本号元素已不存在，不要再按它核对。
- 详情页的布局规则：宽度 ≤ 680px 且高度 ≥ 520px 时放在作品下方，其余情况（含手机横持）放在作品右侧；矮屏启用紧凑排版。
- 同一个资源在所有页面只能有一个 `?v=` 缓存版本，由 `tests/site-integrity.test.mjs` 校验。
- `?v=` 是资源缓存标识；只有修改的资源才更新对应缓存号。
- 每个作品维护自己的版本、CHANGELOG、依赖许可说明与测试。
- 根目录 GitHub Actions workflow 将各个项目组装到 GitHub Pages；源码路径中的 `projects/` 不出现在最终 URL 中。
- 不允许网站仓库与作品仓库长期维护两份活动的核心实现。
