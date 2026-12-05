# 仓库职责与作品代码归属

> 适用范围：宫水.com 与 gongshui-open-source
> 最后核对：2026-12-05

## 一、两个仓库的职责

### `GSvegetable/gongshui-pages`

宫水.com 网站平台本体：页面、导航与路由、账号、收藏与文件夹、搜索、设置、国际化、Supabase、作品目录、详情面板、作品卡片，以及宿主侧的展示控制和数据通信适配。

网站仓库不保存作品的第二份活动渲染器。作品详情面板可以保存项目 ID、公开配置、展示尺寸和适配逻辑，但不能复制 Canvas/WebGL/动画核心。

### `GSvegetable/gongshui-open-source`

独立作品的唯一源码与发布仓库：作品实现、素材、独立演示页、公开嵌入入口、项目文档、版本、测试和 GitHub Pages 发布。

各作品的独立访问地址由 GitHub Pages 发布。网站通过公开嵌入入口加载它们，不依赖宫水.com 的 DOM、CSS、账号状态或私有数据。

## 二、当前作品清单与唯一源码位置

| # | 作品 | 唯一源码位置 | 发布路径 | 标准展示方式 |
|---|---|---|---|---|
| 1 | 像素昼夜开关 / Pixel Daylight Switch | `projects/pixel-daylight-switch/` | `/pixel-daylight-switch/` | 独立 iframe |
| 2 | 像素圆环 / Pixel Orbit | `projects/pixel-orbit/` | 根路径及 `/showcase.html` | 独立 iframe |
| 3 | 投稿者地球 / Contributors Globe | `projects/contributors-globe/` | `/contributors-globe/` | 独立 iframe |
| 4 | 收藏长廊 / The Bookmark Hall | `projects/bookmark-hall/` | `/bookmark-hall/` | 独立 iframe，宿主传入公开记录 |
| 5 | 水银液态开关 / Liquid Mercury Toggle | `projects/liquid-toggle/` | `/liquid-toggle/` | 独立 iframe |
| 6 | Chrome Cube | `projects/chrome-cube/` | `/chrome-cube/` | 独立 iframe |
| 7 | Marimba | `projects/marimba/` | `/marimba/` | 独立 iframe |
| 8 | Red | `projects/red/` | `/red/` | 独立 iframe |
| 9 | 双轨卡片空间 / Dual-Track Card Space | `projects/3-sy/` | `/3-sy/` | 独立 iframe；由本仓库构建发布 |

作品目录必须保留各自独立的 README、CHANGELOG、依赖与素材许可说明。若作品有独立上游仓库，必须在其 README 中明确源码源头与发布副本关系，不能默默维护两份活动实现。

## 三、统一嵌入合同

### 普通使用者

每个作品提供一个稳定的公开入口：

```html
<script src="https://gsvegetable.github.io/gongshui-open-source/red/embed.js"></script>
```

把 script 放在希望显示作品的位置即可。加载器负责创建响应式挂载区域和 iframe。需要自定义尺寸或挂载位置时，可以提供一个容器并使用 `data-target`。

### 统一运行时

共享实现位于 `projects/_embed/runtime.js`，发布到 `/_embed/runtime.js`。每个作品保留自己的轻量 `embed.js`，只负责项目配置、专属参数和专属 API；iframe 生命周期、尺寸、懒加载、消息来源验证和销毁由共享运行时处理。

基础 API：
- `element`、`iframe`、`ready`
- `postMessage(message)`、`onMessage(callback)`
- `destroy()`

通用加载器支持 `data-target`、`data-width`、`data-height`、`data-ratio`、`data-min-height`、`data-label`、`data-loading`、`data-lang` 和 `data-timeout`。

项目可以扩展专属方法，例如场景选择、版本切换、数据注入或开关状态控制。专属方法必须由该作品自己的 loader 明确提供和文档化，不允许网站侧依赖 iframe 内部 DOM。

### 安全边界

- iframe 负责作品运行，隔离宿主页面 CSS、DOM、全局变量和运行时。
- 消息接收端必须验证 `event.source` 与 `event.origin`，并校验消息类型和字段。
- 不把账号凭据、Supabase token、私有用户数据或宿主 localStorage 传入作品。
- 默认使用懒加载；只有用户即将查看或主动打开时才加载重型作品。
- 加载器应提供明确的 ready/error 生命周期、超时和 destroy 清理。
- 外部数据必须按项目 schema 校验，不允许把不可信内容直接拼成 HTML。
- 音频作品遵循浏览器用户手势策略，不尝试绕过自动播放限制。

## 四、当前项目专属接口

- Pixel Daylight Switch：通过 loader 的 `data-*` 参数配置场景和效果；可调用 `setScene(scene)`。作品渲染器留在独立 preview iframe 中。
- Pixel Orbit：`data-scene` 与 `data-composition` 配置初始场景和构图；保留场景切换控制器与版本缓存。
- Contributors Globe：保留项目数据、地图资源和专属选择事件；宿主只处理公开事件与导航。
- Bookmark Hall：宿主注入公开收藏记录；作品不持有账号或收藏持久化逻辑。
- Liquid Mercury Toggle：保留现有 iframe loader、版本缓存及 `setChecked()`、`setGlow()`、`setDisabled()`、`setVersion()` 等专属 API。
- Chrome Cube：默认 V4，支持专属版本控制 API。
- Marimba：提供标准 iframe 生命周期；播放声音必须由用户主动操作触发。
- Red：提供标准 iframe 生命周期。
- Dual-Track Card Space：构建产物发布到独立路径，loader 只加载该发布产物。

## 五、网站侧适配规则

网站侧只负责：
- 作品卡片、详情面板、收藏入口、搜索、路由与展示状态；
- 调用作品公开 embed loader；
- 通过作品公开 API 传入配置和数据；
- 校验来源后接收作品事件并执行宿主导航。

网站侧禁止：
- 复制作品 Canvas/WebGL、动画、物理、渲染和输入处理核心；
- 直接访问 iframe 内部 DOM 或依赖作品未公开的全局变量；
- 在多个文件重复实现同一作品的挂载/销毁逻辑；
- 通过隐藏 iframe 常驻运行重型作品，除非该作品明确需要且经过资源评估。

## 六、版本、发布与质量门禁

- 每个作品独立维护版本与 CHANGELOG；共享运行时采用独立版本号或内容哈希缓存策略。
- 修改共享运行时必须运行所有 embed smoke tests 与跨作品回归。
- 每个项目 loader 必须验证：独立 script 嵌入、指定容器嵌入、响应式尺寸、懒加载、加载失败、销毁、重复挂载和消息来源校验。
- GitHub Pages 工作流必须在发布前检查所有 loader、运行时、作品入口和必需资源均进入 artifact。
- 网站仓库只登记稳定作品 ID 和适配参数；不把发布 URL、缓存版本散落在多个不相关脚本里。
- 合并前检查移动端 Chrome、桌面 Chromium、键盘可访问性、控制台错误和作品原始视觉/交互回归。

## 七、版权与许可

每件作品按自身目录中的 LICENSE、README 和第三方素材声明使用。仓库根目录没有自动覆盖所有作品的统一授权。嵌入代码可复用不等于作品素材、源码或商标自动获得任意再分发和商用许可；使用者应核对具体项目及第三方依赖许可。
