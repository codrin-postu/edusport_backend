// Fails on any high or critical npm advisory except the ids in ALLOW (or passed as extra args).
// Usage: node scripts/audit-gate.js [--allow GHSA-xxxx ...]  (default allowlist below)
const { spawnSync } = require('node:child_process');

const DEFAULT_ALLOW = ['GHSA-mrhx-c7xc-m3w5'];
const args = process.argv.slice(2);
const allow = args[0] === '--allow' ? args.slice(1) : DEFAULT_ALLOW;

const run = spawnSync('npm', ['audit', '--json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
let report;
try {
  report = JSON.parse(run.stdout);
} catch {
  console.error('audit-gate: npm audit gave no JSON', run.stderr);
  process.exit(2);
}
if (report.error) {
  console.error('audit-gate: npm audit error', report.error);
  process.exit(2);
}

const bad = new Map();
for (const [name, v] of Object.entries(report.vulnerabilities ?? {})) {
  for (const via of v.via) {
    if (typeof via === 'string' || !['high', 'critical'].includes(via.severity)) continue;
    const id = (via.url ?? '').split('/').pop();
    if (!allow.includes(id)) bad.set(`${id} ${name}`, via.title);
  }
}
if (bad.size) {
  console.error('audit-gate: high/critical advisories not allowed:');
  for (const [k, t] of bad) console.error(`  ${k}: ${t}`);
  process.exit(1);
}
console.log(`audit-gate: no high/critical advisories outside the allowlist (${allow.join(', ') || 'none'})`);
