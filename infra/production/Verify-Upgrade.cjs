// Local synthetic rehearsal only. Reuses 02F.2 scripts and never deletes volumes.
const fs = require('node:fs'), cp = require('node:child_process'), assert = require('node:assert/strict'), crypto = require('node:crypto'), path = require('node:path');
const stateFile = '.local/phase03r1/rehearsal.json', evidence = 'docs/evidence/phase03r1';
const ops = 'alinea03r1-ops', project = 'alinea-restore-03r1-source';
fs.mkdirSync(path.dirname(stateFile), { recursive: true }); fs.mkdirSync(evidence, { recursive: true });
function run(args, input) {
  const r = cp.spawnSync('docker', args, { input, encoding: 'utf8', windowsHide: true, maxBuffer: 20e6 });
  fs.appendFileSync('.local/phase03r1/rehearsal.log', (r.stdout || '') + (r.stderr || ''));
  if (r.status !== 0) throw Error('Isolated operation failed; inspect private rehearsal log.');
  return r.stdout.trim();
}
let s = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {};
const save = () => fs.writeFileSync(stateFile, JSON.stringify(s, null, 2));
const bash = text => run(['exec', '-i', ops, 'bash', '-se'], text);
const sql = text => run(['exec', '-i', project + '-alinea-postgres-1', 'psql', '-X', '-U', 'postgres', '-d', 'alinea', '-At', '-v', 'ON_ERROR_STOP=1'], text);
const compose = app => `docker compose --project-directory '${app}' --env-file '${app}/.env' -f '${app}/compose.prod.yml' -f '${app}/compose.isolated.yml'`;
const op = (app, ...args) => run(['exec', ops, 'bash', app + '/scripts/alinea.sh', ...args]);
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
function snapshot() {
  // Compare all original columns, including categories, while allowing the two additions.
  const rows = sql(`SELECT format('SELECT %L,count(*),md5(coalesce(string_agg(md5((to_jsonb(t)-%s)::text),'''' ORDER BY md5((to_jsonb(t)-%s)::text)),'''')) FROM %I.%I t;',tablename,CASE WHEN tablename='CATEGORIES' THEN '''IconKey''-''ColorKey''' ELSE '''__no_column__''' END,CASE WHEN tablename='CATEGORIES' THEN '''IconKey''-''ColorKey''' ELSE '''__no_column__''' END,schemaname,tablename) FROM pg_tables WHERE schemaname='public' AND tablename<>'__EFMigrationsHistory' ORDER BY tablename;
\\gexec`);
  const keys = run(['exec', project + '-alinea-api-1', 'sh', '-c', 'cd /app/keys; find . -type f -exec sha256sum {} \\; | sort']);
  return { records: digest(rows), keys: digest(keys), tables: rows.split('\n').length };
}
function healthy() {
  const items = JSON.parse(run(['inspect', ...['postgres', 'api', 'frontend'].map(n => project + '-alinea-' + n + '-1')]));
  assert.ok(items.every(c => c.State.Health?.Status === 'healthy'));
  assert.ok(items.every(c => !Object.keys(c.NetworkSettings.Networks).includes('lab_net')));
  return items;
}
const mode = process.argv[2];
if (mode === 'setup') {
  assert.ok(!fs.existsSync(stateFile), 'Preserve the existing rehearsal; do not overwrite it.');
  const volume = 'alinea03r1_lab_20261212', external = 'alinea03r1_external_20261212';
  run(['volume','create',volume]); run(['volume','create',external]);
  s.root = run(['volume','inspect',volume,'--format','{{.Mountpoint}}']); s.app = s.root + '/apps/alinea'; s.project = project;
  run(['run','-d','--name',ops,'--mount',`type=volume,src=${volume},dst=${s.root}`,'--mount',`type=volume,src=${external},dst=/external-backup`,'--mount','type=bind,src=/var/run/docker.sock,dst=/var/run/docker.sock','alinea02f2-tools','tail','-f','/dev/null']);
  run(['exec',ops,'mkdir','-p',s.app]);
  run(['cp','artifacts/02f2-833efc608f39-r1/apps/alinea/.',ops+':'+s.app]);
  op(s.app,'install');
  bash(`umask 077; mkdir -p '${s.root}/keys'; age-keygen -o '${s.root}/keys/age.txt' >/dev/null 2>&1; age-keygen -y '${s.root}/keys/age.txt' > '${s.root}/keys/recipient'`);
  const recipient = run(['exec',ops,'cat',s.root+'/keys/recipient']);
  let env = fs.readFileSync('artifacts/02f2-833efc608f39-r1/apps/alinea/.env.example','utf8');
  const fields = { API_IMAGE:'alinea-api:02f2-833efc608f39', FRONTEND_IMAGE:'alinea-frontend:02f2-833efc608f39', POSTGRES_IMAGE:'alinea-postgres:02f2-833efc608f39', COMPOSE_PROJECT_NAME:project, WEB_SUBNET:'172.30.101.0/28',WEB_FRONTEND_IP:'172.30.101.2',WEB_API_IP:'172.30.101.3',CLOUDFLARED_IP:'172.30.101.10',AGE_RECIPIENT:recipient,BACKUP_DIR:s.root+'/backups',EXTERNAL_BACKUP_DIR:'/external-backup',BREVO_EMAIL_SENDING_ENABLED:'false' };
  env = env.split(/\r?\n/).map(l => Object.hasOwn(fields,l.split('=')[0]) ? l.split('=')[0]+'='+fields[l.split('=')[0]] : l).join('\n');
  run(['exec','-i',ops,'sh','-c',`cat > '${s.app}/.env'; chmod 600 '${s.app}/.env'`],env);
  run(['exec','-i',ops,'sh','-c',`cat > '${s.app}/compose.isolated.yml'`],`services:
  alinea-frontend:
    networks: !override
      web: { ipv4_address: '\${WEB_FRONTEND_IP}' }
networks:
  lab_net: !override
    internal: true
`);
  save(); console.log('New isolated rehearsal prepared; production not accessed.');
} else if (mode === 'start') {
  op(s.app,'start'); healthy(); s.oldSchema = sql('SELECT "MigrationId" FROM "__EFMigrationsHistory" ORDER BY 1;'); assert.equal(s.oldSchema.split('\n').length,7); save(); console.log('Previous ARM64 application healthy with seven migrations.');
} else if (mode === 'seed') {
  // Seed strictly synthetic legacy rows through SQL; no real accounts or OTP delivery.
  const source = fs.readFileSync('tests/Alinea.Api.Tests/CategoryAppearanceTests.cs','utf8');
  const seed = source.split('ExecuteSqlRawAsync("""')[1].split('""");')[0]; sql(seed);
  sql(`INSERT INTO "AspNetUserPasskeys" ("CredentialId","UserId","Data") VALUES (decode('01020304','hex'),'synthetic-legacy','{"synthetic":true}'::jsonb);
INSERT INTO "PAYMENT_CARDS" ("Id","Kind","CreditLimit","InitialDebt","OpeningDate","ClosingDay","PaymentDay","Used","UserId","Name","NormalizedName","IsActive","Version","CreatedAt","UpdatedAt") VALUES ('00000000-0000-0000-0000-000000000005','credit',100,10,'2026-11-10',20,5,false,'synthetic-legacy','Tarjeta previa','TARJETA PREVIA',true,'00000000-0000-0000-0000-000000000015',now(),now());`);
  s.before = snapshot(); save(); console.log('Synthetic financial rows and passkey record seeded; fingerprints recorded.');
} else if (mode === 'backup') {
  s.backup = op(s.app,'backup','--require-external').split('\n').at(-1); assert.ok(s.backup.startsWith(s.root+'/backups/')); save(); console.log('Encrypted backup and separate-volume checksum verified.');
} else if (mode === 'restore') {
  const restored = 'alinea-restore-03r1-pre'; op(s.app,'restore',s.backup,s.root+'/keys/age.txt',restored,'172.30.102');
  assert.ok(run(['exec',ops,'cat',s.app+'/restores/'+restored+'/RESTORE-VERIFIED']).includes('fingerprints match')); s.preRestoreVerified=true; save(); console.log('Real restore script verified all tables and Data Protection keys in a new project.');
} else if (mode === 'update') {
  const release = path.resolve(process.argv[3]); assert.ok(release.startsWith(path.resolve('artifacts')+path.sep));
  s.release = s.root+'/release'; run(['exec',ops,'mkdir','-p',s.release]); run(['cp',release+'/.',ops+':'+s.release]);
  // Install only the reviewed update entrypoint; all configuration and secrets stay in place.
  bash(`cp -p '${s.app}/scripts/alinea.sh' '${s.app}/.pre-03r1-alinea.sh'; cp '${s.release}/apps/alinea/scripts/alinea.sh' '${s.app}/scripts/alinea.sh'`);
  op(s.app,'update',s.release,'--hold-frontend');
  assert.equal(JSON.parse(run(['inspect',project+'-alinea-frontend-1']))[0].State.Status,'exited'); s.frontendHeldForValidation=true;
  assert.deepEqual(snapshot(),s.before);
  s.newSchema=sql('SELECT "MigrationId" FROM "__EFMigrationsHistory" ORDER BY 1;'); assert.equal(s.newSchema,s.oldSchema+'\n20261213015733_CategoryAppearance');
  s.checkpoint=bash(`find '${s.app}/.rollback' -mindepth 1 -maxdepth 1 -type d | sort | tail -1`);
  bash(`${compose(s.app)} up -d --no-deps --wait --wait-timeout 300 alinea-frontend`); healthy();
  save(); console.log('Real update completed; one additive migration, all original rows and keys preserved.');
} else if (mode === 'verify') {
  const beforeIds=healthy().map(c=>c.Id); const refused=cp.spawnSync('docker',['exec',ops,'bash',s.app+'/scripts/alinea.sh','rollback',s.checkpoint],{encoding:'utf8',windowsHide:true});
  assert.notEqual(refused.status,0); assert.ok(refused.stderr.includes('Schema changed')); assert.deepEqual(healthy().map(c=>c.Id),beforeIds);
  assert.deepEqual(snapshot(),s.before); assert.equal(sql('SELECT count(*) FROM "CATEGORIES" WHERE "IconKey" IS NULL AND "ColorKey" IS NULL;'),'1');
  const items=healthy(); const report={syntheticOnly:true,previousImages:'02f2-833efc608f39',newVersion:'03r1-20261212-01',emulatedArm64:true,physicalPiTested:false,previousMigrations:s.oldSchema.split('\n'),currentMigrations:s.newSchema.split('\n'),allOriginalRowsAndRelationshipsPreserved:true,dataProtectionKeysPreserved:true,passkeyRecordPreserved:true,legacyCategoryFallback:true,encryptedBackupAndSeparateVolumeChecksum:true,preUpdateRestoreVerified:s.preRestoreVerified,rollbackSchemaMismatchRefusedBeforeStopping:true,postgresImageReused:items.find(c=>c.Name.endsWith('postgres-1')).Config.Image==='alinea-postgres:02f2-833efc608f39',healthy:true,productionNetworkAttached:false,externalBackup:'Separate local named volume simulates external destination; not an off-host storage test'};
  fs.writeFileSync(evidence+'/upgrade.json',JSON.stringify(report,null,2)+'\n'); console.log('Update conservation and rollback refusal verified.');
} else if (mode === 'old-api-compatibility') {
  const before=snapshot();
  run(['exec','-i',ops,'sh','-c',`cat > '${s.app}/.old-api-compat.yml'`], 'services:\n  alinea-api:\n    image: alinea-api:02f2-833efc608f39\n');
  bash(`${compose(s.app)} -f '${s.app}/.old-api-compat.yml' up -d --no-deps --wait --wait-timeout 300 alinea-api`);
  healthy(); assert.deepEqual(snapshot(),before);
  assert.equal(sql('SELECT count(*) FROM "__EFMigrationsHistory";'),'8');
  const report=JSON.parse(fs.readFileSync(evidence+'/upgrade.json','utf8'));
  report.previousApiStartedAndReadyOnExpandedSchema=true;
  report.previousApiCompatibilityScope='Actual old ARM64 API startup/readiness and original row/key hashes; not a full old financial CRUD or physical Passkey test. Existing rollback still refuses differing migration history.';
  bash(`${compose(s.app)} up -d --no-deps --wait --wait-timeout 300 alinea-api`);
  healthy(); assert.deepEqual(snapshot(),before);
  report.newApiRestoredAfterCompatibilityProbe=true;
  report.frontendHeldForOperatorValidation=s.frontendHeldForValidation;
  fs.writeFileSync(evidence+'/upgrade.json',JSON.stringify(report,null,2)+'\n');
  console.log('Old API startup on expanded schema verified; new API restored; no Down executed.');
} else if (mode === 'stop') {
  for(const app of [s.app+'/restores/alinea-restore-03r1-pre',s.app]) bash(`${compose(app)} stop`);
  run(['stop',ops]); console.log('Only rehearsal containers stopped; volumes preserved.');
} else throw Error('Expected setup/start/seed/backup/restore/update/verify/stop');
