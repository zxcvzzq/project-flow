# PF-GATE-01A 环境身份断言 schema（v1，冻结草案）

- 状态：FROZEN_FOR_PACKAGE（由 `docs/engineering/tasks/PF-GATE-01A.task.json` 冻结；实现前不得改动本文件）
- 范围：`flow gate` 在运行任何项目步骤之前，用只读检查核对获准环境；不启动、不修复目标。
- 设计原则：没有 `environment` 块的 `gate.json` 必须与旧版逐字节同义；有 `environment` 块时，检查先于步骤，失败即停。

## 1. 配置位置与兼容性

`environment` 是 `gate.json` 顶层的可选对象。缺省时：

- 不执行环境检查；
- 步骤继承当前进程环境；
- 报告不出现 `environment` 字段；
- 现有 `gate.test.ts` 的输入、输出、退出码和报告形状不变。

存在时，启用检查、环境净化和报告字段。`gate.json` 的 `configHash` 自然覆盖本块；正式派单的 seal 通过保护 `gate.json` 绑定批准值。

## 2. 配置 schema

```json
{
  "steps": [
    { "id": "check", "name": "check", "command": "npm run check", "timeoutMs": 180000 }
  ],
  "environment": {
    "id": "kie-gate-isolated-20261205",
    "inheritEnv": ["PATH", "HOME", "TMPDIR", "LANG"],
    "vars": { "KIE_ENV": "test" },
    "recheckBeforeEachStep": true,
    "checks": [
      {
        "id": "compose-project",
        "command": "docker compose -p kie-e2e-td01 ps --format json",
        "expectContains": ["kie-e2e-td01"],
        "timeoutMs": 15000
      },
      {
        "id": "db-identity",
        "command": "docker exec kie-e2e-pg psql -Atc 'select current_database(), current_user, inet_server_port()'",
        "expectContains": ["kie_test|kie|8811"]
      }
    ]
  }
}
```

字段规则：

- `id`：非空字符串，`^[A-Za-z0-9._-]+$`，标识获准环境；只用于报告，不参与授权判断。
- `checks`：非空数组，按声明顺序执行。每项：
  - `id`：非空，同一环境内唯一，字符集同上；
  - `command`：非空 shell 字符串，工作目录为项目根；调用方视为受信的只读检查；
  - `expectContains`：可选字符串数组，每项非空；全部须出现在 stdout 中；
  - `expectNotContains`：可选字符串数组，每项非空；任一项出现在 stdout 中即失败；
  - 两者可同时省略；此时只以退出码判断；
  - `timeoutMs`：可选正整数，默认 `15000`。
- `recheckBeforeEachStep`：可选布尔，默认 `true`。为 `true` 时，在每个步骤（含第一步）之前重跑全部检查；为 `false` 时只在第一步之前跑一次。
- `inheritEnv`：可选字符串数组，默认
  `["PATH","HOME","TMPDIR","TMP","TEMP","LANG","LC_ALL","SHELL","SYSTEMROOT","COMSPEC","PATHEXT"]`。
  只继承这些变量；不读取项目 `.env`，不把未列出的宿主变量传给检查或步骤。
- `vars`：可选对象，值必须是字符串；覆盖同名继承值。用于显式给出获准环境的非秘密配置。
- `PATH` 必须能由 `inheritEnv` 或 `vars` 提供；否则配置错误。
- 未知字段、错误类型、重复 check id、空 checks、非法超时均按配置错误处理：退出码 `2`，不执行任何检查或步骤。

## 3. 执行顺序与失败语义

存在 `environment` 时：

1. 解析并校验 `gate.json`；失败退出 `2`。
2. 构造净化环境 `env = inheritEnv ∩ process.env + vars`。
3. 在第一步之前执行全部检查，记为 `phase: "pre"`。
4. 任一检查非零退出、超时、启动失败或期望文本不匹配：环境失败，立即停止检查；当前步骤及全部后续步骤标记 `skipped`；不执行任何步骤；写报告；退出 `1`。
5. 检查通过后执行第一步；若 `recheckBeforeEachStep` 为 `true`，在第二步前以 `phase: "before:<stepId>"` 重跑全部检查。重跑失败时，该步骤及后续步骤全部 `skipped`，此前已完成的步骤保留其状态；写报告；退出 `1`。
6. 所有检查与步骤通过：报告 `ok: true`，退出 `0`。

约束：

- 检查失败不是用法/配置错误，退出码是 `1`，不是 `2`。
- 不自动启动、重启、迁移、修复或重建目标；检查只观察。
- 检查与步骤使用同一个净化环境；步骤不得回读宿主 `.env` 或未列入 `inheritEnv` 的变量。
- 中途环境漂移由 `recheckBeforeEachStep` 检出；不允许“第一步通过后一直放行”。
- 报告在环境失败时仍写出，作为失败证据。
- 若 `environment` 缺省，以上全部不生效，保持旧行为。

## 4. 报告 schema

`GateReport` 增加可选字段：

```json
{
  "environment": {
    "id": "kie-gate-isolated-20261205",
    "status": "passed",
    "recheckBeforeEachStep": true,
    "checks": [
      {
        "id": "compose-project",
        "phase": "pre",
        "status": "passed",
        "exitCode": 0,
        "durationMs": 12,
        "stdoutTail": "kie-e2e-td01",
        "stderrTail": ""
      }
    ]
  }
}
```

- `status`：`passed` | `failed`。
- `checks`：每次检查尝试一条；重跑会产生多条，`phase` 区分 `pre` 与 `before:<stepId>`。
- `exitCode`：超时、信号或启动失败为 `null`。
- `stdoutTail`/`stderrTail`：沿用 gate 的 4000 字符尾部截断。
- 环境失败时，`steps` 中未执行项仍为 `skipped`，`exitCode: null`，`durationMs: 0`。
- 无 `environment` 块时，报告不得出现该字段（避免旧消费者误判）。

`--dry-run` 只预览，不执行检查：

```json
{
  "dryRun": true,
  "environment": {
    "id": "kie-gate-isolated-20261205",
    "recheckBeforeEachStep": true,
    "checks": [{ "id": "compose-project", "command": "...", "timeoutMs": 15000 }]
  }
}
```

## 5. 验收反例与证据

每例绑定输入配置、退出码、报告片段和副作用哨兵：

1. **正例**：两个检查通过、两个步骤依次执行，报告 `environment.status=passed`，步骤写入顺序正确。
2. **错 project / 错端口 / 错卷 / 同名不同 DB**：检查 stdout 与期望不符；步骤哨兵不存在；退出 `1`。
3. **宿主 `.env` 覆盖**：项目根放 `.env`，其中 `DATABASE_URL` 为坏值；步骤打印的 `DATABASE_URL` 为空/未定义，检查不读取该文件。
4. **中途漂移**：第一个步骤改变标记文件，第二步前的重跑检查失败；第一步哨兵存在，第二步及后续哨兵不存在；退出 `1`。
5. **配置错误**：非法 `environment` 使退出 `2`，检查与步骤均未执行。
6. **旧路径**：无 `environment` 的配置与现有 gate 测试逐项一致。

真实 Compose/DB 目标不在本包内启动；本包用夹具证明执行顺序、环境净化和失败边界。正式目标的只读实测属于 `PF-GATE-01B` 的正式运行证据。
