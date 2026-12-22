# 小智协同

[打开工作台](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/workbench) · [项目案例与操作路线](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/case.html) · [GitHub 仓库](https://github.com/qq18380389890-glitch/xiaozhi-collab) · [下载离线版](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/downloads/xiaozhi-offline.zip) · [设计与接口说明](docs/architecture.md) · [187 张设计稿的操作索引](docs/interaction-matrix.md)

小智协同是「小智生态」中的企业项目管理工具。团队把线下约定的管线保存成阶段和职能节点，再把节点下发为带有负责人、排期和验收要求的任务。成员从工作台处理待办，项目负责人从版本和排期跟进交付。

![工作台的个人待办和分组任务](docs/screens/home.jpg)

## 先试三个操作

1. [审核工单 T32931](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/workbench?id=T32931)。点击「通过」，确认下一位负责人，填入 2.5 小时并提交。任务从「UI 验收」进入「发布就绪」，进度由 25% 变为 50%，总工时由 7 变为 9.5。选择「不通过」需要说明退回原因。
2. [打开高优先级视图](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?sub=critical)。全选两条 P0 任务，点「批量变更」，依次添加优先级 P1 和所属版本「用户反馈跟进」，填写变更原因。两条任务中有一条已在目标版本，因此预览显示「2 项，共 3 处」。可取消预览保留原数据。
3. [从管线下发任务](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/pipelines?sub=R10697)。点击「交互走查」并下发，查看任务来源与工时。回到[人力排期](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/schedule)可按负责人检查时间重叠。

以上链接进入独立的案例空间，保留[默认空间](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/#/workbench)中已有的修改。两个空间可在「帮助」中切换。操作示例以初始数据为准。可在新的隐私窗口体验。当前浏览器的「帮助 → 重置演示数据」会清除该演示空间的修改和本机附件。用 **Ctrl / ⌘ + K** 搜索，**Alt + N** 新建。请使用虚构数据及示例文件。

## 设计与实现范围

原项目的工作范围是 UX/UI 设计。公开演示以该项目的设计稿为基础，使用 Codex 辅助实现 React 与 TypeScript 应用、示例接口和测试。工作台、管线、任务、缺陷、版本、人力、设置七个模块均可操作。针对高密度表格补充了移动视图、保存冲突处理和本机演示模式。可查看[素材说明](docs/credits.md)。

| 场景       | 设计决策及代码                                                                                                              | 可检查结果                                   |
| ---------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| 审核与退回 | [详情](src/features/Detail.tsx)、[流程图](src/components/Workflow.tsx)和[确认框](src/features/ActionDialog.tsx)共享当前工单 | 交接前看到下一位负责人，退回保留已填工时     |
| 任务与缺陷 | [表格](src/components/Grid.tsx)、[条件筛选](src/features/Filters.tsx)、[批量变更](src/features/ChangeMatrix.tsx)组合复用    | 保存视图、分组展示子任务、预览变更、导出 CSV |
| 管线与排期 | [管线编排](src/features/pipeline/Blueprint.tsx)与[排期](src/features/Schedule.tsx)通过同一任务编号关联                      | 下发防重、拖动改期、重叠工时提示             |
| 版本交付   | [版本](src/features/Versions.tsx)从事项计算状态分布                                                                         | 独立控制移入、移出，封版保留当时的统计       |
| 团队配置   | [设置](src/features/Settings.tsx)管理成员、字段和模版                                                                       | 校验重名、成员移除限制和必填字段             |

![流程节点、承接人和工单详情](docs/screens/detail.jpg)

## 交互细节

| 试用入口                                                                                            | 可以验证的行为                                                         | 代码                                                                             |
| --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [人力 · 状态](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/schedule)              | 打开后用方向键切换高亮项，回车筛选，Esc 取消。人员多选与时间范围可组合 | [选择器](src/components/Picker.tsx) · [日历](src/components/Dates.tsx)           |
| [任务集 T101365](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101365) | 打开「子任务」查看依赖图。5 条子任务中已完成 2 条，进度 40%。解绑未完成的独立任务 T101362 后，进度按 2/4 更新至 50% | [依赖关系](src/components/Network.tsx) · [进度汇总](src/domain/taskTree.ts) |
| [任务集编排](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=任务模版管理) | 编辑「任务集」的第三步，检查引用、继承和删除确认。窗口较矮时可展开依赖图。退出时可放弃修改或暂存草稿 | [编排表格](src/components/ChildPlanEditor.tsx) · [字段校验](src/domain/tasks.ts) |
| [并行工单 T101360](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101360) | 流程图和列表切换，检查多个审核节点汇合前的依赖                         | [依赖图](src/components/Network.tsx) · [流转规则](src/domain/workflow.ts)        |
| [待启动任务 T32932](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T32932) | 编辑工作流程，打开任务输出汇总。更改字段顺序，检查下游引用和删除提示   | [任务输出](src/features/TaskOutputs.tsx) · [引用规则](src/domain/workOutputs.ts) |
| [缺陷集 B100337](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/bugs?id=B100337)    | 复核反馈，确认建单，跟进修复及回归结果                                 | [审核表](src/features/ReviewTable.tsx) · [缺陷规则](src/domain/defects.ts)       |

![人力排期、实际运行时间与状态下拉](docs/screens/schedule-filter.jpg)

## 在本机运行

推荐 Node.js 24 与 npm。在项目根目录执行以下命令。

```sh
npm ci
npm run dev
```

打开 Vite 输出的本机地址。开发服务在同一端口提供 `/api`，首次运行自动在 `.local/demo.sqlite` 建立本地数据库。无需企业账号、密钥或外部数据库。

| 命令                                 | 用途                                                  |
| ------------------------------------ | ----------------------------------------------------- |
| `npm run verify`                     | 执行 ESLint、Vitest、严格类型检查、生产构建及站点测试 |
| `npm run build` 与 `npm run preview` | 构建普通版本，在本机预览生产前端和 SQLite 接口        |
| `npm run build:offline`              | 生成可直接打开的 `dist/offline/xiaozhi.html`          |
| `npm run build:showcase`             | 生成带案例页、源码和离线包下载入口的公开展示版        |
| `npm run test:sites`                 | 构建后检查静态资源、路由回退与部署所需文件            |

部署展示版前请复核 [公开文件清单](scripts/showcase-files.json)。普通构建不打包源码。前端产物在 `dist/client`，站点 Worker 在 `dist/server/index.js`。仅部署静态文件时请使用离线版或在地址中明确指定 `?mode=local#/workbench`。

## 数据与边界

- 在线演示按浏览器生成随机会话，修改由 HTTP 接口保存，最后一次写入 14 天后过期。不同浏览器各自体验。清除站点数据会丢失当前会话。
- 文件内容只保存在浏览器 IndexedDB。在线接口会保存文件名、大小、类型和本机引用。请勿填入机密、个人资料或真实项目文件。
- 演示使用固定示例身份和虚构团队。权限页面用于配置预览，提醒保存在站内。未接入企业登录、实时多人协作、外部消息系统或内部生产数据。
- 公开代码不含原始设计画板、内部人员名单、邀请链接、数据库和部署凭据。

更多实现细节见 [架构、交互规则与验收](docs/architecture.md)。
