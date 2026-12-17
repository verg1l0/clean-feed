# Clean Feed

[English](README.md) | 简体中文

一个面向 **Steam Millennium (v3.4+)** 的桌面端插件，将 Steam 游戏库详情页中混杂的原生动态流清晰拆分为两个视图：可搜索筛选的 **官方动态** 与按剧透风险分区的 **好友动态**。

![Clean Feed 在 Steam 游戏库中的中文关键词搜索高亮与分类筛选](docs/screenshots/search-zh.webp)

## 简介

Steam 游戏详情页默认将官方公告、更新日志与好友成就、截图、评测和状态混排在一起，且缺乏搜索、筛选与防剧透隔离。Clean Feed 在游戏详情页原位对官方公告与好友动态进行分流整理，作为独立插件运行，不占用主题槽位。

## 主要特性

- **官方动态（默认视图）**
  - 支持标题与正文多关键词实时搜索，并截取高亮上下文摘要。
  - 5 大分类（重大更新 / 常规更新 / 新闻公告 / 游戏活动 / 折扣与直播），自动归类发布在「新闻」下的常见补丁与更新日志。
  - 支持相对时间范围（近 7/30 天、近 3 个月、近 1 年）与按年份筛选，浏览和筛选时自动加载更早公告。
  - 默认隐藏动态区上方的 Steam 原生「精选」大卡（可在设置中恢复）。
- **好友动态（可选标签页）**
  - 自动过滤重复的官方公告，同时完整保留 Steam 原生社交功能（发布状态、点赞、评论、查看大图）。
  - 5 大分类按剧透风险由低到高排列（`游戏与卡牌` / `成就` / `截图与视频` / `评测与状态` / `全部`），默认落在 `游戏与卡牌`（可在设置中自定义），减少误触时被未标记剧透的截图、评测或成就剧透的风险。
  - 可在设置中完全关闭该标签页，切回纯官方动态模式。
- **停留在「库」内的阅读体验**
  - 默认呼出 Steam 库原生事件详情浮层，关闭后保持原有滚动位置与筛选条件。
  - 可在设置中切换为内置阅读浮层（支持在当前筛选结果内上下翻篇），并提供 Steam 新闻中心直达入口。
- **多语言与繁简转换**
  - 自动跟随 Steam 客户端全语种，支持语言回退（`简中 → 繁中 → 英文` / `繁中 → 简中 → 英文` / `当前语言 → 英文`）。
  - 在中文环境下提供可选的繁简字形自动转换（基于 `opencc-js`，保留地区译名、游戏专有名词与 BBCode 格式），并同步生效于 Steam 原生详情浮层。
  - 插件界面内置 10 种语言（`English`、`简体中文`、`繁體中文`、`Русский`、`日本語`、`한국어`、`Deutsch`、`Français`、`Español`、`Português (BR)`），其他语言自动回退英文；欢迎通过 PR 贡献更多语种翻译，模板见 [frontend/locales/en-US.ts](frontend/locales/en-US.ts)。
- **原生控件与结构定位**
  - 使用 Steam 原生界面控件（`TextField`、`Dropdown`、`DialogButton`、`Field`、`Toggle`），并通过结构定位动态区块，不依赖易变的混淆 CSS 类名。

![Clean Feed 跨年历史搜索高亮与重大更新筛选](docs/screenshots/search-zh-en.webp)

![Clean Feed 分类筛选、原生时间范围菜单与中英文自动回退](docs/screenshots/events-zh.webp)

![Clean Feed 好友动态标签页按类型聚合不同日期的好友截图](docs/screenshots/friends-zh.webp)

## 环境要求

- Steam 桌面客户端（已实机验证：Windows）
- [Millennium](https://steambrew.app/) **v3.4.0+**（已实机验证：v3.7.0）

## 安装与卸载

### 手动安装（推荐）

1. 先安装 [Millennium](https://steambrew.app/) **v3.4.0+**，再前往 [最新 Release 页面](https://github.com/verg1l0/clean-feed/releases/latest) 下载带版本号的 `clean-feed.star`，放入：
   ```text
   <Steam安装目录>\millennium\plugins\clean-feed.star
   ```
2. 重启 Steam，在 **Steam → Millennium → Plugins** 中启用 **Clean Feed**。

### 一键安装 / 更新脚本（可选，Windows PowerShell）

如果希望自动完成安装，可使用明文脚本 [scripts/install.ps1](scripts/install.ps1)：它会自动下载最新 Release 的 `clean-feed.star`、在 `millennium\config\config.json` 中启用插件，并在未安装 Millennium 时经确认启动官方 `MillenniumInstaller-Windows.exe`（运行前建议先审阅脚本内容）：

```powershell
irm https://raw.githubusercontent.com/verg1l0/clean-feed/main/scripts/install.ps1 | iex
```

再次运行同一命令即可一键更新；若手头已有 `clean-feed.star`，将它与 `install.ps1` 放在同一目录运行即可离线安装。

### 卸载

直接手动删除 `<Steam安装目录>\millennium\plugins\clean-feed.star` 并重启 Steam；或在 PowerShell 中运行 [scripts/uninstall.ps1](scripts/uninstall.ps1)（不触碰其他插件与配置，最后可按需选择是否启动 Millennium 官方卸载程序）：

```powershell
irm https://raw.githubusercontent.com/verg1l0/clean-feed/main/scripts/uninstall.ps1 | iex
```

## 开发与源码构建

前置工具：[Bun](https://bun.sh/) v1.0+

```bash
# 安装依赖
bun install

# 类型检查与单元测试
bun run typecheck
bun test

# 独立打包输出到 ./dist（不依赖本机安装 Steam）
bun run build:dist

# 编译并自动部署到本地 Steam Millennium 插件目录
bun run build

# 开发模式监听自动重编
bun run dev
```

## 项目结构

```text
├── millennium.toml                 # Millennium v3 Starlight 插件清单
├── package.json                    # 构建脚本与依赖
├── tsconfig.json                   # TypeScript 配置
├── THIRD_PARTY_LICENSES.md         # 第三方许可声明（opencc-js / opencc-data）
├── frontend/
│   ├── index.tsx                   # 插件入口、窗口生命周期与设置注册
│   ├── types.ts                    # 数据模型与设置类型定义
│   ├── i18n.ts                     # Steam 语种映射、日期格式化与语言查找
│   ├── locales/                    # 按语言拆分的界面词条（内置 10 种主流语言，欢迎 PR 扩展）
│   ├── settings.ts                 # 插件设置持久化与订阅
│   ├── steam/
│   │   ├── context.ts              # Steam 窗口发现与原生事件浮层工具
│   │   ├── fiberAnchor.ts          # React Fiber 遍历与动态区锚点定位
│   │   ├── eventsApi.ts            # 官方公告 API 客户端、分页、LRU 缓存与筛选
│   │   ├── autoLoadPolicy.ts       # 官方动态分页加载策略
│   │   ├── friendsActivity.ts      # 好友动态事件分类与 DOM 过滤
│   │   ├── useFriendsActivity.ts   # 好友动态状态、筛选与历史加载 Hook
│   │   └── chineseConvert.ts       # 懒加载 OpenCC 繁简转换与 BBCode 保护
│   ├── components/
│   │   ├── OfficialFeed.tsx        # 官方 / 好友双标签主视图
│   │   ├── EventCard.tsx           # 官方动态卡片与搜索高亮
│   │   ├── EventDetailModal.tsx    # 内置库内阅读浮层
│   │   └── PluginSettings.tsx      # Millennium 插件设置页
│   ├── styles/
│   │   └── feedStyles.ts           # 注入到库窗口的作用域样式
│   └── vendor/
│       └── opencc/                 # 内置 opencc-js@1.4.2 转换核心与繁简词典（MIT / Apache-2.0）
├── scripts/
│   ├── install.ps1                 # Windows PowerShell 一键安装与更新脚本
│   └── uninstall.ps1               # Windows PowerShell 卸载脚本
└── tests/
    └── core.test.ts                # 筛选分类、多语言、OpenCC、设置与加载策略单元测试
```

## 许可证

源码采用 [MIT](LICENSE) 协议；随 `.star` 安装包一同分发的第三方依赖与词典数据许可说明见 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。
