# Clean Feed

[English](README.md) | 简体中文

一个用于 **Steam Millennium (v3.4+)** 的桌面端插件：将 Steam 游戏库详情页中混杂着官方公告与好友截图、成就、状态的原生动态流，**原地拆分为两个独立标签页**——可搜索筛选的 **官方动态** 与防剧透分类的 **好友动态**。

![Clean Feed 在 Steam 游戏库中的关键词搜索高亮与分类筛选](docs/screenshots/search-zh.webp)

## 解决什么问题

Steam 游戏详情页默认把官方更新公告和好友成就、截图、评测、状态全搅在一起，既不能搜索或按分类/时间筛选，也缺少防好友剧透的缓冲。Clean Feed 在游戏详情页左栏将官方公告与好友动态清晰分流，且作为独立插件运行，不占用主题位，可与任意 Steam 皮肤共存。

## 主要特性

- **纯净官方动态流（默认视图）**：打开任何游戏详情页第一眼都停留在干净的官方公告流；默认同时隐藏顶部「精选」大卡（可在插件设置里随时恢复）。
- **搜索与多维筛选（官方动态）**：
  - 实时多关键词搜索（兼容全角/半角），自动截取正文命中词前后的上下文摘要并高亮；
  - 5 大分类（重大更新 / 常规更新 / 新闻公告 / 游戏活动 / 折扣与直播），自动把部分被厂商误发在「新闻」里的补丁与更新日志归回常规更新；
  - 时间筛选（近 7/30/90/365 天及按年份），配合统一的视口驱动自动加载与防空刷上限，浏览、切分类、筛选与搜索无缝衔接。
- **防剧透好友动态标签页**：
  - 基于 Steam 后台预加载缓存秒开，100% 保留原生社交互动能力（发布状态、点赞、评论、看大图）；
  - 绘制前自动剔除重复的官方公告与空日期分组（零闪烁），向下滚动时自动接力加载更早记录（自动止于 1 年内或无新好友动态）；
  - 5 大分类按剧透风险由低到高排列（`游戏与卡牌` / `成就` / `截图与视频` / `评测与状态` / `全部`），默认落在最安全的 `游戏与卡牌`（可在插件设置中自由切换默认分类），误触也不会被未打码的截图、评测或剧情成就剧透；
  - 可在插件设置中一键关闭「好友动态」标签页，切回 100% 纯官方单栏模式。
- **不离开「库」的详情体验**：
  - 默认呼出 Steam 库原生事件详情浮层（按 `Esc` 或点 `×` 立即回到原滚动位置与筛选条件），并稳定老帖滚动锚点，避免上方新帖大图延迟加载把页面顶偏；
  - 也可在设置中切换为插件内置阅读浮层（支持按当前筛选结果上下翻篇，并可一键跳转 Steam 新闻中心）。
- **多语言公告匹配与繁简自动转换**：
  - 自动跟随 Steam 客户端全部 32 种语言，支持智能语言回退（`简中 → 繁中 → 英文` / `繁中 → 简中 → 英文` / `当前语言 → 英文`）；
  - 在中文 Steam 环境下提供纯字形词组级繁简自动转换（保留游戏专有名词与 BBCode 媒体/链接），并同步注入 Steam 原生详情浮层，点进详情不再回退英文；
  - 插件界面提供简体中文、繁体中文与英文三语（非中文环境默认显示英文）。
- **抗 Steam 前端更新**：通过 React Fiber 结构定位动态区块，不依赖易碎的混淆 CSS 类名。

![Clean Feed 分类筛选、时间范围菜单与中英文自动回退](docs/screenshots/events-zh.webp)

## 环境要求

- Steam 桌面客户端（已实机验证：Windows 稳定版与 Beta 版）
- [Millennium](https://steambrew.app/) **v3.4.0+**（已实机验证：v3.7.0）

## 安装与使用

1. 前往 [最新 Release 页面](https://github.com/verg1l0/clean-feed/releases/latest) 下载 `clean-feed.star`，放入 Steam 的 Millennium 插件目录：
   ```text
   <Steam安装目录>\millennium\plugins\clean-feed.star
   ```
2. 重启 Steam，在 **Steam → Millennium → Plugins** 中启用 **Clean Feed**。

## 开发与源码构建

前置工具：[Bun](https://bun.sh/) v1.0+

```bash
# 安装依赖
bun install

# 类型检查与单元测试
bun run typecheck
bun test

# 独立打包输出到 ./dist（不依赖本机安装 Steam，适合 CI 与干净环境复现）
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
├── tsconfig.json                   # TypeScript 严格配置
├── THIRD_PARTY_LICENSES.md         # 第三方许可声明（opencc-js / opencc-data）
├── frontend/
│   ├── index.tsx                   # 插件入口、窗口监听与生命周期管理
│   ├── types.ts                    # 数据模型与设置类型定义
│   ├── i18n.ts                     # 简中 / 繁中 / 英文界面文案与 Steam 全语种映射
│   ├── settings.ts                 # 插件设置持久化与订阅
│   ├── steam/
│   │   ├── context.ts              # Steam 窗口发现、原生浮层呼出与滚动稳定器
│   │   ├── fiberAnchor.ts          # React Fiber 遍历、双缓冲现行树解析与动态区定位
│   │   ├── eventsApi.ts            # 官方活动拉取、翻页、LRU 缓存与筛选
│   │   ├── autoLoadPolicy.ts       # 官方动态统一视口与防空刷预算自动加载状态机
│   │   ├── friendsActivity.ts      # 好友动态事件分类、Fiber 过滤与 Store 工具
│   │   ├── useFriendsActivity.ts   # 好友动态生命周期、绘制前防闪烁过滤与滚动加载
│   │   └── chineseConvert.ts       # 懒加载 OpenCC 纯字形繁简转换与 BBCode 保护
│   ├── components/
│   │   ├── OfficialFeed.tsx        # 官方 / 好友双标签主组件
│   │   ├── EventCard.tsx           # 单条官方动态卡片与上下文高亮
│   │   ├── EventDetailModal.tsx    # 内置库内阅读浮层（备选/兜底）
│   │   └── PluginSettings.tsx      # Millennium 插件设置页
│   ├── styles/
│   │   └── feedStyles.ts           # 注入到库窗口的作用域样式
│   └── types/
│       └── opencc.d.ts             # opencc-js 子路径类型声明
└── tests/
    └── core.test.ts                # 官方/好友分类、多语言、OpenCC、设置与自动加载单元测试
```

## 许可证

源码采用 [MIT](LICENSE) 协议；随 `.star` 安装包一同分发的第三方依赖与词典数据许可说明见 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。
