#!/usr/bin/env node
/**
 * 依赖健康检查：
 * - npm audit --omit=dev --audit-level=high：有 high/critical 漏洞则失败；
 * - npm outdated：只报告，不让“有新版本”阻断 CI。
 */
import { spawnSync } from 'node:child_process';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const audit = spawnSync(npm, ['audit', '--omit=dev', '--audit-level=high'], {
  encoding: 'utf8',
  stdio: 'inherit',
});
if (audit.error !== undefined) {
  console.error(`npm audit 启动失败：${audit.error.message}`);
  process.exit(1);
}
if (audit.status !== 0) process.exit(audit.status ?? 1);

const outdated = spawnSync(npm, ['outdated'], { encoding: 'utf8' });
if (outdated.status === 1 && outdated.stdout.trim() !== '') {
  console.log('依赖有新版本（不阻断）：');
  console.log(outdated.stdout.trim());
} else if (outdated.error !== undefined) {
  console.log(`npm outdated 未执行：${outdated.error.message}`);
}
