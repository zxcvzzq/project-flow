// Read-only stand-in for a real Compose/PostgreSQL identity probe.
//
// It never starts or repairs a target: it only reads `.observed-target.json`
// from the gate project directory and prints the four identity facts a real
// read-only probe would observe (Compose project, published port, volume name,
// database identity). The gate's `environment.checks[].expectContains` then
// decides whether the observed facts are the approved ones.

import { readFileSync } from 'node:fs';

const observedPath = '.observed-target.json';

let observed;
try {
  observed = JSON.parse(readFileSync(observedPath, 'utf8'));
} catch (error) {
  process.stderr.write(`identity fixture cannot read ${observedPath}: ${error.message}\n`);
  process.exit(2);
}

// Quote each value: expectContains is a plain substring match, so an unquoted
// approved value such as `kie_pgdata` would also match `kie_pgdata_other`.
const lines = [
  `project="${observed.project}"`,
  `port="${observed.port}"`,
  `volume="${observed.volume}"`,
  `db="${observed.database}|${observed.user}|${observed.dbPort}"`,
];
process.stdout.write(`${lines.join('\n')}\n`);
