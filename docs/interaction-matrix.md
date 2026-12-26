# 小智协同 · 交互操作索引

[项目说明](../README.md) · [交互案例](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/case.html) · [实现与验收](architecture.md) · [脱敏运行截图](screens/)

序号沿用本次整理的 187 张设计画板顺序。每行链接打开相应的业务页面，弹窗、悬停、错误提示和空状态按照右侧步骤触发。相邻的 UI、UX 标注和不同分辨率共用同一套实现。设计批注、示意光标和同时列出的多个互斥状态不会作为页面内容展示。

链接打开独立案例空间，与默认空间分别保存。需要初始状态时，建议新开隐私窗口。「帮助 → 重置演示数据」会清除当前空间的修改。流程推进后，待办、日期和统计会随之变化。仅为查看交互时，可在保存前取消。

**优先体验** [状态筛选](screens/schedule-filter.jpg) · [批量变更](screens/matrix.jpg) · [附件预览入口](screens/comment.jpg) · [任务集编排](screens/task-set.jpg) · [输出与引用](screens/flow.jpg)

## 工作台

| 画板序号 | 演示入口 | 操作与观察 |
| --- | --- | --- |
| 001 | [全部办结](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/workbench) | 处理完当前待办，查看完成插画。单类无结果可用搜索触发。 |
| 002–004 | [我关注的](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/workbench) | 依次选择任务、管线实例、缺陷。关注一项再返回，对比列表。 |
| 005–007 | [我的待办](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/workbench) | 在任务和全部待办之间切换，折叠分组，悬停提示，点标题进入详情。 |
| 008–010 | [待办分类](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/workbench) | 切到反馈、管线实例、缺陷，查看对应字段和可执行动作。 |
| 011–012 | [我的排期](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/workbench) | 切换时间粒度，定位今天，勾选实际运行时间。个人页固定当前成员。 |
| 013–015 | [我负责的](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/workbench) | 在任务、管线实例和缺陷之间切换，检查不同参与角色的事项。 |

## 管线与工作流

| 画板序号 | 演示入口 | 操作与观察 |
| --- | --- | --- |
| 016 | [管线模板](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=管线模版管理) | 编辑已有模板，进入「02 管线编辑」，查看阶段、职能和节点的交叉布局。 |
| 017–018 | [二次编辑](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T32932) | 编辑工作流程，选节点、拖动连线、查看配置与非法连接反馈。可取消退出。 |
| 019–020 | [关联内容](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/pipelines?sub=R10702) | 在实例详情中切换关联缺陷和动态，打开关联记录。 |
| 021–022 | [发起需求](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/pipelines) | 新建管线实例，选择模板、日期和对接人。在 1060 与 1920 像素下对照表单和预览。 |
| 023–024 | [基础信息](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=管线模版管理) | 新建或编辑管线模板，打开所属分类，选择文件夹。尝试留空后发布。 |
| 025 | [实例概要](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/pipelines?sub=R10702) | 切换实例、阶段和任务，观察上方选中节点与下方摘要的关联。 |
| 026 | [实例范围切换](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/pipelines?sub=R10702) | 在左侧的「未完成实例」与「所有实例」之间切换，比较悬停和选中状态。 |
| 027 | [查看模板](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/pipelines?sub=R10702) | 悬停左上方的查看模板图标，点击进入模板预览，再返回管线实例。 |
| 028 | [实例与模板标题](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/pipelines?sub=R10702) | 选择实例，悬停查看完整标题或切换到模板预览，检查标题和进度的排列。 |
| 029–030 | [实例任务与模板](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/pipelines?sub=R10702&v=T101368) | 查看已下发任务的进度和来源，切换模板预览。另可打开 [R10697](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/pipelines?sub=R10697) 下发「交互走查」。 |
| 031–033 | [编排初始状态](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=管线模版管理) | 进入新模板的编排页，新增阶段、职能，悬停空格或任务条查看编辑入口。 |
| 034–037 | [阶段和职能](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=管线模版管理) | 尝试删除阶段、自动消除多余天数或删除职能，检查确认信息后取消。 |
| 038–041 | [编辑中的保护](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=管线模版管理) | 在「小智任务管线」进入管线编辑，打开「联调验收」阶段的「UI 验收」，查看 5 个输入、并行工作流与 3 项输出。尝试排序引用、调整输出和放弃修改。 |
| 042–045 | [任务配置](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=管线模版管理) | 编辑任务时长和内容，添加上游引用，设置超出阶段的结束日，查看自动延长提示。 |
| 046–050 | [职能与阶段节点](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=管线模版管理) | 选择职能、阶段或阶段节点，检查右侧面板、悬停按钮、必填项和未填写状态。 |
| 051 | [空白实例区](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/pipelines) | 新建并发布一个模板后，在管线页选择这条还没有实例的管线，查看左侧选取提示。 |

## 任务与工单

| 画板序号 | 演示入口 | 操作与观察 |
| --- | --- | --- |
| 052–053 | [任务列表](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks) | 在「未完成」中找到管线 R10702。收起管线，再展开下发的 T101368 及其工单。切换排序、悬停编辑，点击名称打开详情。分组行不计入全选。 |
| 054 | [补录必填项](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101367) | 在初始数据中尝试通过，按弹窗要求补齐验收字段。另可验证未填时的限制。 |
| 055–056 | [工单列表](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks) | 切换浏览模式到工单列表，查看所属任务与工单负责人，调整列顺序。 |
| 057–058 | [批量提醒](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?sub=critical) | 全选、批量提醒，修改提醒内容和对象，移除预览项。仅写入演示空间。 |
| 059 | [甘特图](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks) | 从「任务列表」切到「甘特图」。展开管线 R10702、任务 T101368 的工单，检查下发任务汇总条。单击色条进入详情，拖动或用方向键微调排期。 |
| 060 | [操作日志](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T32931) | 切换动态分类与操作人，查看时间与变更记录。 |
| 061–062 | [任务集](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101365) | 打开子任务，查看两条分支汇合后的联调节点、独立任务提示和汇总进度。新建待启动的任务集后，点击启动查看确认提示。 |
| 063–066 | [全屏与评论](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T32931) | 全屏打开全部动态或评论留言，预览图片和清单，试用回复与提及。筛选无匹配记录观察空态。 |
| 067 | [关联选择](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101360) | 从关联任务或关联缺陷进入选择弹窗，筛选并检查已关联项。 |
| 068 | [表格单元格](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks) | 在名称、负责人、优先级和版本列上悬停，点图标编辑，按 Esc 取消。通过「自定义列」勾选描述和关注人，检查富文本、勾选和失焦保存。拖动普通列的右边界调整宽度，双击还原。可在[字段管理](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=字段管理)添加人员多选或多选字段，再到表头勾选，验证窄列标签和展开编辑。 |
| 069–070 | [描述与附件](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks) | 新建任务，使用文本工具栏，选择示例文件，尝试重复添加、预览和移除。 |
| 071–072 | [新建任务集](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks) | 选择任务集，调整子任务、前置依赖及继承信息。移除全部子项后可重新添加。 |
| 073–075 | [新建标准任务](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks) | 从新建任务的类型选择页进入标准任务，设置负责人和工时。检查窄屏、宽屏与必填反馈。 |
| 076 | [美术资产任务](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks) | 切换到美术资产任务，对照执行与审核节点的工时、排期。 |
| 077–078 | [标准任务详情](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101360) | 查看四个并行节点的进度和合流条件，切换节点、缩放或放大流程。 |
| 079–080 | [关联任务](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101360) | 比较列表和关系图，打开前置、后置或关联任务，试用新增和解除关联。 |
| 081–082 | [关联缺陷](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101360) | 切换至「关联缺陷」，尝试绑定已有记录或新建缺陷。 |
| 083 | [自动启动与版本](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101364) | 点击「自动启动」检查未满足的条件，再打开所属版本选择器。可在 [T32932](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T32932) 试用更多操作，取消后保留原记录。 |
| 084–085 | [动态](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101360) | 在侧栏中打开动态，查看并行验收的讨论与引用回复，切换分类，输入评论、提及成员或回复，观察按钮状态。 |
| 086–087 | [子任务](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101360) | 查看下级任务、上级归属和依赖，新增或选择已有任务。循环关系会受到限制。 |
| 088 | [工单列表](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101360) | 切换工单列表，查看负责人、状态与计划。可在 [T32931](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T32931) 打开通过和退回弹窗。 |
| 089 | [名称与类型](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101364) | 打开详情右上角「详情选项」。选「任务名称」修改标题。选「变更类型」，展开下拉菜单并选择另一类型，查看确认提示后取消。 |
| 090 | [流程图节点](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101360) | 在并行工单上切换节点，查看前置关系。按 Esc 关闭详情，按 Alt + N 新建标准任务。悬停「前端开发」，从右侧加号插入工单。右上角可删除、恢复，表格同步更新。 |
| 091 | [版本变更](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101364) | 在任务详情中变更所属版本，检查原因必填、锁定提示和范围变更记录。 |
| 092 | [筛选](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks) | 添加筛选组，切换组内「或」，组合人员、日期和名称。负责人可混选业务组、用户组与成员，重新打开后可在顶部取消选择。排序最多三行，已选字段禁用，聚焦拖动柄后用上下键调整顺序。 |
| 093 | [管线详情](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/pipelines?sub=R10702) | 在实例中打开已下发的任务 [T101368](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101368)，比较上方管线与任务流程，查看任务节点、阶段状态和关联内容。 |
| 094 | [评论输入](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T32931) | 在「动态」中回复、提及成员或添加附件。查看 200 字计数及 6 个附件上限。编辑自己发布的评论，再取消核对原文。 |
| 095 | [缺陷入口](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T101360) | 从任务关联缺陷打开单条详情，返回后保留任务上下文。 |

## 缺陷与回归

| 画板序号 | 演示入口 | 操作与观察 |
| --- | --- | --- |
| 096 | [完成并建单](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/bugs?id=B100337) | 复核四条反馈，完成审核后进入反馈建单，核对暂不建单与确认建单的区别。 |
| 097–098 | [回归验证](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/bugs?id=B100339) | 切换通过和不通过，检查原因必填及状态回退。 |
| 099–101 | [新建缺陷](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/bugs) | 选择 Bug 单，设置严重程度、复现概率和负责人。收窄视口，检查滚动和底部提交区。 |
| 102 | [新建缺陷集](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/bugs) | 选择缺陷集、指定各阶段负责人，查看工单流程和初始表单。 |
| 103–104 | [缺陷列表](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/bugs) | 收起和展开视图目录，打开 [B100338](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/bugs?id=B100338) 查看退回说明。 |
| 105–107 | [缺陷处理](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/bugs?id=B100338) | 检查处理节点、解决结果和下一步。对比 [B100334](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/bugs?id=B100334) 的空描述、未排期及未关联状态。 |
| 108–111 | [缺陷集工单](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/bugs?id=B100337) | 切换反馈记录、反馈审核、反馈建单、缺陷跟进。在审核页查看不同结论，建单后打开对应缺陷。 |

## 版本与列表通用操作

| 画板序号 | 演示入口 | 操作与观察 |
| --- | --- | --- |
| 112 | [单项搜索](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/versions?v=v1&sub=任务) | 在「任务 → 自定义列」打开「选择表头」，输入「优先级」查看单项匹配和已选字段。 |
| 113–116 | [批量变更](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?sub=critical) | 全选两项，预览优先级改为 P1、所属版本改为用户反馈跟进。填写原因，确认「2 项，共 3 处」，再编辑、删除字段或取消。 |
| 117 | [搜索无结果](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/versions?v=v1&sub=任务) | 在「任务 → 自定义列」的表头搜索中输入「不存在的列」，查看 0 项和分类空提示，再清空搜索。 |
| 118 | [日志信息](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/versions?v=v1) | 打开版本日志，按操作记录核对修改。 |
| 119 | [版本自定义列表](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/versions?v=v1&sub=任务) | 点击「自定义列」调整可见列和顺序。 |
| 120–121 | [版本任务](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/versions?v=v1&sub=任务) | 展开 T101368 的工单明细，折叠再展开管线 R10702。筛选仅改变命中条数，底部全版本总量保留 18 条任务。 |
| 122–123 | [版本概览](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/versions?v=v1) | 点击版本负责人查看候选成员，查看时间节点、状态分布与统计明细。新会话中 18 个任务完成 7 个，完成率 39%。 |
| 124 | [报告预览](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/versions?v=v1) | 点「一键生成报告」，选择模板，检查文本预览与复制操作。 |
| 125 | [未选择模板](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/versions?v=v1) | 打开「一键生成报告」后暂不选择，查看「请于上方选择模板」和禁用的复制按钮。 |
| 126–127 | [分支与关键节点](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/versions?v=v1) | 打开新建提交分支、编辑关键节点，检查日期和必填反馈。分支信息仅用于项目管理演示。 |
| 128–129 | [版本缺陷](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/versions?v=v1&sub=缺陷) | 在缺陷列表筛选严重程度，点名称查看处理状态。顶部显示命中条数，底部保留整版的状态总数。 |
| 130 | [级联选择器](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks) | 在左侧「公共」旁打开「公共视图选项」，悬停或点击「设置列表范围」，切换「查看自己可见的」与「查看全部」。 |
| 131–132 | [范围变更记录](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/versions?v=v1&sub=范围变更记录) | 切换任务与缺陷，核对移入、移出、原因、操作人和时间。 |
| 133 | [公共视图分组及排序](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks) | 打开「公共视图选项 → 调整排序」，添加分组，调整顺序并查看删除分组的确认提示。取消可放弃更改。 |
| 134 | [新建视图](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks) | 点视图列表上方的加号，切换个人与公共，检查名称、可见范围和分组。 |
| 135 | [编辑视图](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?sub=acceptance) | 在「版本验收跟进」行末的操作菜单选择「编辑视图」，核对已有选项和可见成员。也可选择「复制视图」，保存为独立副本。 |
| 136 | [选择表头](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/versions?v=v1&sub=任务) | 进入「任务 → 自定义列」，查看默认字段、必选列、全选和右侧已选顺序。拖动调整后确定，或取消保留原设置。 |

## 人力与排期

| 画板序号 | 演示入口 | 操作与观察 |
| --- | --- | --- |
| 137–138 | [小屏与控件](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/schedule) | 桌面打开状态下拉，用方向键选中「进行中」，按回车确认。缩窄到 1060 像素，打开紧凑筛选，取消修改或应用。跨尺寸保留已生效条件，关闭旧菜单。 |
| 139–143 | [时间粒度](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/schedule) | 依次切换周、月、季、年，前后翻页并定位今天。勾选实际运行时间，与计划条对照。 |
| 144 | [无匹配排期](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/schedule) | 将时间范围切到没有工单的一段日期，检查提示后重置。 |
| 145–146 | [工时占用](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/schedule) | 点击齿轮，在工时占用和排期占用间切换。打开说明查看冲突、忙碌、空闲、请假和工单状态图例。 |

## 项目配置

| 画板序号 | 演示入口 | 操作与观察 |
| --- | --- | --- |
| 147–152 | [版本模板配置](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=版本模版配置) | 新建模板，插入可替换字段，编辑和预览，尝试未保存退出。没有模板时显示新增入口。 |
| 153 | [工作流弹窗](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T32932) | 进入编辑工作流程，选 UI 验收，添加引用。删除已用输出时先查看关联影响。 |
| 154 | [控件配置](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=任务模版管理) | 编辑任务模板，进入「02 任务详情」，添加数字字段，输入颠倒的上下限和越界的默认值。切换富文本和日期区间，试用下划线、固定值与表单预览。 |
| 155–158 | [任务集编排](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=任务模版管理) | 编辑任务集，进入第三步。添加、排序、删除子任务，检查依赖图和继承。小屏可展开依赖图，横向滚动到责任 PM、优先级和所属版本。停用的类型、离开项目的成员和锁定的版本会在对应列标红。 |
| 159–161 | [任务编排模式](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=任务模版管理) | 比较标准任务和美术资产任务，再在任务集的子任务行配置自定义字段和继承规则。 |
| 162 | [管线模板管理](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=管线模版管理) | 选择已发布模板，查看预览或编辑，退出时保留草稿并从未发布管线继续。 |
| 163 | [任务输出配置](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=任务模版管理) | 编辑标准任务，在「03 任务编排 → 配置工作流程」打开任务输出汇总。新增输出，选择所属工单、类型和必填状态。也可在 [T32932](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/tasks?id=T32932) 编辑现有的四项输出。 |
| 164–165 | [节点交互](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=任务模版管理) | 编辑标准任务，打开「任务编排 → 配置工作流程」。从「UI 验收」拖线至「上线校验」检查高亮，按 Delete 删除该线。从「发布就绪」反向连接「UI 验收」查看回环校验。右键空白处建单，右键节点打开删除菜单，退出可放弃修改。 |
| 166 | [基础信息](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=任务模版管理) | 新建任务类型，填写基础信息、管理员和默认 PM，检查必填反馈和草稿。 |
| 167–168 | [任务详情](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=任务模版管理) | 在第二步添加人员单选，选「指定组」，勾选「是否显示所有成员」，悬停问号。选中已有的全局字段，检查锁定状态和重复添加提示。 |
| 169 | [高级设置](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=任务模版管理) | 编辑标准任务或美术资产任务，选择「04 高级设置」，检查任务启动规则和发布校验。 |
| 170–173 | [新建字段](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=字段管理) | 点「增加自定义字段」，选人员单选或多选，设置指定组。勾选「是否显示所有成员」后，组内成员排在前面，仍可选择其他项目成员。取消勾选则仅显示所选组。 |
| 174–175 | [编辑字段](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=字段管理) | 打开「交付平台」，点击齿轮后清空第一个选项，查看错误边框和禁用的「确定」。打开更多操作，取消后检查原值。 |
| 176–178 | [项目成员](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings) | 查看全部成员，按业务组筛选。对比宽屏多列和窄屏成员列表。 |
| 179–182 | [添加成员与用户组](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings) | 尝试无结果搜索。从虚构通讯录添加成员，切换到「质量保障」用户组。勾选两名成员，点「批量删除」查看移出组提示，取消后选中状态保留。点用户组旁的加号新建分组。 |
| 183–185 | [角色成员](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=项目权限管理) | 选择可编辑角色，进入角色成员管理，添加或批量移除成员。移出角色会保留项目成员身份。 |
| 186–187 | [角色权限](https://xiaozhi-collab.nuttyridge65536.chatgpt.site/?sample=1#/settings?sub=项目权限管理) | 查看权限矩阵，切换角色、搜索权限、按组勾选与预览。管理员固定权限不可改。 |

## 对照范围

此表用于定位同一流程中的页面与操作。已按设计稿分组检查，浏览器验证和自动测试覆盖其中的关键路径。没有逐张像素一致性评分。字体渲染、脱敏名称、头像、示例数量和排期日期会影响布局。手机卡片是演示版适配。原稿、内部账号、设计平台链接和真实业务记录均不公开。

工时占用按照示例的日可排额度 5.5 小时计算。成员权限用于预览配置，提醒与话题留在当前演示空间。报告以模板填充。无需真实企业账号即可试用。
