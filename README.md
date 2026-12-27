# dsh-sidebar-browser-suite

DSH（DeepSeek Harness）右侧栏浏览器套件，作为一个外部插件包安装，不修改 DSH 安装包与源码。

解决两件事：

1. **浏览器历史记录**：右侧栏的浏览器在重启 DSH、切换到别的会话之后，仍然能看到访问过的地址并一键重开。
2. **页面预览**：最近打开的磁贴显示真实网页缩略图（浏览时自动截屏 + 宿主无头补拍），不再只是图标。
3. **Markdown 目录**：打开 `.md` 文件时，正文左侧给出按标题层级生成的目录，点击即跳转到对应标题。

## 它提供什么

| 能力 | 位置 | 说明 |
| --- | --- | --- |
| 浏览器标签 | 右侧栏 `browser` 类型 | 在保留原浏览器工具栏的基础上记录每一次导航 |
| 起始页 | 浏览器标签的空标签页 | 一个搜索框（既筛历史也接受网址）、文件/浏览器/历史三个入口、最近打开的磁贴 |
| 新标签页 | 右侧栏的引导页（点「+」看到的页面） | 顶部一个输入框（网址 / 文件路径 / 筛选词），下面一行 1–3 个入口（按面板宽度自适应），再下面是最近打开的磁贴 |
| 历史记录页 | 右侧栏 `browser-history` 类型 | 全文搜索、复制地址、在新标签重开、单条删除、清空，左上角「返回开始页」一键回到新标签页 |
| Markdown 目录视图 | 文档预览的 `md` / `markdown` 渲染器 | 目录 + 滚动高亮 + 点击跳转，宽栏左侧常驻、窄栏自动收成顶部抽屉 |

历史记录存在 `$DSH_HOME/sidebar-suite/browser-history.json`（默认 `~/.dsh/sidebar-suite/browser-history.json`），由 Host 半写入，因此与使用哪个浏览器窗口无关。

最近打开的磁贴会尽量显示每个页面的**真实网页预览**（页面顶部的 480×300 缩略图），而不是只有站点图标：桌面端浏览器加载页面约 1.5 秒后自动截屏并随历史一并记录；没截到的 http(s) 页面，起始页/新标签页加载时会请宿主用本机已有的 Edge/Chrome（无头模式，不下载任何东西）后台补拍，拍好自动刷新；两者都不可用时回退到 favicon → `<域名>/favicon.ico` → 域名首字母，图标加载失败也会自动换成字母，不会出现裂图。预览只保留最近 80 条、7 天后自动重拍，历史文件不会无限膨胀。

## 边界

- 目录视图自带一个精简渲染器：支持标题、段落、列表与任务项、表格、引用、代码块、分隔线、行内格式、图片、Frontmatter；**不支持**数学公式、代码高亮、脚注。
- 内置的 Markdown 渲染器仍然可选：文档预览右上角的渲染器菜单里可以切回去，两者可以并存。
- 浏览器标签以 `priority: 'extension'` 覆盖内置 `browser` 类型，目的是让导航能被记录；内置浏览器依然在同一菜单里可选。
- 「打开文件」走路径输入而不是系统文件对话框：DSH 的 public API 只提供目录选择（`uiWorkspace.pickDirectory`），没有文件选择，这里不臆造接口。路径支持绝对路径与相对于会话工作区的路径。
- 新标签页接管的是 DSH 引导页的链式槽位（`sidebar.right.tab.guide`），入口列表来自运行中的标签注册表，因此以后新装的标签类型会自动出现在这里；接管后不再显示内置引导页的固定/固定排序，内置页通过卸载本插件即可恢复。

## 开发

```bash
# 重新生成 client.js（源码在 src/client，产物是仓库根的 client.js）
node scripts/build-client.mjs

# 运行测试（Host 存储、地址策略、Markdown 解析、客户端注册冒烟）
bun test
```

- `index.js`：Host 半，注册 `/dsh-sidebar-browser-suite/history` 路由（含页面预览的记录与后台补拍）。
- `thumbnailer.js`：Host 半的无头截屏服务，复用本机 Edge/Chrome，按需启动、空闲自动退出。
- `src/client`：客户端半，`src/client/index.js` 是入口，构建脚本把 React 留作外部依赖并包成 `window.__ModuleLoader__.load(...)`。
- `src/shared`：宿主与客户端共用的纯函数（地址解析、Markdown 解析、时间分桶、资源地址）。
- `cordis.patch.yml`：把插件行插入 profile。

修改 `src/client` 之后必须先跑构建；`client.js` 是安装与运行的实际入口。

## 安装 / 卸载

通过 DSH 的插件管理安装本 bundle：`dsh-sidebar-browser-suite`（npm）或 `github:ikunops/dsh-sidebar-browser-suite`；本地开发也可以 `link:` 方式直接链接本目录（改动即时生效于同一 profile 的所有会话）。停用 bundle 会一次性撤掉两个标签类型、两个面板、标题组件与 Markdown 渲染器；历史记录文件本身保留（数据目录沿用旧名 `sidebar-suite`，升级不丢历史）。

## License

Dual-licensed, pick one:

- **AGPL-3.0-only** — free, if you keep the source open, including when you serve
  a modified version over a network. Full text in [`LICENSE`](LICENSE).
- **Commercial license** — paid, if you want to keep your changes closed. See
  [`COMMERCIAL.md`](COMMERCIAL.md).

Commercial-license contact: **308492886@qq.com**, or open an issue titled
`commercial license` in this repository.

Copyright (c) 2026 ikunops.
