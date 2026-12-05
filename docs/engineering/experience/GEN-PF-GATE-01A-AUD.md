# GEN-PF-GATE-01A-AUD — 审计夹具里的 shell 引号嵌套会让“实现失败”变成假红

- 类型：通用经验提案（generic proposal）
- 来源：internal project (sanitized)
- 日期：2026-12-06

## 触发信号

审计/烟测 harness 用 `node -e "<JS>"` 生成待执行的 shell 命令，而 JS 里的文件名又用
`JSON.stringify(name)` 序列化（结果带双引号），整条命令再被外层双引号包住。

## 一句话结论

外层双引号与内层 JSON 双引号相互抵消，shell 把文件名当成裸标识符传给 JS，步骤以
`ReferenceError` 失败；这会被误读成被测实现失败。审计夹具应使用单引号文件名，或直接
用 argv 数组调用、不经过 shell。

## 证据

首轮独立 harness 中，同一份本应通过的夹具在 C4 控制例与 C5 `recheck=false` 例上报
`ReferenceError: step is not defined`，而环境检查本身通过；把 `writeFileSync("x.sentinel")`
改成 `writeFileSync('x.sentinel')` 后，同一 137 项矩阵从 5 项失败变为 0 项失败（完整红绿
见对应审计回执）。该失败与产品路径无关，是夹具命令字符串的引号缺陷。

## 适用范围

任何把 JS/JSON 序列化值嵌进 shell 字符串的审计、烟测、迁移或 CI 夹具；尤其是
`spawnSync(cmd, {shell:true})` 与 `node -e "..."` 组合。

## 失效条件

命令以 argv 数组直接传递（`shell:false`），或文件名/参数不含需要 shell 引号的字符，
或使用模板机制统一转义。

## 复核日期

2027-03-06
