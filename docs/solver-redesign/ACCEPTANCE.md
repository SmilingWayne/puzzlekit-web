# Solver 重设计 · 验收清单

[开发交接与决策](README.md) · [产品与技术 Spec](SPEC.md)

**本地实施与回归已完成。** 逐项测试、截图和外站记录见 [RESULTS.md](RESULTS.md)。L04 在独立 Chromium 中安装脚本后自动操作真实站点，正式 Pages 安装、升级与线上跳转仍待授权发布后验证。

### 决策与验收索引

| 决策 | 验收编号 |
|---|---|
| D01 外部编辑 | U01 |
| D02 保留题目、下线题库 UI | U01、U05、G02 |
| D03 URL 与 Launcher | U02–U04、U06、L01–L04 |
| D04 Techniques | T01–T03、U06 |
| D05 固定视口与 Inspector C | V01–V02 |
| D06 历史只读与回放 | R01–R04、B04 |
| D07 持续快速求解 | R05–R09 |
| D08 按需分析 | V04、G02 |
| D09 英文及棋盘语义 | V02–V03 |
| D10 分支工作空间 B | B01–B04、T03 |

## 0. 准备可重复的输入

在 `puzzlekit-web/` 执行。开发环境以仓库 `.nvmrc`（Node 20）和 `package.json`（pnpm 10.33.0）为准。先读工作区约束，记录起始分支、提交和已有变更。

| 标识 | 输入 | 主要用途 |
|---|---|---|
| S | `DEFAULT_SLITHERLINK_SAMPLE_URL`，见基线 `src/features/solver/solverStore.ts` | 18 × 10，长主线、checkpoint、Sector、颜色假设 |
| M | `DEFAULT_MASYU_SAMPLE_URL`，同上 | 18 × 10，line / tile、高亮与覆盖率 |
| S10 | 下方 slither 载荷 | 10 × 10，现有 WorkspacePage 测试可在较早步骤触发强推断 |
| M14 | 下方 mashu 载荷 | 14 × 8，校验列行顺序、手动导入、深链和 Launcher |
| F | 复用或生成的确定性小测试夹具 | N 步后无命中、长时间单步、受控过期响应、超时、强推断两种结论 |

```text
slither/10/10/q2111221ch6212b212611b61262cg1c6bb2121c2bcc621112bo
mashu/14/8/330000096960006ik00039a00010j0i0000220
```

本地应用路径为开发服务器地址加 `/puzzlekit-web/`。深链测试用 `?p=` 加单次 URL 编码后的 S10 或 M14。访问外站不是单元测试的前提。

**观察基线**　一次本地运行中 S 共 209 步，第 134 步在 R4C12 出现颜色假设，外侧分支 7 步矛盾，内侧分支 24 步耗尽预算。M 共 101 步，其中 49 步只有 tile 变更。这些数字用于定位和演示。真实运行按 `inferenceDetails` 和 diff 类型找样例。不要锁死步号、墙钟耗时或不同设备上的强推断命中次数。对精确边界断言使用固定夹具。

**交接时实测**　在 `43b3cc2`、本机 Node 24.13.1、pnpm 10.33.0 下，以下基线测试 7 个文件、92 项通过。另用现有解析器对 §6 的六组 URL 完成了解析和规范化回验，没有安装或发布脚本。迁移后按新文件名更新命令，不能将这次结果算作改造后验收。

```bash
pnpm test:run src/app/AppDeepLink.test.tsx src/app/DocsPage.test.tsx src/app/WorkspacePage.test.tsx src/features/solver/solverStore.test.ts src/features/docs/ruleDocRegistry.test.ts src/domain/parsers/puzzlink/masyuPuzzlink.test.ts src/domain/parsers/puzzlink/slitherPuzzlink.test.ts
```

## 1. 页面、输入与数据 · D01–D05、D09

- [x] **U01**　一级导航只有 Solver 和 Techniques。直接访问旧 Editor / Dataset 地址不会进入旧页面或白屏。项目中无被遗忘的专属 store、按钮、路由、预览及样式引用。外部创建链接打开可用的编辑入口。
- [x] **U02**　S、M 示例可直接加载。分别粘贴 S10、M14 的 URL，题型、列行、线索自动正确匹配。新题从第 0 步开始，旧高亮、历史和统计清空。UI 不显示未实现题型及 TODO 导出。
- [x] **U03**　已观看 20 步时打开 Open Puzzle、取消或提交损坏链接。旧会话的棋盘、题型、有效来源、游标及历史不变。首次访问损坏深链有英文错误和可用的恢复路径。重复参数、不规范编码、超限尺寸保留既有拒绝逻辑。
- [x] **U04**　手动导入回归覆盖原先支持的 Penpa+ 和 pzprxs；已有可用导出正常。脚本三站范围不限制 Web App。断开题库来源后仍能打开示例和粘贴链接、本地求解。
- [x] **U05**　公开 JSON 原样保留。基线两个文件各 56 条，IDs 和 URL 不变。私有清单、报告及其他子仓库未改动。移除 Dataset 入口后 CLI 仍能单独读取两个公开清单。
- [x] **U06**　通过 S10 深链进入，推进并回退几步，打开技巧文档，再用浏览器后退及站内导航返回。原主线、位置和高亮可恢复，不重复导入。React StrictMode 下同样成立。

## 2. 求解与播放器 · D06–D07

- [x] **R01**　生成 100 步并保留步骤引用、耗时、统计和分支证据，退到 20，点 Next。结果为 **21 / 100**，没有调用规则。拖回 0 再点 Next 为 **1 / 100**。First 不清历史，Latest 到 100 不执行计算。
- [x] **R02**　用 S、M 和覆盖全部六种 diff 的夹具在起点、尾部、checkpoint 两侧和远距离反复前后跳转。每处棋盘语义与 `buildPuzzleFromSteps(initial, steps, P)` 一致。正向再逆向恢复原局面。解释和高亮匹配当前记录。步骤 0 不残留上一次变更。
- [x] **R03**　H=0 时 Play 可以开始。P<H 时 Play 先读取已有历史，只有抵达未结束的 H 才继续推理。Pause、手动步进、拖动、点历史后不会意外继续。快速连续点击不能产生双定时器或重复步骤。
- [x] **R04**　已完成或停滞的会话回退后仍能重播至原终点。没有再次执行规则，终点结果保持。切换速度只改变停留时间，原始耗时、步骤内容和缓存不变。
- [x] **R05**　在 P<H 时点 Solve，实际从 H 继续，并跟随最新结果。用可控的 1,005 步夹具和充足总时限证明 50、1,000、checkpoint 或批次边界不会停止运行。S、M 各跑一次真实求解。运行期间棋盘、计数及 Stop 可见且页面响应操作。
- [x] **R06**　分别运行可解题和无可用规则的未完成题。显示 Solved 或 Stalled，无空记录、无全屏遮罩、无强制报告弹窗。未完成不叫无解。已到最新但仍可计算时不显示 100% solved。
- [x] **R07**　让第 K+1 步进入可控长计算，在它返回前点击 Stop。UI 能处理点击，保留前 K 步并停止推进。释放旧结果后仍为 K 步。Resume 从该局面继续，下一次提交只新增一步。仅检查规则之间的停止不足以通过此项。
- [x] **R08**　使用可控时间和延迟任务触发整次 Solve 的 Timeout。可回看、可重试、无半步写入。单规则预算耗尽不会直接产生整次超时。另测运行异常会解除 busy、显示错误、保留历史。不得用 Stalled 掩盖异常。
- [x] **R09**　运行期间换题或离开工作空间，旧运行在新状态建立后返回。不得向新会话追加步骤、覆盖状态、重启计时器或残留 worker。若界面限制运行时换题，用状态层测试强制替换会话。切题后统计和终局属于新题。

## 3. 工作空间、图例和分析 · D05、D08、D09

- [x] **V01**　在 1440×900、1280×720、1024×768、390×844 检查。初次打开 S 时可直接看到棋盘和主要操作，无需滚过统计图；底栏在展开较长解释、滚动历史、查看图表时仍可触达。无整页横向溢出。验证 Fit、缩放、平移和恢复。
- [x] **V02**　Inspector C 上方解释位置稳定，下方按升序展示已生成步骤。点击历史后选中、棋盘、时间线、解释同步，未来记录仍可见。UI 文案、按钮、提示、错误和可访问名称为英文。可用键盘操作主要控件。
- [x] **V03**　用独立样例分别验证 {1}、{0,2}、{1,2}、{0,1} 和单值 {0}、{2} 的角约束。高亮后仍能通过色彩及线型区分。棋盘与 Legend 对照一致。Inside / Outside 从常驻区域移入 Legend。Masyu 纯染色步骤显示 tile 变更，cut parity 边界可高亮且不虚报填色。
- [x] **V04**　默认不见 Live Stats、第二条时间线或 Rule Usage 表。Charts 可查看 Inference Coverage 和 Cumulative Solve Time。S 有 edge/cell/vertex/sector，M 有 line/tile。两条耗时曲线与 traceStats 同步。拖动后当前点更新，未来点保留。More → Rule Usage 可查看规则次数、占比、耗时、步骤，统计范围明确。

## 4. Branch Inspector · D10

- [x] **B01**　找到 S 或 S10 的带分支记录，点击 Inspect branches。进入同一工作空间，主线暂停。顶部或右栏显示分支身份及来源步号，沿用棋盘、C 布局和同一底栏。没有第二个棋盘弹窗。无 inferenceDetails 的普通步不出现空入口。
- [x] **B02**　验证 Base board → Assumption → K 次 Trial，阶段总上界为 K+1。第 0 阶段使用 basePuzzle。首个变更与每个 trace diff 只应用一次。切换分支重置局部游标，播放、跳转、上一阶段和直接 Latest 均只读分支。矛盾终点显示真实位置与原因。预算耗尽不标作证明成功。
- [x] **B03**　复用 Masyu 测试的 trial 与 forced-conclusion 样例。验证没有试推步骤的正式结论、反证推出相反结论、两支共同结论。分支不靠固定颜色、固定数量、特定步号或规则名识别。两题型均能切换并返回。
- [x] **B04**　进入前记录 P、H、主线 IR、高亮、终局、统计、缩放和显示设置。分支内多次移动后分别用 Back to step N 和 Escape 返回。主线仍暂停且完整恢复，原有未来步骤和两图数据不变。分支停在结尾也不能触发主线求解。

## 5. Techniques · D04

- [x] **T01**　公开目录按技巧组织，无 draft、注册完成率、裸 ruleId 和空文章。既有文章与案例可达。测试「多个 ruleId 指向同一文章」「无文章的规则照常显示推理」「旧深链仍能解析」。
- [x] **T02**　打开 `/docs/masyu/rules/white-pearl-rule` 与 `/docs/slitherlink/rules/contiguous-three-run-boundaries`。棋盘示例可读，手动 Before / After 正常。无 Play deduction，等待或快进计时器不会自动改变示例。
- [x] **T03**　从 Solver 进入文章并返回原步，验证 U06。文档播放器的移除未影响主线与分支的 Play。

## 6. Userscript · D03

- [x] **L01**　在三站 URL 夹具上分别用 S10、M14，至少覆盖下表六组。入口只出现一次，点击后新标签加载同一题型、尺寸及线索。原标签和棋盘不变。测试目标 URL 含 Pages 基路径、单个 p 参数，解码一次即得到规范载荷。

| 前缀（后接 §0 载荷） | S10 | M14 |
|---|---|---|
| `https://puzz.link/p?` | slitherlink 10×10 | masyu 14×8 |
| `https://pzplus.tck.mn/p.html?` | slitherlink 10×10 | masyu 14×8 |
| `http://pzv.jp/p.html?` | slitherlink 10×10 | masyu 14×8 |

- [x] **L02**　非目标域、相似域名、列表页、损坏 URL、未支持的谜题或变体不出现错误跳转。无玩家状态或无关参数透传。脚本不包含求解器，不修改棋盘，不请求后端。
- [x] **L03**　构建后检查 dist 中的 .user.js 和安装入口。元数据、版本、三站匹配范围、更新与下载地址正确。直接请求产物得到脚本文本而非 HTML。浏览器中使用本地构建或测试环境验证安装、打开新标签及深链解析。
- [ ] **L04**　单列外部验证。对三个真实题页用脚本手测，记录浏览器、脚本管理器、最终路径或重定向、结果。仅测本地 URL 解析不能声称已验证原站。正式安装地址、升级与 Pages 线上行为仅在授权发布后检查，不为验收擅自推标签。

## 7. 工程检查与交付

- [x] **G01**　执行对应规则、回放、组件、深链和分支的针对性测试。改回放必须完整执行 `pnpm test:run`。再运行 lint、构建和 Playwright。保留真实失败信息，不能靠删除回归用例、放宽空断言或生产代码硬编码测试结果来通过。

```bash
pnpm test:run
pnpm lint
pnpm build
pnpm test:e2e
```

- [x] **G02**　分别对公开清单做 CLI 冒烟。比较改造前后的棋盘结果、停止原因和 telemetry 字段。Benchmark 的 step-capped / time-capped 仍独立工作。生成报告不进入版本控制。

```bash
pnpm benchmark:solve --dataset dataset/public/slitherlink.example.json --ids slitherlink-10x10-0001
pnpm benchmark:solve --dataset dataset/public/masyu.json --ids masyu-25x25-0001
git diff 43b3cc2 -- dataset/public
git diff --check
git status --short
```

- [x] **G03**　更新仓库说明、安装路径、架构边界与测试记录。附桌面、窄屏、强推断矛盾、返回主线四种截图或短录屏，给出实际使用的总超时、播放配置和与建议默认值不同的选择。确认未引入 API 依赖、未修改其他仓库、未擅自发布。

### 交付报告模板

```text
基线 / 最终工作区状态
已完成阶段和验收编号
关键变更及入口文件
实际采用的默认值和偏差
测试命令、环境、通过数、失败数
截图 / 录屏 / 三站验证结果
未验证项、原因和影响
授权发布后待检查项
```
