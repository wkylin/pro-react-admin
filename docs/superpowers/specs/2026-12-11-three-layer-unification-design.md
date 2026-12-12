# 三层统一：架构、功能、展示

## 意图

现有功能都留下，按同一套规则收拢。上次只把企业入口收成组织管理，没有整理默认应用里仍然分散的页面、菜单和登记方式。使用者打开默认应用时，应能看出每一项属于架构、功能、展示中的哪一层；新增页面只能从这一条模块登记进入。

## 目标

- 默认应用的侧栏只有三个业务分组：架构、功能、展示。首页、个人资料、账号安全仍属于外壳，不塞进这三层。
- 现有 URL 保持不变。调整的是归属和登记，不是把用户书签改掉。
- 功能层的页面通过 `createModuleRegistry` 登记。展示层先改菜单归属，文件搬迁按组进行。
- 第一组落地是 AI：联网搜索、对话与提示词、ChatGPT 导图、聊天室写作跳转收成一个 AI 模块、一个侧栏入口。
- 企业入口继续只装配组织管理。不把展示页或 AI 模块装进去。

## 非目标

- 不删除页面、不合并 Webpack 与 Vite、不改 `wui-react` 的发布包。
- 不接入新的对话模型。对话与提示词仍是本地演示流；Tavily 仍走现有服务端代理。
- 不把聊天室的 XMPP 协议并进 AI 工作台。聊天室仍是独立功能页。
- 不在这一轮把图表、技术栈、阅读、电影等展示页从 `src/pages` 物理迁走。

## 反目标

- 只改文档或只改菜单文案，文件和登记方式不动。
- 再做一个与 AI 工作台并列的聊天入口。
- 为了看起来整齐而改掉权限码或已有 URL。

## 约束

- 模块契约仍是 `platform/modules` 的 v2。平台不能引用 features、pages、projects。
- 企业项目不能引用 `src/features/ai`、`src/features/pagePatterns`、`src/features/crm` 和展示页。`scripts/check-import-boundaries.mjs` 已挡住 pagePatterns、crm 和 `src/pages`。
- 路由策略里，企业文件只能是规范策略的子集，且同路径内容必须相同。展示页不要写入 `config/route-policy.enterprise.json`。
- 菜单测试 `src/platform/navigation/menu.test.ts` 锁着当前侧栏顺序，归属变更必须改这组断言。
- 浏览器用例按 URL 打开 `/#/ai-workbench` 和 `/#/ai-workbench?view=workspace`。这些地址要继续可用。

## 方案

考虑过只改菜单分组。那样侧栏会整齐，但 AI、图表和工程页仍从 `src/app/routing/routeRegistry.ts` 的 `mainRouteGroups` 直接挂上，和功能模块是两套登记。已放弃。

考虑过一次把 `src/pages` 全部搬进 `src/features`。范围会盖过路由、懒加载、别名和浏览器用例，第一轮无法核对。已放弃。

选定的做法：先定三层归属和一条登记规则，侧栏按三层重排；第一轮只把 AI 收成功能模块。其余展示页留在原文件，只改菜单父级，后续按组迁入模块。

## 三层归属

外壳，不进入三层：`/`、`/profile`、`/account/security`，以及登录、错误页。

架构：两份路由策略都增加「架构」菜单组，下面只有「控制面」一项。它使用一条新的共享路由，内容是三条规则：会话锁定租户、权限变更要另一人批准、写入和审计同一事务，并链到组织管理。组织管理的具体页面不放在这一组。企业首页可以继续带这三条说明；侧栏根改为首页、架构、功能、登录验证器。

`/administration` 的菜单父级在规范策略和企业策略里一起改成「功能」。同一路径的策略内容必须相同，所以企业侧栏不能再把组织管理平铺在根上。这是选定方案里「企业入口呈现架构和功能」的结果。展示页、通知、聊天室、页面模板和 AI 不写入企业策略。

功能：

| 现有入口 | 归属 |
| --- | --- |
| `/administration` 及其子页 | 功能 / 组织管理 |
| `/notifications` | 功能 / 通知 |
| `/patterns` 及其子页，含 CRM | 功能 / 业务页面模板 |
| `/chat` | 功能 / 聊天室 |
| `/ai-workbench`、`/chatgpt` | 功能 / AI，侧栏只留一个 AI |

展示：把现在的「组件与交互」「图表与可视化」「内容与媒体」「工程与技术」收成展示下面的四组。`/dashboard` 归入图表与可视化。`/examples/ai` 这个分组删除，因为 AI 改到功能层。页面本身仍从现有 `ui.routes`、`chart.routes`、`tech.routes`、`business.routes`、`nested.routes`、`zustand.routes` 注册，直到该组迁入模块。

## 第一轮：AI 模块

新建 `src/features/ai/`，把 `src/pages/aiWorkbench` 和 `src/pages/chatgpt` 移入该功能。对外仍导出原来的页面组件，路由路径仍是 `ai-workbench` 和 `chatgpt`。

`src/features/ai/module.ts` 按 v2 契约登记这两条路由，加入 `src/app/modules/default.ts`。从 `src/app/routing/modules/ui.routes.tsx` 删除这两条，避免登记两次。

侧栏只显示一个「AI」。工作台内部仍用现有两个视图：默认 Tavily，`?view=workspace` 为对话与提示词。ChatGPT 导图不再占侧栏项，从 AI 页内进入，直接访问 `/#/chatgpt` 仍然打开。

聊天室留在功能层，单独菜单项。`src/features/chatRoom` 补上 v2 模块并加入默认注册表，路由从 `ui.routes.tsx` 移除。写作工具仍只生成可复制提示词；「进入工作台」继续打开 `/ai-workbench?view=workspace`。

企业模块清单不增加 `ai` 或 `chatRoom`。

## 后续各组

展示四组按同样方式迁入各自的 feature 模块，每组单独核对菜单、直接 URL 和现有浏览器用例。架构层不再增加演示页。完成前，展示页允许暂时留在 `routeRegistry` 的路由组里，但菜单父级必须已经落在展示下。

## 留给实现时决定的事

- 控制面菜单项使用的具体路径，只要不占用已有业务 URL，并指向三条规则的说明。
- AI 页内进入 ChatGPT 导图的控件文案，沿用现有 i18n 键或增加成对的中英文键。
- 文件移动时，测试导入路径跟着改，不改断言含义。

## 核对

- 默认应用侧栏根上能看到架构、功能、展示；看不到与 AI 并列的第二个 AI 菜单。
- `/#/ai-workbench`、`/#/ai-workbench?view=workspace`、`/#/chatgpt`、`/#/chat` 仍打开原来的能力。
- 企业入口侧栏根是首页、架构、功能、登录验证器。组织管理在功能下面，不再平铺在根上。打开 `/#/ai-workbench` 落到未找到。
- `check:import-boundaries`、`check:route-contract`、菜单单测，以及现有 `ai-tools`、`tavily-playground`、`content-scroll` 用例的路径不断。
