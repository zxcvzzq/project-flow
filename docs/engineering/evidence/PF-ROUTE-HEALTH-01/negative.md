# C2 反例：阻断不输出选择

同一允许清单增加有来源的合成政策阻断，negative.json 为 BLOCKED、NONE、recommendation null、suggestedOrder 空。其余 auth/security/authorization、缺值、时间和归属边界见 tests/route-health.test.ts、green.log。无调用、落盘配置或切换。
