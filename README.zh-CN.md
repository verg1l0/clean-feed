# Clean Feed

[English](README.md) | 简体中文

一个用于 **Steam Millennium (v3.4+)** 的桌面端插件：将 Steam 游戏库详情页中混杂着好友截图、成就、状态的原生动态流，**原地替换**为干净、可搜索、可筛选的纯官方动态流。

## 解决什么问题

Steam 游戏详情页默认把官方更新公告和好友成就、截图、状态全混在一起，而且不支持搜索和分类/时间筛选。本插件直接在左栏原位替换为纯官方动态流——不改动顶部标签栏，也不占用 Millennium 主题位，可与任意 Steam 皮肤共存。

## 主要特性

- **原地纯官方动态流**：隐藏 Steam 原生混合动态流并在原位渲染官方公告；默认同时隐藏顶部「精选」大卡（可在插件设置里随时恢复）。
- **搜索与多维筛选**：
  - 实时多关键词搜索（兼容全角/半角），自动截取正文命中词前后的上下文摘要并高亮；
  - 5 大分类（重大更新 / 常规更新 / 新闻公告 / 游戏活动 / 折扣与直播），结合 Steam `patchnotes` 标签、`build_id` 与保守标题规则自动把部分误发在「新闻」里的补丁日志归回常规更新；
  - 时间筛选（近 7/30/90/365 天及按年份），支持滚动自动加载，以及切换分类、选择更早时间或搜索零命中时的有上限自动补拉。
- **不离开「库」的详情返回体验**：
  - 默认呼出 Steam 库原生事件详情浮层（按 `Esc` 或点 `×` 立即回到原滚动位置与筛选条件），并修复了点开老帖子时因上方新帖大图延迟加载导致的滚动偏移问题；
  - 也可在设置中切换为插件内置阅读浮层（支持按当前筛选结果上下翻篇，并可一键跳转 Steam 新闻中心）。
- **原生多语言公告匹配与繁简自动转换**：
  - 自动跟随 Steam 客户端全部 32 种语言（`lang_list` 回退：`简中 → 繁中 → 英文` / `繁中 → 简中 → 英文` / `当前语言 → 英文`）；
  - 当厂商仅提供另一种中文时，自动通过 `opencc-js` 做纯字形词组级繁简转换（保留游戏专有名词与 BBCode 媒体/链接），并同步注入 Steam 原生详情浮层，点进详情不再回退英文；
  - 插件界面提供简体中文、繁体中文与英文三语（非中文环境默认显示英文）。
- **不依赖易碎的混淆 CSS 类名**：通过 React Fiber 语义节点定位 `activity` 与 `activityrollup` 区块，减少 Steam 客户端更新带来的破坏。

## 环境要求

- Steam 桌面客户端
- [Millennium](https://steambrew.app/) **v3.4.0+**（已实机验证：v3.7.0）

## 安装与使用

1. 将编译生成的 `clean-feed.star` 放入 Steam 的 Millennium 插件目录：
   ```text
   <Steam安装目录>\millennium\plugins\clean-feed.star
   ```
2. 重启 Steam，在 **Steam → Millennium → Plugins** 中启用 **Clean Feed**。
3. 如以前使用过旧版同名主题，请在 **Millennium → Themes** 中切回默认或其他主题，避免旧主题脚本冲突。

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
│   │   ├── fiberAnchor.ts          # 共享 React Fiber 遍历与动态区锚点定位
│   │   ├── eventsApi.ts            # 官方活动拉取、翻页、LRU 缓存与筛选
│   │   ├── autoLoadPolicy.ts       # 统一视口与防空刷预算自动加载状态机
│   │   └── chineseConvert.ts       # 懒加载 OpenCC 纯字形繁简转换与 BBCode 保护
│   ├── components/
│   │   ├── OfficialFeed.tsx        # 原地官方动态流主组件
│   │   ├── EventCard.tsx           # 单条官方动态卡片与上下文高亮
│   │   ├── EventDetailModal.tsx    # 内置库内阅读浮层（备选/兜底）
│   │   └── PluginSettings.tsx      # Millennium 插件设置页
│   ├── styles/
│   │   └── feedStyles.ts           # 注入到库窗口的作用域样式
│   └── types/
│       └── opencc.d.ts             # opencc-js 子路径类型声明
└── tests/
    └── core.test.ts                # 分类、多语言、OpenCC 与 LRU 缓存单元测试
```

## 许可证

源码采用 [MIT](LICENSE) 协议；随 `.star` 安装包一同分发的第三方依赖与词典数据许可说明见 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。
