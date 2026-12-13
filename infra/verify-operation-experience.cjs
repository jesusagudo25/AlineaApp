// 03.2B: new synthetic PostgreSQL cluster, native API/Vite, no habitual config or Docker.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const net = require('node:net');
const root = path.resolve(__dirname, '..');
const web = path.join(root, 'frontend');
const evidence = path.join(root, 'docs/evidence/phase032b');
const run = path.join(root, '.local/phase032b/runs', crypto.randomUUID());
const pgBin = path.join(root, '.local/phase032a/runtime/pgsql/bin');
const data = path.join(run, 'data');
fs.mkdirSync(run, { recursive: true }); fs.mkdirSync(evidence, { recursive: true });
const password = crypto.randomBytes(32).toString('hex');
const inboxKey = crypto.randomBytes(32).toString('hex');
const passwordFile = path.join(run, 'password.txt');
fs.writeFileSync(passwordFile, password);
const port = 55433, apiPort = 5086, webPort = 5178;
const env = { ...process.env, PGPASSWORD: password };
const children = new Set(); let started = false;
const results = { syntheticOnly: true, dockerStarted: false, runDirectory: path.relative(root, run), port, apiPort, webPort, checks: {} };
const integratedOnly = process.argv.includes('--integrated-only');
const skipBackend = integratedOnly || process.argv.includes('--skip-backend');
if (skipBackend) {
  const previous = JSON.parse(fs.readFileSync(path.join(evidence, 'environment.json'), 'utf8'));
  const checks = { ...previous.reusedChecks, ...previous.checks };
  if (checks['backend-tests'] !== 0 || integratedOnly && checks['frontend-tests'] !== 0) throw new Error('Passing scoped evidence required before continuation.');
  results.reusedChecks = { 'backend-tests': 0, ...(integratedOnly ? { 'frontend-tests': 0 } : {}), sourceRunDirectory: previous.reusedChecks?.sourceRunDirectory ?? previous.runDirectory };
}
function pg(name, args) {
  // A server launched by pg_ctl can inherit Windows pipe handles. Use a file,
  // otherwise spawnSync may wait for the live server to close those handles.
  const log = fs.openSync(path.join(run, 'postgres-commands.log'), 'a');
  const result = cp.spawnSync(path.join(pgBin, name + '.exe'), args, { env, windowsHide: true, stdio: ['ignore', log, log] });
  fs.closeSync(log);
  if (result.status !== 0) throw new Error('Isolated PostgreSQL command failed: ' + name);
}
function command(name, executable, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = cp.spawn(executable, args, { cwd: root, env, windowsHide: true, ...options }); let output = ''; children.add(child);
    child.stdout.on('data', chunk => { output += chunk; }); child.stderr.on('data', chunk => { output += chunk; });
    child.on('error', reject); child.on('exit', code => {
      children.delete(child); results.checks[name] = code;
      fs.writeFileSync(path.join(evidence, name + '.txt'), output.replace(/\x1b\[[0-9;]*m/g, ''));
      console.log(name + ': exit ' + code);
      if (code === 0) resolve(); else reject(new Error(name + ' failed; see scoped evidence.'));
    });
  });
}
async function freePort(value) {
  await new Promise((resolve, reject) => { const server = net.createServer(); server.once('error', reject); server.listen(value, '127.0.0.1', () => server.close(resolve)); });
}
async function ready(url) {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) { try { if ((await fetch(url, { signal: AbortSignal.timeout(2000) })).ok) return; } catch {} await new Promise(r => setTimeout(r, 300)); }
  throw new Error('Isolated service did not become ready.');
}
function service(executable, args, serviceEnv, cwd, name) {
  const log = fs.openSync(path.join(run, name + '.log'), 'a');
  const child = cp.spawn(executable, args, { cwd, env: serviceEnv, windowsHide: true, stdio: ['ignore', log, log] }); children.add(child); fs.closeSync(log);
  child.on('exit', () => children.delete(child)); return child;
}
async function main() {
  for (const value of [port, apiPort, webPort]) await freePort(value);
  if (!fs.existsSync(path.join(pgBin, 'initdb.exe'))) throw new Error('Portable PostgreSQL 18 runtime required; see 03.2A.');
  pg('initdb', ['-D', data, '-U', 'alinea032b', '-A', 'scram-sha-256', '--pwfile=' + passwordFile, '--encoding=UTF8', '--locale=C']);
  pg('pg_ctl', ['-D', data, '-l', path.join(run, 'postgres.log'), '-o', '-h 127.0.0.1 -p ' + port, '-w', 'start']); started = true;
  for (const database of ['alinea032b_tests', 'alinea032b_browser']) pg('createdb', ['-h', '127.0.0.1', '-p', String(port), '-U', 'alinea032b', database]);
  const connection = database => `Host=127.0.0.1;Port=${port};Database=${database};Username=alinea032b;Password=${password};SSL Mode=Disable`;
  if (!skipBackend) await command('backend-tests', 'dotnet', ['test', 'tests/Alinea.Api.Tests', '--no-restore', '--filter', 'FullyQualifiedName~OperationExperienceTests|FullyQualifiedName~FinancialIntegrityDiagnosticTests|FullyQualifiedName~PlanningTests|FullyQualifiedName~TransactionTests', '--logger', 'console;verbosity=minimal'], {
    env: { ...env, ALINEA_TEST_CONNECTION: connection('alinea032b_tests'), Auth__DataProtectionPath: path.join(run, 'test-keys'), ALINEA_DIAGNOSTIC_EVIDENCE: path.join(evidence, 'scenario.json') }
  });
  if (!integratedOnly) await command('frontend-tests', process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--maxWorkers=2'], { cwd: web });
  await command('typecheck', process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit'], { cwd: web });
  await command('frontend-build', process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { cwd: web });
  const appEnv = { ...env, ASPNETCORE_ENVIRONMENT: 'Testing', ASPNETCORE_URLS: `http://127.0.0.1:${apiPort}`, Database__ConnectionString: connection('alinea032b_browser'), Database__ApplyMigrationsOnStartup: 'true',
    Auth__OtpKey: crypto.randomBytes(32).toString('hex'), Auth__DataProtectionPath: path.join(run, 'browser-keys'), Auth__AllowInsecureLocalHttp: 'true', Auth__OtpChannel: 'Sms',
    Sms__Provider: 'DevelopmentMailbox', Sms__DevelopmentInboxKey: inboxKey, Sms__Brevo__SendingEnabled: 'false', Sms__Brevo__ApiKey: '', Email__Provider: 'Disabled', Email__SendingEnabled: 'false', WebAuthn__Enabled: 'false' };
  const dll = path.join(root, 'backend/Alinea.Api/bin/Debug/net10.0/Alinea.Api.dll');
  for (const phone of ['+999000000501', '+999000000502']) await command('synthetic-authorization-' + phone.slice(-1), 'dotnet', [dll, '--allow-phone'], { cwd: path.dirname(dll), env: { ...appEnv, ALINEA_ADMIN_PHONE: phone } });
  service('dotnet', [dll], appEnv, path.dirname(dll), 'api');
  service(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'], { ...env, API_PROXY_TARGET: `http://127.0.0.1:${apiPort}` }, web, 'vite');
  await ready(`http://127.0.0.1:${apiPort}/health/ready`); await ready(`http://127.0.0.1:${webPort}`);
  console.log('Isolated API and Vite ready. Starting one mobile and one desktop journey.');
  await command('integrated-tests', process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--config', 'playwright.operations.config.ts'], { cwd: web, env: { ...env, ALINEA_TEST_INBOX_KEY: inboxKey } });
}
main().catch(error => { console.error(error.message); results.failure = error.message; process.exitCode = 1; }).finally(async () => {
  for (const child of [...children]) { child.kill(); await new Promise(resolve => { if (child.exitCode !== null) resolve(); else child.once('exit', resolve); }); }
  if (started) { try { pg('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']); results.postgresStopped = true; } catch { results.postgresStopped = false; process.exitCode = 1; } }
  fs.writeFileSync(path.join(evidence, 'environment.json'), JSON.stringify(results, null, 2) + '\n');
});
