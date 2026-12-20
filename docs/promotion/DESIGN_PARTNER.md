# 设计伙伴计划（Design Partner Program）

> **首批招募 1–3 个真实项目团队**：用 Pro React Admin 落地一个内部管理工具或业务工作区，我们提供架构评审与接入协助，换取真实场景反馈、问题清单与（可选）公开案例。

本项目定位为**面向企业团队的可插拔 React 前端底座**，目前是早期参考实现，尚无公开生产企业客户案例。我们不把未验证的能力包装成“生产级已大规模使用”；设计伙伴计划就是用真实项目补齐证据和边界的过程。更多事实与边界见[工程事实与基准](./ENGINEERING_FACTS.md)。

## 适合谁

- 正在规划或重构一个 React 内部系统（运营后台、客户/销售工作区、审批与权限管理、企业门户等）。
- 团队规模约 3–30 人，有至少 1 名能持续投入 2–4 周的前端/全栈负责人。
- 关心权限、审计、多项目复用、微前端或双构建迁移，而不仅是“先有一套页面看看”。
- 愿意提供脱敏后的真实约束与反馈，帮助把底座打磨到可用。

**暂不适合**：只需要一次性静态页面、要求立即提供商业 SLA/等保认证、或不愿投入工程对接时间的团队。

## 你能获得

- 一次 **60–90 分钟**架构诊断：根据现有系统、权限模型、构建与部署方式给出接入建议。
- 基于仓库脚手架生成独立项目，并协助完成第一阶段的工程接入：路由/权限策略、数据边界、组件库与 Storybook、Vite/Webpack 选择、CI 门禁与部署路径。
- 在 2–4 周内与我们一起落地**一个真实业务模块**（例如列表/表单/审批流/客户工作区），把它作为可运行、可测试的参考。
- 直接的反馈通道：影响接入的 bug、文档阻塞与模块契约问题优先处理。
- 公开案例（经你确认后才发布，可匿名或仅提供行业与规模描述），以及设计伙伴署名/链接（可选）。

## 我们需要你

- 提供 1–3 次 30 分钟访谈，说明当前架构、约束与目标，不要求提供敏感数据。
- 在 2–4 周内实际落地一个小模块，并在真实开发流程里使用仓库的脚手架、门禁与组件库。
- 记录让你卡住的具体问题：命令、页面、复现步骤、期望结果与环境信息（不要提供凭据或真实客户数据）。
- 项目结束后给一份结构化反馈：哪些边界成立、哪些约定不合理、下一阶段最需要什么。

## 建议协作节奏

| 阶段          | 周期      | 交付                                                             |
| ------------- | --------- | ---------------------------------------------------------------- |
| 0. 诊断       | 第 1 周   | 架构评审记录、接入范围与风险清单、成功标准                       |
| 1. 起步       | 第 1–2 周 | `project:create` 独立项目、本地 API/演示环境、首个页面或模块骨架 |
| 2. 真实模块   | 第 2–3 周 | 一个真实业务模块：页面、数据 Provider/API 边界、权限策略与测试   |
| 3. 门禁与交付 | 第 3–4 周 | 接入 `ci:quality` 相关检查、构建/部署方案与问题修复              |
| 4. 复盘       | 第 4 周   | 反馈报告、公开案例草稿（可选）与后续 Roadmap 建议                |

## 边界与约定

- 这是一个**免费、限额的早期设计伙伴计划**，不是生产 SaaS 支持合同，不承诺 SLA、固定交付日期或代做全部业务开发。
- 默认使用 MIT 开源许可；你可以保留自己的业务代码与数据，公开内容发布前会征得确认。
- 企业 API/SQLite 是参考实现，真实上线需要你的团队完成身份、数据库、密钥、HTTPS/CORS 与运维配置；详见[企业资源指南](../operations/ENTERPRISE.md)。
- 请勿在访谈、Issue 或录屏中提交密钥、真实客户资料或生产数据；需脱敏后再交流。
- 如果计划不适合你，我们也会直接说明，并尽量给出替代建议。

## 如何申请

在 GitHub 新建 Issue，标题以 `[Design Partner]` 开头：

<https://github.com/wkylin/pro-react-admin/issues/new>

请尽量包含以下信息（不要写入敏感凭据）：

```text
团队/角色：
计划搭建或重构的系统：
当前技术栈与规模：
最关心的 2–3 个约束（权限/审计/多项目/微前端/部署……）：
期望时间窗口：
可以公开的案例形式（实名 / 匿名 / 不公开）：
联系方式（可选）：
```

也可先自行体验公开只读预览与 [3 分钟演示脚本](./DEMO_SCRIPT_3MIN.md)，再判断是否值得合作。

## English summary

We are looking for **1–3 design partners** with real internal-tool projects. In exchange for candid, concrete feedback and a real module landed in 2–4 weeks, we provide a free architecture review, starter setup, hands-on guidance for one business module, and prioritized issue support. This is an early, limited design-partner program — not a commercial SLA or production support contract. See [Engineering Facts & Benchmarks](./ENGINEERING_FACTS.md) for verified scope and limitations, and open a GitHub issue titled `[Design Partner]` to apply.
