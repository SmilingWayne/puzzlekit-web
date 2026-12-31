# PuzzleKit Web 重设计 · 开发交接

**状态**　P0–P7 已在本地实施。见 [验收报告与截图](RESULTS.md)，发布后验证待授权。基线为 `puzzlekit-web` 的 `dev` 分支、提交 `43b3cc2`。文档写给接手开发的 Agent。实际产品、脚本、无障碍标签和用户可见文案均使用英文。

**阅读顺序**　本文确定范围和开发顺序 → [产品与技术 Spec](SPEC.md) 定义行为 → [验收清单](ACCEPTANCE.md) 提供测试数据和交付标准。接手时先看仓库状态、工作区 AGENTS.md 和 [项目指南](../PROJECT_GUIDE_EN.md)。指南描述改造前的实现，本文档描述目标。后续用户明确调整的需求优先。

## 给下一位 Agent 的任务

在现有 Vite + React + TypeScript 项目中，围绕「打开一道题，从头看求解，遇到难点暂停、看懂并继续」重构 Solver。保留 Slitherlink、Masyu 的实际规则、可逆推理记录和分支证据。完成 Techniques 整理及同仓库发布的轻量 Launcher。按下列阶段实现并逐项验收，提交结果时附测试证据、剩余问题和未验证事项。此次交接本身没有实施产品改动。未经明确要求不要提交 Git、推标签或对外发布。

## 已确认的决策

| ID | 决策 | 对实现的约束 |
|---|---|---|
| D01 | 移除内置 Editor | 移除页面、专属状态和编辑工具。保留外部 pzprjs 创建入口。 |
| D02 | 移除 Dataset 页面及专属组件 | 保留两个公开清单、全部 112 道题、私有数据约定和 Benchmark。暂不建设题库服务或新的浏览组件。 |
| D03 | URL 优先 | 用户可粘贴 URL，也能经分享链接或 Launcher 打开原题。首版脚本只覆盖 puzz.link、pzplus、pzv。同仓库经 Pages 发布。 |
| D04 | 保留独立 Techniques | 按教学价值选材，允许多条规则共用文章。保留静态棋盘和必要的 Before / After，移除文档自动播放。 |
| D05 | 固定视口，Inspector 采用 **C** | 上方为当前推理，下方为独立滚动的历史。棋盘和底栏保持可见。 |
| D06 | 主线历史保留 | 回看再前进优先复用已有步骤。只在已生成记录末尾继续推理。 |
| D07 | 闪电 Solve 持续运行 | 直到解出、无法继续、超时或用户主动停止。撤掉按步数分批停止的 UI 和执行上限。 |
| D08 | 移除 Live Stats 综合面板 | 保留 Inference Coverage、Cumulative Solve Time 两图。Rule Usage 保留为二级工具。 |
| D09 | 英文界面，标记可辨 | 区分 Sector 含义，取消棋盘下常驻的 Inside / Outside 图例，将解释收进 Legend。 |
| D10 | 强推断采用 **B** | 在同一工作空间切换主线和分支。复用棋盘、Inspector、底栏，退出恢复原主线位置。保留完整试推证据。 |

两个字母指不同问题。**C 是右栏布局，B 是进入强推断的方式**。两者同时生效。

## 范围边界

- 继续使用浏览器本地求解、TypeScript、现有 PuzzleIR / RuleDiff / RuleStep 和规则顺序。保持 Node Benchmark 可独立使用。优先复用现有 Canvas 实现和 Zustand，按职责拆分，避免为换目录或框架重写规则。
- 核心交付只有 Solver、Techniques、Launcher。现有可用的手动导入、导出、题型规则说明、显示设置不能随旧面板一起丢失。脚本支持范围与 Web App 已有手动导入范围分开。
- 不做原站读写进度、Hint / Step / Solve 注入、浏览器商店扩展、完整题库、题库 API、用户自由分叉、自动生成教程、强制更换渲染引擎。不要修改其他独立仓库。
- 本期保留一次规则命中对应一条主线记录。逐处拆解独立 deduction、不同记录精度和第三种题型的 IR 泛化留待后续。不要用重新排序规则来改善演示效果。

## 建议开发顺序

每阶段保持可运行。先建立行为测试，再迁移页面，最后清理旧入口与过时断言。每完成一阶段记录对应 [验收编号](ACCEPTANCE.md)。

| 阶段 | 主要改动与入口 | 完成标志 |
|---|---|---|
| P0 基线 | 看 `src/domain/{ir,rules,plugins}`、`src/features/solver/solverStore.ts` 和既有测试。记录默认棋盘、规则顺序、分支与统计基线。 | 知道哪些旧测试代表要替换的行为。固定可重复的样例。 |
| P1 回放 | 从 store 提取主线记录、游标、跳转及执行末尾的语义。沿用 `src/domain/rules/engine.ts` 的正反向 diff 与 checkpoint。 | R01–R04，退回后不截断、不重算。 |
| P2 运行控制 | 统一单步、播放与 Solve 的调度，分开完成分析和运行状态。实现可中断的长计算、超时与过期响应隔离。 | R05–R09，慢规则也可停止并恢复。 |
| P3 工作空间 | 调整 `src/App.tsx`、`src/app/{WorkspaceHeader,WorkspacePage}.tsx`、`workspace.css` 及 `features/{board,solver,explanation,stats}`。落实固定视口、C 布局、URL 打开、图表与英文文案。 | U01–U06、V01–V04。移除 Editor / Dataset 路由、专属代码与死样式，保留共享能力。 |
| P4 分支 | 从 `features/explanation/BranchInspector.tsx` 复用分支重建逻辑，改为工作空间模式。复用底栏和棋盘，替换 modal 测试。 | B01–B04，主线不受影响。 |
| P5 技巧库 | 调整 `src/app/DocsPage.tsx`、`src/features/docs/`、`docs/content/` 和规则链接。保留有教学价值的既有内容与案例。 | T01–T03，旧链接可用，查阅后不丢进度。 |
| P6 Launcher | 脚本产物、安装说明、深链契约和构建产物检查。复用 `.github/workflows/pages.yml` 的 tag 部署。 | L01–L04，明确区分本地验证和上线验证。 |
| P7 收口 | 运行回归，更新 README、项目指南、相关 Masyu 与规则文档工作流说明，清理已经失效的当前时态描述。 | G01–G03 和交付报告。保留历史资料。 |

### 迁移时特别留意

1. 旧 `solverStore.test.ts` 明确断言回退后丢弃未来记录，另有测试要求导航清掉终局。把这些测试改为新语义，保留原本验证的状态一致性。
2. 旧 `WorkspacePage.test.tsx` 依赖第二条时间线、批量步数、模态进度、终局弹窗和 Branch Inspector 弹窗。按新交互重写。同步检查 `tests/e2e/workspace.spec.ts`、`AppDeepLink.test.tsx`、Docs 页面及示例测试。
3. 不要删除整个 `docs/` 或 `dataset/`。先查引用，再清除 `features/editor`、`features/dataset`、专属预览和相关测试。迁移对清单完整性、解析及交接逻辑仍有价值的断言。
4. 修改 Masyu 相关行为前读 [Masyu 简报](../MASYU_AGENT_BRIEF.md)。涉及技巧内容时读 [规则文档工作流](../RULE_DOCUMENTATION_AGENT_WORKFLOW.md)。依照 D04 修订「每条规则必须在公开目录拥有单独页面」的旧假设。
5. 不把聊天原型中的示例步号、播速计时器、预先生成的数据或模拟 Solve 带入产品。验收必须用实际规则引擎。

## 尚有裁量的事项

以下采用 [Spec 的建议默认值](SPEC.md#defaults) 即可开工。具体超时秒数、倍速档位、强推断点标记、是否自动暂停、精确颜色与图标、Worker 技术实现、外部创建 URL 以及 UI 断点均未逐项拍板。选择和偏差写入交付报告。若遇到真正改变已确认语义的问题，再单独说明。
