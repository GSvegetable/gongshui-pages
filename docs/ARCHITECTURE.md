# 仓库职责与作品代码归属

> 适用版本：gongshui-pages v2.24.0  
> 最后核对：2026-11-30

## 一、两个仓库分别负责什么

### `GSvegetable/gongshui-pages`

宫水.com 的网站平台本体，负责页面、导航与路由、登录注册、账号、收藏与文件夹、搜索、设置、国际化、Supabase、作品目录、详情面板，以及宿主侧 iframe 和数据通信适配器。

### `GSvegetable/gongshui-open-source`

独立作品的源码与发布仓库，负责作品实现、素材、独立入口、项目文档、版本、测试和 GitHub Pages 发布。网站不复制作品渲染器，而是通过项目的 `embed.js` 加载独立 iframe。

## 二、作品清单与源码归属

| # | 作品 | 唯一源码位置 | 网站展示方式 |
|---|---|---|---|
| 1 | 像素昼夜开关 / Pixel Daylight Switch | `projects/pixel-daylight-switch/` | 独立 iframe |
| 2 | 像素圆环 / Pixel Orbit | `projects/pixel-orbit/` | 独立 iframe |
| 3 | 投稿者地球 / Contributors Globe | `projects/contributors-globe/` | 独立 iframe，独立数据与地理素材 |
| 4 | 收藏长廊 / The Bookmark Hall | `projects/bookmark-hall/` | 独立 iframe，宿主传入公开收藏记录 |
| 5 | 导航交互系统 / Navigation Interaction System | `projects/navigation-interaction/` | 独立 iframe，24 枚按钮交互样本 |
| 6 | 水银液态开关 / Liquid Mercury Toggle | `projects/liquid-toggle/` | 独立 iframe，WebGL2 水银流体开关 |

### 3_sy 双轨卡片空间

这是第七件可见作品。网站以特殊跨网格卡片展示，不参与常规作品搜索与详情目录。唯一可编辑源码归属 [GSvegetable/3_sy](https://github.com/GSvegetable/3_sy)；`gongshui-open-source/projects/3-sy/` 是由 Pages 工作流构建和发布的副本，访问路径为 `/3-sy/`。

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

### Navigation Interaction System

项目提供 `select()` / `onSelect()` API，仅展示按钮视觉和交互样本。真实网站路由仍由宿主负责。

### Liquid Mercury Toggle

项目提供零依赖 `<liquid-toggle>` Web Component，主渲染使用 WebGL2 metaballs，缺少 WebGL2 时降级到 Canvas 2D。独立 iframe loader 提供 `setChecked()`、`setGlow()`、`setDisabled()`、`toggle()` 和 `onChange()`。宿主验证消息的 `event.source` 与 `event.origin`；作品不读取宿主页面数据。

## 五、版本、缓存与发布

- 网站版本以首页角落版本号、三份 README 徽章和 `docs/CHANGELOG.md` 为准；当前为 **v2.24.0**。
- `?v=` 是资源缓存标识；只有修改的资源才更新对应缓存号。
- 每个作品维护自己的版本、CHANGELOG、依赖许可说明与测试。
- 根目录 GitHub Actions workflow 将各个项目组装到 GitHub Pages；源码路径中的 `projects/` 不出现在最终 URL 中。
- 不允许网站仓库与作品仓库长期维护两份活动的核心实现。
