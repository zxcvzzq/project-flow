# PF-GATE-01B-FIX-AUD 任务书

审计对象为 `D_FIX=6d7cc6d448ce73882f8959c9187216d5dc38332d`。交件给 lead 的是对 F-01、F-02 及相关回归的独立意见。原包裁决仍为 `CHANGES_REQUESTED`，C4 仍缺独立保管人见证。

## 一、固定对象与写入边界

| 对象 | 固定值或取值规则 | 用途 |
|---|---|---|
| D | `4ddff18fb9eda8c7a0c45442a59d9815c789f610` | 原缺陷的运行对象 |
| A_FIX | `6c863dd5791a71621b3365f28ead7b32b29428e9` | builder setup，直接父为 D |
| D_FIX | `6d7cc6d448ce73882f8959c9187216d5dc38332d` | 修复实现，直接父为 A_FIX |
| R_FIX | `1874e23259288f918af5273716b3ff43ef8e4ab6` | 指定阶段回执，直接父为 D_FIX，回执 blob 为 `58b97be77e74972070c4a4d01520e09c99171a1d` |
| V_ORIG | `3cd20f2b3c5b00de079561a295ff9e0a54dda992` | 原独审 V，提供历史反例与夹具来源 |
| U | 本审计包和任务书的 setup 提交，直接父为 D_FIX | 由 lead 冻结，派单时记录完整 SHA |
| V | 本次审计交付提交，直接父为 U | 由交付层归档，lead 在 V 上复核 |

起草时 builder 工作树 HEAD 为 `277fc61740088080d6c532d67bf207be395b64e8`。它与 R_FIX 同父，仅把回执“最终核验未做”改为阶段运行 exit 1 的陈述。两份回执分别引用，复审对象始终固定为 D_FIX。

lead 在指定的新审计仓以 D_FIX 为父提交这两份草稿，形成 U。审计员从 U 开始读，在仓外临时目录生成原件。交付层只将本包 `allowed_paths` 内的材料原样归档，U 中的包和书在 V 保持原字节。全程禁止改 `src`、`tests`、DESIGN、旧证据、builder 文件、计划、裁决、台账、配置和依赖清单。禁止运行 `flow gate`、push、访问 KIE 或真实 custody。下文内层 CLI 的 `--dir`、`--config`、审批和归档均来自新建合成夹具。

## 二、开工与来源核验

以下采证命令在同一个 Bash 会话执行。先核对 lead 签发的 U。对象、父链或 setup 写集不符时保留输出并报 `BLOCKED`。

```bash
set -euo pipefail
MAIN=/Applications/My_everything/dsh/project-flow
B=$MAIN-gate01b-fix
OLD=$MAIN-gate01b-aud
AUD=$MAIN-gate01b-fix-aud
ID=PF-GATE-01B-FIX-AUD
T=docs/engineering/tasks/$ID.task.json
BOOK=docs/engineering/tasks/任务书-$ID.md
REC=docs/engineering/tasks/交付-$ID.md
BR=docs/engineering/tasks/交付-PF-GATE-01B-FIX.md
EV=docs/engineering/evidence/$ID
OLD_EV=docs/engineering/evidence/PF-GATE-01B-AUD
D=4ddff18fb9eda8c7a0c45442a59d9815c789f610
A_FIX=6c863dd5791a71621b3365f28ead7b32b29428e9
D_FIX=6d7cc6d448ce73882f8959c9187216d5dc38332d
R_FIX=1874e23259288f918af5273716b3ff43ef8e4ab6
V_ORIG=3cd20f2b3c5b00de079561a295ff9e0a54dda992
U=$(git -C "$AUD" rev-parse HEAD)
test "$(git -C "$AUD" rev-parse "$U^")" = "$D_FIX"
diff <(printf '%s\n' "$T" "$BOOK" | LC_ALL=C sort) \
     <(git -C "$AUD" -c core.quotePath=false diff --name-only "$D_FIX" "$U" | LC_ALL=C sort)
test -z "$(git -C "$AUD" status --porcelain -uall)"
test "$(git -C "$B" rev-parse "$A_FIX^")" = "$D"
test "$(git -C "$B" rev-parse "$D_FIX^")" = "$A_FIX"
test "$(git -C "$B" rev-parse "$R_FIX^")" = "$D_FIX"
test "$(git -C "$B" rev-parse "$R_FIX:$BR")" = 58b97be77e74972070c4a4d01520e09c99171a1d
test "$(git -C "$B" -c core.quotePath=false diff --name-only "$D_FIX" "$R_FIX")" = "$BR"

W=$(mktemp -d /private/tmp/pf-fix-aud.XXXXXXXX)
RAW=$W/raw
mkdir -p "$RAW" "$W/tmp" "$W/flow-home" "$W/fixtures"
export TMPDIR="$W/tmp" FLOW_HOME="$W/flow-home"
unset FLOW_RUN_ID
for pair in "old:$D" "fixed:$D_FIX"; do
  name=${pair%%:*}
  sha=${pair#*:}
  git clone --quiet --no-local --no-checkout "$B" "$W/$name"
  git -C "$W/$name" checkout --quiet --detach "$sha"
  test "$(git -C "$W/$name" rev-parse HEAD)" = "$sha"
  test -z "$(git -C "$W/$name" status --porcelain -uall)"
done
git -C "$B" show "$R_FIX:$BR" > "$W/stage-receipt.md"
git -C "$B" diff "$R_FIX" 277fc61740088080d6c532d67bf207be395b64e8 -- "$BR" > "$RAW/receipt-amend.diff"
git -C "$B" -c core.quotePath=false diff --name-status "$A_FIX" "$D_FIX" > "$RAW/builder-paths.txt"
git -C "$B" diff "$A_FIX" "$D_FIX" > "$W/builder.diff"
git -C "$B" ls-tree -r "$D_FIX" -- docs/engineering/evidence/PF-GATE-01B-FIX > "$RAW/builder-blobs.txt"
git -C "$OLD" show "$V_ORIG:$OLD_EV/raw/formal-probe.json" > "$W/original.json"
jq '.records[] | select(.id=="C1-CONTROL-VALID" or .id=="C1-REPORT-IS-DIR" or
    .id=="C1-REPORT-PARENT-FILE" or .id=="C3-CHAIN-TWO-RUNS")' \
    "$W/original.json" > "$RAW/historical-records.jsonstream"
```

核对 `$W/builder.diff` 的全部路径与 A_FIX 允许集，对 R_FIX `交付事实.evidence[]` 的每项执行 `git -C "$B" rev-parse "$D_FIX:$path"`，其中 `path` 取该行实际路径。保存声明与实算 blob 的对照。重点核对 `observations.json`、`regression.md`、红绿日志、七组旧入口及 `*.taskbook-env.*` 的失败原件。原件与本次复跑分别标明来源。

## 三、F-01 独立重建与 F-02 两行索引取样

以下命令从 V_ORIG 的固定文件提取夹具函数，不执行原驱动顶层任务。新增的审计驱动只写 `$W`。在每个版本、每种错误上先合法签发一笔，以便负例可以实际比较已有报告、日志、索引及凭据。随后以新 runId 运行错误路径，再以**同一审批**换回合法路径。两个控制分别覆盖覆盖旧报告和在缺失父目录下创建新报告。

```bash
git -C "$OLD" show "$V_ORIG:$OLD_EV/fixtures/probe-formal.mjs" > "$W/old-driver.mjs"
{
  sed -n '13,32p;38,39p;51,323p' "$W/old-driver.mjs"
  cat <<'JS'
import assert from 'node:assert/strict';
import {appendFileSync} from 'node:fs';
const [source, WORK, out, variant, kind] = process.argv.slice(2);
const CLI = join(source, 'src', 'cli.ts');
const fx = makeFixture({runId:'aaaa0001'});
const save = (name, value) =>
  writeFileSync(join(out, name + '.json'), JSON.stringify(value, null, 2) + '\n');
const invoke = (name, path) => {
  const result = runCli(fx, ['--formal', '--approval', fx.approvalPath, '--report', path]);
  save(name, result);
  assert.equal(result.signal, null);
  assert.equal(result.error, null);
  return result;
};
const readRows = path => readFileSync(path, 'utf8').trimEnd().split('\n').map(s => JSON.parse(s));
const indexPath = join(fx.archive, 'index.jsonl');
const logPath = join(fx.repo, RUN_LOG_REL);
const credential = id => join(fx.archive, id, 'credential.json');
const cleanWitnesses = () => {
  for (const path of [fx.checkSentinel, fx.trace]) rmSync(path, {force:true});
};
appendFileSync(join(fx.repo,'.git/info/exclude'), '\n/' + DEFAULT_REPORT_REL + '\n/' + RUN_LOG_REL + '\n');
assert.equal(invoke('seed', fx.reportPath).status, 0);
assert.ok(existsSync(credential('aaaa0001')));
assert.equal(readRows(indexPath).length, 1);
fx.approval.runId = 'bbbb0002';
writeFileSync(fx.approvalPath, JSON.stringify(fx.approval, null, 2) + '\n');
cleanWitnesses();

const bad = kind === 'dir' ? join(fx.repo,'docs') : join(fx.repo,'fixture.txt','child.json');
const good = kind === 'dir' ? fx.reportPath : join(fx.base,'new-parent','report.json');
const snapshot = () => ({
  ...snap(fx), target:fileInfo(bad), parent:fileInfo(dirname(bad)),
  docs:tree(join(fx.repo,'docs')), approval:fileInfo(fx.approvalPath),
  parentFile:fileInfo(join(fx.repo,'fixture.txt')), index:fileInfo(indexPath),
  priorCredential:fileInfo(credential('aaaa0001')), newCredential:fileInfo(credential('bbbb0002')),
  traceText:readlinkSafe(fx.trace), sentinelText:readlinkSafe(fx.checkSentinel)
});
const before = snapshot();
save('before', before);
assert.equal(before.gitStatus, '');
assert.equal(before.checkSentinel, null);
assert.equal(before.stepTrace, null);
assert.equal(before.newCredential, null);
const rejected = invoke('negative', bad);
const after = snapshot();
save('after', after);
assert.equal(rejected.status, 2);
const err = JSON.parse(rejected.stdout).error;
assert.equal(err.code, 'config');
if (variant === 'old') {
  assert.match(err.message, kind === 'dir' ? /directory, not a file/i : /create the report directory/i);
  assert.equal(after.sentinelText, 'c');
  assert.equal(after.traceText, 'first\nsecond\n');
} else {
  assert.match(err.message, kind === 'dir' ? /not a regular file/i : /parent path is not a directory/i);
  assert.equal(err.path, bad);
  assert.deepEqual(after, before);
}
cleanWitnesses();
assert.equal(existsSync(good), kind === 'dir');
if (kind === 'parent') assert.equal(existsSync(dirname(good)), false);
const control = invoke('control', good);
assert.equal(control.status, 0);
assert.equal(readlinkSafe(fx.checkSentinel), 'c');
assert.equal(readlinkSafe(fx.trace), 'first\nsecond\n');
const formal = JSON.parse(control.stdout).formal;
const rows = readRows(indexPath);
writeFileSync(join(out,'index.jsonl'), readFileSync(indexPath));
save('signed', {report:fileInfo(good), runLog:readRows(logPath), archive:tree(fx.archive),
  trace:readlinkSafe(fx.trace), sentinel:readlinkSafe(fx.checkSentinel)});
assert.equal(sha256(readFileSync(good)), formal.reportSha256);
assert.equal(realpathSync(formal.credentialPath), realpathSync(credential('bbbb0002')));
assert.deepEqual(readRows(logPath).map(r=>r.runId), ['aaaa0001','bbbb0002']);
assert.deepEqual(rows.map(r=>r.runId), ['aaaa0001','bbbb0002']);
assert.equal(rows[0].prevHash, null);
assert.equal(rows[1].prevHash, rows[0].entryHash);
assert.notEqual(rows[1].entryHash, rows[0].entryHash);
for (const row of rows) {
  const {schemaVersion,runId,issuedAt,credentialSha256,prevHash} = row;
  assert.equal(sha256(readFileSync(credential(runId))), credentialSha256);
  const payload = JSON.stringify({schemaVersion,runId,issuedAt,credentialSha256,prevHash});
  assert.equal(sha256(Buffer.from(payload,'utf8')), row.entryHash);
}
JS
} > "$RAW/probe.mjs"

capture() {
  local key=$1 rc=0
  shift
  printf '%q ' "$@" > "$RAW/$key.argv"
  printf '\n' >> "$RAW/$key.argv"
  "$@" > "$RAW/$key.stdout" 2> "$RAW/$key.stderr" || rc=$?
  printf '%s\n' "$rc" > "$RAW/$key.exit"
}
for version in old fixed; do
  for kind in dir parent; do
    out=$RAW/$version-$kind
    mkdir "$out"
    capture "$version-$kind" node "$RAW/probe.mjs" "$W/$version" \
      "$W/fixtures" "$out" "$version" "$kind"
  done
done
```

`preflight.md` 逐例列出审批 runId、唯一输入变化、真实 CLI argv、内层退出码和诊断、环境哨兵、轨迹原文及 `before/after` 位置。`old-*` 的驱动 exit 0 表示**成功复现旧缺陷**。`fixed-*` 的两个负例必须均为内层 exit 2，环境哨兵和步骤轨迹保持不存在。目录目标的成员与子文件、普通文件父路径的字节、子报告的缺失状态，以及旧报告、运行日志、归档目录、索引和新旧凭据必须逐项核对。合法对照须有同一 runId 的报告、日志、索引与实际凭据。

**调用顺序单独取证。** 保存带 Git blob 和行号的正式入口。循 `runGateFormal` 的同步调用核对 `prepareFormalRun` 内两处 `GateInputError`，确认异常直接退出该调用。区分正式入口和普通 gate 中另一处 `buildGateEnvironment` 调用。

```bash
{
  git -C "$B" rev-parse "$D_FIX:src/commands/gate.ts"
  git -C "$B" show "$D_FIX:src/commands/gate.ts" | nl -ba |
    sed -n '824,830p;1005,1077p;1414,1435p;1460,1487p'
  git -C "$B" grep -n runGateFormal "$D_FIX" -- src/cli.ts src/commands/gate.ts
} > "$RAW/order.txt"
{
  git -C "$B" rev-parse "$D:docs/DESIGN.md" "$D_FIX:docs/DESIGN.md"
  git -C "$B" diff --word-diff=plain "$D" "$D_FIX" -- docs/DESIGN.md
  git -C "$B" show "$D_FIX:docs/DESIGN.md" | nl -ba | sed -n '419,430p;1073,1085p'
} > "$RAW/design.txt"
```

`chain.md` 引用 D 的 DESIGN blob `784dba86bf5df51b9a3a2f9ee4609c4ccfbc493c`、D_FIX 的 `76386ab33244c414fcba29af90d3766baeb488be`、第 429 与 1083 行，以及 `fixed-dir/index.jsonl` 的两行原件。列出实算的两个 `entryHash`、第二行的 `prevHash` 和两份凭据的字节摘要。历史 `C3-CHAIN-TWO-RUNS` 的第一行 `entryHash` 与第二行 `prevHash` 同为 `6bda133f8f73a0874bb1ce9bebd5d3edbd3f843b9e9f4f390eaad33dcd2e471a`，第二行 `entryHash` 为 `2c7ee3ca806f3262bc3432580e412899ce5eeba18e4146b8bc457ab87dbb8f37`。新夹具按自己的实际值重算。审计意见应写明后行通过 `prevHash` 承诺前行，末行传递承诺整条已有链。

## 四、独立质量与旧入口复跑

在 `$W/fixed` 的真实 Git 检出运行。使用本机已有依赖的临时副本，核对锁文件一致，并记录实际 Node、npm、TypeScript 和 Git 版本。每项独立采集，保留首次失败输出；复跑使用新的采集名。

```bash
cd "$W/fixed"
cmp package-lock.json "$B/package-lock.json"
mkdir -p node_modules
cp -R "$B/node_modules/." node_modules/
test "$(git rev-parse HEAD)" = "$D_FIX"
test -z "$(git status --porcelain -uall)"
{ node -v; npm -v; ./node_modules/.bin/tsc -v; git --version; uname -sm; } > "$RAW/versions.txt"
capture named node --test --test-reporter=tap \
  --test-name-pattern='^FORMAL FIX C1-REPORT-(IS-DIR|PARENT-FILE)$' tests/gate-formal.test.ts
capture formal node --test tests/gate-formal.test.ts
capture legacy-targeted node --test tests/gate.test.ts tests/gate-environment.test.ts \
  tests/doctor-gate.test.ts tests/run-log.test.ts

export PF_LEGACY_OUT="$RAW" PF_LEGACY_FIXTURE="$W/legacy-fixture"
export PF_LEGACY_BASE="$W/old" PF_LEGACY_FIX="$W/fixed"
git -C "$OLD" show "$V_ORIG:$OLD_EV/fixtures/probe-legacy.mjs" |
  sed -e 's/^const OUT = .*$/const OUT = process.env.PF_LEGACY_OUT;/' \
      -e 's/^const BASE = .*$/const BASE = process.env.PF_LEGACY_FIXTURE;/' \
      -e 's/^const A = .*$/const A = process.env.PF_LEGACY_BASE;/' \
      -e 's/^const D = .*$/const D = process.env.PF_LEGACY_FIX;/' > "$RAW/legacy.mjs"
capture legacy node "$RAW/legacy.mjs"
capture comparator jq -e '.summary.cases==7 and .summary.pass==7 and .summary.fail==0
  and .summary.comparator.verdict=="detected"' "$RAW/legacy-records.json"

capture typecheck npm run typecheck
capture build npm run build
capture test npm test
capture docs npm run docs:check
capture check npm run check
capture diff-objects git diff --check "$A_FIX" "$D_FIX"
capture diff-worktree git diff --check
git status --porcelain -uall > "$RAW/final-status.txt"
test ! -s "$RAW/final-status.txt"
test "$(git rev-parse HEAD)" = "$D_FIX"
```

`quality.md` 为每个命令列出工作目录、对象、退出码、原件位置和测试通过/失败/跳过分母。两条具名测试必须实际执行；七组旧入口还须通过比较器的新增字段灵敏度对照。builder 报告的 25/25、35/35 和 1154/1154 只用于对照。`npm test` 与 `npm run check` 各自有独立日志。任何缺项、跳过、断言失败、夹具异常或差异均写入结论。

## 五、交件与收口

交付层把 `$RAW` 的原件归档至 `docs/engineering/evidence/PF-GATE-01B-FIX-AUD/raw/`。需要压缩时保留解压后的字节及其 SHA-256。审计员另交 `preflight.md`、`chain.md`、`quality.md` 和 `provenance.md`。在 `provenance.md` 中记录完整对象、U、输入与证据 blob、实际执行器/模型、会话及父会话、上下文来源、开始结束时间、失败或换席尝试、与 builder 的关系。预算别名不足以确认独立性。

给 lead 的三份意见分别使用下表的唯一引用，绑定 `objectVersion=D_FIX`、真实 `actorRef`、对应的 **builder** `evidencePath/evidenceBlob`、本次审计原件定位、`observed`、`counterEvidence` 及 `decision=confirm|reject|unverified`。

| reviewRef | criterionId / checkId | caseId | builder 证据 |
|---|---|---|---|
| PF-GATE-01B-FIX-AUD-R1 | F-01 / REPORT-PATH-PREFLIGHT | C1-REPORT-IS-DIR | `docs/engineering/evidence/PF-GATE-01B-FIX/observations.json` |
| PF-GATE-01B-FIX-AUD-R2 | F-01 / NO-SIDE-EFFECT | C1-REPORT-PARENT-FILE | `docs/engineering/evidence/PF-GATE-01B-FIX/observations.json` |
| PF-GATE-01B-FIX-AUD-R3 | F-02 / LEGACY-REGRESSION | FIRST-COMMITS-LATER | `docs/engineering/evidence/PF-GATE-01B-FIX/regression.md` |

回执 `docs/engineering/tasks/交付-PF-GATE-01B-FIX-AUD.md` 填 `doc_type: delivery_receipt`、`owner: independent-auditor`、实际日期及 `verified_against: 6d7cc6d448ce73882f8959c9187216d5dc38332d`。按 JSON 指定章节交齐，`Review conclusion` 首行取 `ACCEPTED`、`CHANGES_REQUESTED`、`BLOCKED` 之一，明确结论仅覆盖本次 FIX 复审。逐条标示实测、历史原件、推断和未验证。经验节写明候选采纳或拒绝理由；确有新增才交专属 GEN 提案。

**原 C4 仍为 lead/独立 ops 的收口条件。** 在原探测窗口，真实仓外 `approvals` 与 `archive` 两端均需独立保管人提供真实路径、身份、时间和前后清单，并关联执行器的仓内正对照与两端拒写原件。本包将它列入“未验证”和“需要人工复核”。builder 或 auditor 的 `EPERM`、夹具签发、事后空目录及本次 FIX 复审意见均不能关闭 C4。

**审计包最终核验由 lead 在 V 执行。** `delivery.base=HEAD` 是派单约定，实际对照基线固定为 U。V 的完整 SHA 在提交形成后由交付层回传，在仓外保存核验输出，避免回执自引用。以下命令在审计仓运行。

```bash
cd "$AUD"
V=$(git rev-parse HEAD)
test "$(git rev-parse "$V^")" = "$U"
test "$(git rev-parse "$U^")" = "$D_FIX"
git diff --exit-code "$U" "$V" -- "$T" "$BOOK"
git -c core.quotePath=false diff --name-only "$U" "$V" > "$W/audit-delivery-paths.txt"
while IFS= read -r path; do
  case "$path" in
    "$REC"|"$EV"/*|docs/engineering/experience/GEN-PF-GATE-01B-FIX-AUD.md) ;;
    *) printf '越界路径 %s\n' "$path" >&2; exit 1 ;;
  esac
done < "$W/audit-delivery-paths.txt"
git rev-parse "$V:$REC"
git ls-tree -r "$V" -- "$EV"
test -z "$(git status --porcelain -uall)"
rc=0
node src/cli.ts check-return --repo=. --task="$T" --receipt="$REC" \
  --base="$U" --json > "$W/audit-return.json" 2> "$W/audit-return.stderr" || rc=$?
printf '%s\n' "$rc" > "$W/audit-return.exit"
test "$rc" -eq 0
jq -e '.summary.errors == 0' "$W/audit-return.json"
```

**builder 包最终 `check-return` 单独归 lead。** lead 收齐独审、C4 见证和真实来源原件后，在可信来源环境建立闭合 provenance manifest，把三份意见绑定到实际执行人与原件，仅更新 builder 回执。随后在 builder 最终回执提交运行下列命令，记录实际 HEAD、退出码、errors 和 warnings。原包裁决由 lead 据此更新。

```bash
cd /Applications/My_everything/dsh/project-flow-gate01b-fix
git rev-parse HEAD
node src/cli.ts check-return --repo=. \
  --task=docs/engineering/tasks/PF-GATE-01B-FIX.task.json \
  --receipt=docs/engineering/tasks/交付-PF-GATE-01B-FIX.md \
  --base=6c863dd5791a71621b3365f28ead7b32b29428e9 --json
```

builder 最终核验要求 exit 0、`summary.errors=0`。lead 使用真实来源根执行此步；审计测试用的临时 `FLOW_HOME` 仅属于夹具。审计回执只登记已发生的事实。
