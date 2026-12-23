# C4 — 面板前后可见状态、取数一致性与重开持久化

结论：**met（原图+DOM 读回；有截图视口限制，见下）**。旧 panel:true 存在；真实刷新后同一会话只有一个原生面板，新状态可见且旧 snapshot/asOf 不再出现；新上下文重开仍显示新状态且本地会话/账本无新增。

## 1. 原始 PNG 独立检视

用 `read_image` 直接打开三张 manifest 内原图（未合成/未编辑），并用字节解析 IHDR：三张均 PNG 签名 `89504e47…`、**1680×1100**、bytes 与 SHA-256 以下；read_image 对前两张报告的 normalized SHA 与原件一致，第三张亦一致。

| PNG（raw 下） | bytes | SHA-256 |
|---|---:|---|
| `live-refresh/03-refresh-visible-before-click.png` | 285999 | `f41a0d76641a55a3b8dce6d7887777efc07c04cad95842194f1c3e5e20b9909f` |
| `live-refresh/final-observed.png` | 210271 | `d047102aa934b2edce512bea3d5c4c68c3aaeb73619eff1d051f63721dda1b15` |
| `reopen-after-refresh/02-expanded-after-refresh.png` | 188028 | `10d0628f97a82b94856b39ef826b903987eefa08098a37a58a6b3e8ce588b5b1` |

我实际看到的内容（图像事实）：

- **03 before**：旧对话里只有一个带蓝色「面板」标签的「PF C5 首次状态面板」卡片，内部表格/诊断区域滚动到下部；可清楚看到“诊断：ledger-missing×1…”、“刷新面板：整面替换（不追加）”、唯一按钮「刷新 PF 状态」及完整费用/外发/忙丢 warning。截图视口没有展示卡片顶部 snapshot 行；旧 snapshot/asOf 由同目录 DOM 读回核对，不能声称是从这张视口截图直接读到。
- **final-observed**：同一对话出现蓝色宿主动作消息（正文 `[genui-action] refresh-pf-status…`）、新一轮「已完成，用时 4 秒」及答复「已刷新（整面替换）」；仍只见一个同名面板、同一可见刷新按钮和同一 warning。面板内部可见「证据：6 条」而 before 图是「证据：4 条」，这是原图直接可见的前后状态变化。此截图同样只拍到内层滚动中下部，不能单凭该 PNG 视口读到新 snapshotId/C5-LIVE-B 表格各列；由宿主实际渲染 DOM 文本读回核实。
- **reopen 02-expanded**：新开上下文画面保留同一完成动作与答复、一个面板；卡片顶部实际可见 `schema: project-status.v1`、`asOf: 2026-12-21T17:02:54.781Z`、`snapshotId: d356cf6b010f0494`、`projectId: prj-e670adc236`、`name: synth-c5-live`、HEAD 前八位 `a68d20a0`；下方表格从 C5-LIVE 起，右端部分 reason 被卡宽截断且 C5-LIVE-B 行位于当前视口下方。完整 C5-LIVE-B 及理由由同次展开的 `.txt` DOM 读回确认。

**限制**：图像能确认真实视觉更新/新持久状态，不是每个状态字段都能在一张 1680×1100 截图的可见视口同时读出；可复算的展开 `.txt` 是 C5 允许的读回证据。未要求重拍或合成图，本审计也没有重跑。

## 2. 从实际最终答复提取 spec，与封存 JSON/渲染 DOM 对照

`raw/recompute.mjs` 从 after seq38 assistant/message 的 text fenced `dsh-ui` 提取 JSON并解析：`extractedFromSessionFenceEqualsSnapshottedFinalSpecJson=true`，与 manifest 内 `raw/live-refresh/refresh-final-spec.json` 完全深相等。正文 fenced 外只有 `已刷新（整面替换）`。

- 顶层 keys 恰 `title`、`panel`、`items`；`title=PF C5 首次状态面板`、`panel=true`、`Object.hasOwn(spec,'append')=false`（不是 append:false 的追加语义，而是没有 append 字段）。8 个 items：text,text,table,text,callout,text,button,callout。
- 唯一 button：`{"type":"button","label":"刷新 PF 状态","action":"refresh-pf-status"}`。
- warning callout 2 个：一是实际 `ledger-missing×1` 诊断并声明仅限本次返回/不代表所有扫描类别完整；二是完整保留既定点击风险 warning（`点击会向模型发送刷新请求，可能产生推理费用，刷新结果以返回的快照为准。点击由宿主把 [genui-action] 作为用户消息交给模型，可能触发模型推理、数据外发和费用；会话忙碌或结束时动作可能丢失，点击不等于读取成功或通知。`）。
- 文本头部为实际响应：asOf `2026-12-21T17:02:54.781Z`、snapshotId `d356cf6b010f0494`、projectId `prj-e670adc236`、name `synth-c5-live`、HEAD `a68d20a0`；扫描授权根数量1、该原 root、truncated=false、nextCursor=null（响应原值，不推断全库）。
- table 三行与 seq35 独立解析一致：C5-LIVE（planned1 known / delivered0 known / accepted0 partial，原 reason T-C5-LIVE-A）；**C5-LIVE-B**（planned1 known / delivered0 known / accepted0 partial，原 reason `no verdict token found for: T-C5-LIVE-B; counted 0 there without claiming unadjudicated`）；unassigned（planned0/delivered0/accepted0，known、枚举完整）。还保留 ledger missing→runs unknown、预算实际分钟 unknown、latestDecisions partial 的未伪补 reason，没有把 unknown/partial 改写成完整零。

## 3. 整面替换、非重复、旧值消失与合法旧 HEAD

同目录 `.txt` 是实际宿主读回文本，`-buttons.json` 是实际可见按钮观测（结构为 `{text,aria,rect}`）。独立核对：

| 读回 | chars | 可见按钮总数/其中「刷新 PF 状态」 | completed 标记 | 旧 snapshot | 旧 asOf | 新 snapshot/asOf | C5-LIVE-B+partial reason |
|---|---:|---|---:|---|---|---|---|
| 03 before | 4460 | 58 / 1（rect x461,y781.765625,w111.59375,h36.890625） | 3 | 有 | 有 | 无 | 无 |
| final-observed | 5161 | 69 / 1（rect x461,y781.9375 同大小） | 5 | **无** | **无** | 有 | 有 |
| reopen expanded | 5162 | 69 / 1（rect x461,y1603.9375，展开滚动坐标） | 5 | **无** | **无** | 有 | 有 |

final 与 reopen 的 5161/5162 字节差仅是页面顶部相对时间文案（如“刚刚”对“2分钟”），非状态/重复面板。旧 prompt/规则文本可能仍在 DOM 中存在，所以不把简单全文子串次数当组件数；实际可见按钮表列只有一个刷新按钮、三张原图肉眼只一张同名面板卡片；spec 明说整面替换且无 append；最终又保留唯一原生面板文案与 warning。故支持“宿主整面替换旧面板、没有追加第二张/重复刷新按钮”，不是凭单一句旧回执。

**旧 HEAD 的合法出现**：final DOM 中 `b1200dce` 只在一行上下文——`文档：2 份任务包。A：…T-C5-LIVE-A…docCommit b1200dce…targetHead a68d20a0…；B：…targetHead a68d20a0…`。这是返回文档 A 的历史提交元数据，不是 worktree HEAD 或旧面板残留；新 worktree HEAD 明确为 a68d20a0。探针源码 `work/refresh-live.mjs:56,70` 却把整个 DOM 不含 oldHead 当作成功必要条件，因此它在完成真实刷新后仍无法把 `refreshed` 设 true；这是监测脚本的判断瑕疵，不是面板未更新。

## 4. 新上下文重开与无新增模型/预算

独立读取 `raw/reopen-after-refresh/summary.json`（SHA-256 `b9a20bdd1b4c0e58505057cd4e5feffffa89d6bb33eeefe2c2d64a155b209b8c`）：observedAt `2026-12-21T17:04:59.868Z`，blocked=[]，headings snapshot d356cf6b010f0494、newAsOf17:02:54.781Z、oldSnapshot063986…、newHeadPrefix a68d20a0、newStage C5-LIVE-B、oldSnapshotAbsent=true、refreshActionMessagePresent=true、completedCount5；chars2907、expandedChars5162。此文件只是取证摘要 claim，本席另读原会话/原展开 DOM 对照：

- after-reopen JSONL 与 after-refresh JSONL **原始 bytes 完全相同**（42行，af47f7…a2ba），zstd 原始 bytes 亦相同（f84399…28aa）；未见追加 user/assistant/tool/turn，故本地会话没有新模型调用。
- after-reopen 展开按钮/文本自行检索：新 snapshot/asOf/新 HEAD前缀/C5-LIVE-B/T-C5-LIVE-B partial reason/整面替换提示/完整 click warning 均在；旧 snapshot 和旧 asOf 均不在；refresh可见按钮仍1；completed标记5；旧docCommit旧HEAD出现上下文与 final 同类。
- raw manifest 内 after budget summary生成于 `17:02:57.659Z`（刷新最终答复/结束时）；补充 root `proxy/budget-ledger.jsonl` 与 `proxy/budget-summary.json` 此刻读取和封存 after 逐字节同 SHA，账本仍11行止于req-0010，无重开时17:04:59后的 admit/finalize。结合重开后会话字节未变，可证重开操作无新增模型请求/计费。注意独立 post-reopen 预算快照不在95件清单内，是本次只读读取 live proxy 补充观察；原根proxy可能由当时取证者保留，不能声称它受外部封存。
- 重开只从已有本地持久存储读出新的 panel 状态，不点击刷新、不调用状态工具/模型；这使“静态缓存旧值”反例站不住：持久层实际是更新后的新状态，而旧 snapshot 不再作为当前面板值显示。

## 5. technicalChecksPass 的定位

`raw/live-refresh/evaluation.json` 中 `technicalChecksPass=true` 只是旧派生评估的自报 claim；本席仅把它记为 derivative，不用它代替 raw JSONL/工具 payload/账本/原图/DOM 读回与独立算术。上述一致性均由本次 `raw/recompute.mjs` 重算。
