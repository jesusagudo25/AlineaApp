// Local-only integration: native Identity validation, isolated PostgreSQL and CDP virtual authenticators.
// Private keys and OTP stay in process memory. No traces, videos or credential dumps.
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const { chromium } = require('../frontend/node_modules/playwright');
const root = path.resolve(__dirname, '..'), baseURL = 'http://localhost:5179';
const config = JSON.parse(fs.readFileSync(path.join(root, '.local/auth-v22/runtime.json'), 'utf8'));
const evidence = path.join(root, 'docs/evidence/auth-v22'); fs.mkdirSync(evidence, { recursive: true });
const checks = []; let phase = 'startup';
function check(condition, name) { if (!condition) throw new Error(name); checks.push(name); }
function database(sql) {
  const db = config.browser.match(/Database=(alinea02d_browser_[a-z0-9]+);/)?.[1];
  if (!db) throw new Error('Isolated database required');
  const result = cp.spawnSync('docker', ['exec', '-i', 'alinea-local-postgres-1', 'sh', '-c', `psql -U "$POSTGRES_USER" -d ${db} -v ON_ERROR_STOP=1 -q`], { input: sql, windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] });
  if (result.status !== 0) throw new Error('Isolated state change failed');
}
async function post(context, route, data) {
  const csrf = await (await context.request.get('/api/auth/csrf')).json();
  return context.request.post('/api/auth' + route, { data, headers: { 'X-CSRF-TOKEN': csrf.token, Origin: baseURL } });
}
async function virtual(context, page) {
  const cdp = await context.newCDPSession(page); await cdp.send('WebAuthn.enable');
  const add = async () => (await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } })).authenticatorId;
  return { cdp, add, id: await add() };
}
async function otp(page, context, phone, register) {
  await page.goto('/'); await page.getByRole('button', { name: 'Usar código por correo', exact: true }).click();
  if (register) await page.getByRole('button', { name: 'Registrarme', exact: true }).click();
  await page.locator('#phone').fill(phone);
  const response = page.waitForResponse(r => r.url().endsWith('/api/auth/otp/request') && r.request().method() === 'POST');
  await page.locator('button[type=submit]').click();
  const request = await (await response).json();
  const inbox = await context.request.get('/api/development/email/' + request.challengeId, { headers: { 'X-Local-Email-Inbox': config.inboxKey } });
  check(inbox.ok(), register ? 'local email initial access' : 'local email recovery');
  const message = await inbox.json(); await page.locator('#code').fill(message.code); message.code = '';
  await page.locator('button[type=submit]').click();
  if (register) { await page.locator('#name').fill('Piloto Passkeys'); await page.locator('button[type=submit]').click(); }
  await page.getByRole('button', { name: 'Registrar gasto', exact: true }).waitFor();
}
async function addUI(page, name) {
  await page.locator('#passkey-name').fill(name);
  await page.getByRole('button', { name: 'Añadir Passkey', exact: true }).click();
  await page.getByText('Passkey lista. Ya puedes usarla para entrar.', { exact: true }).waitFor();
}
async function loginOptions(context, purpose = 'login') {
  const response = await post(context, `/passkeys/${purpose}/options`, {});
  check(response.ok(), `${purpose} options available`); return response.json();
}
async function signed(page, options, discoverable = false) {
  return page.evaluate(async ({ options, discoverable }) => {
    if (discoverable) options.allowCredentials = [];
    const credential = await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) });
    return credential.toJSON();
  }, { options, discoverable });
}
async function finish(context, options, credential, expected = 400, purpose = 'login') {
  const response = await post(context, `/passkeys/${purpose}/finish`, { ceremonyId: options.ceremonyId, credentialJson: JSON.stringify(credential) });
  check(response.status() === expected, `${purpose} expected HTTP ${expected}`);
  return response;
}
async function logout(context) { check((await post(context, '/logout', {})).ok(), 'server logout'); }
async function run() {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } }), page = await context.newPage();
    page.setDefaultTimeout(15000);
    const device = await virtual(context, page);
    await page.goto('/'); await page.getByRole('heading', { name: 'Bienvenido de nuevo.' }).waitFor(); await page.evaluate(() => document.fonts.ready);
    const status = await (await context.request.get('/api/auth/status')).json(); check(status.passkeysEnabled && status.deliveryMode === 'local-email', 'strict local-only providers');
    await page.screenshot({ path: path.join(evidence, 'mobile-access.png') });
    phase = 'OTP and first passkey'; const initialOtpAt = Date.now();
    await otp(page, context, '+999000000401', true);
    const userId = (await (await context.request.get('/api/auth/session')).json()).id;
    await page.getByRole('button', { name: 'Activar Passkey', exact: true }).click();
    await addUI(page, 'Mi teléfono'); check(true, 'real Identity registration using virtual authenticator');
    await page.screenshot({ path: path.join(evidence, 'mobile-activation.png') });
    const credentialsA = (await device.cdp.send('WebAuthn.getCredentials', { authenticatorId: device.id })).credentials;
    await device.cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId: device.id }); device.id = await device.add();
    phase = 'multiple passkeys'; await addUI(page, 'Llave de respaldo');
    await page.getByRole('button', { name: 'Cerrar panel', exact: true }).click(); await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
    await page.locator('.passkey-list li').nth(1).waitFor(); check(await page.locator('.passkey-list li').count() === 2, 'multiple credentials for one account');
    const first = page.locator('.passkey-list li').filter({ hasText: 'Mi teléfono' }); await first.getByRole('button', { name: 'Cambiar nombre' }).click();
    await page.locator('#passkey-rename').fill('Mi iPhone'); await page.getByRole('button', { name: 'Guardar nombre' }).click();
    await page.getByText('Nombre actualizado.', { exact: true }).waitFor();
    await page.locator('.passkey-security').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(evidence, 'mobile-security.png') });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('.passkey-security').evaluate(element => window.scrollTo(0, element.getBoundingClientRect().top + scrollY - 24));
    await page.screenshot({ path: path.join(evidence, 'desktop-security.png') });
    await logout(context); await page.goto('/'); await page.getByRole('button', { name: 'Entrar con Passkey', exact: true }).waitFor();
    await page.screenshot({ path: path.join(evidence, 'desktop-access.png') });
    phase = 'passwordless login'; await page.getByRole('button', { name: 'Entrar con Passkey', exact: true }).click(); await page.getByRole('button', { name: 'Registrar gasto', exact: true }).waitFor();
    check((await (await context.request.get('/api/auth/session')).json()).id === userId, 'passwordless session belongs to original account');
    await logout(context);
    phase = 'invalid signatures and origins';
    for (const mutation of ['signature', 'origin', 'rp', 'uv']) {
      const options = await loginOptions(context); let credential;
      if (mutation === 'uv') await device.cdp.send('WebAuthn.setResponseOverrideBits', { authenticatorId: device.id, isBadUV: true });
      credential = await signed(page, options.options);
      if (mutation === 'signature') { const data = Buffer.from(credential.response.signature, 'base64url'); data[0] ^= 1; credential.response.signature = data.toString('base64url'); }
      if (mutation === 'origin') { const data = JSON.parse(Buffer.from(credential.response.clientDataJSON, 'base64url')); data.origin = 'https://evil.invalid'; credential.response.clientDataJSON = Buffer.from(JSON.stringify(data)).toString('base64url'); }
      if (mutation === 'rp') { const data = Buffer.from(credential.response.authenticatorData, 'base64url'); data[0] ^= 1; credential.response.authenticatorData = data.toString('base64url'); }
      await finish(context, options, credential); check((await context.request.get('/api/auth/session')).status() === 401, `rejected ${mutation} cannot create session`);
      if (mutation === 'uv') await device.cdp.send('WebAuthn.setResponseOverrideBits', { authenticatorId: device.id, isBadUV: false });
    }
    phase = 'expiry replay device';
    let options = await loginOptions(context), credential = await signed(page, options.options);
    if (!/^[0-9a-f-]{36}$/.test(options.ceremonyId)) throw new Error('Invalid ceremony ID');
    database(`UPDATE "PASSKEY_CEREMONIES" SET "ExpiresAt"=now()-interval '1 minute' WHERE "Id"='${options.ceremonyId}';`);
    await finish(context, options, credential); check(true, 'expired signed challenge rejected');
    options = await loginOptions(context); credential = await signed(page, options.options);
    const stranger = await browser.newContext({ baseURL }); await finish(stranger, options, credential); await stranger.close();
    await finish(context, options, credential, 200); await finish(context, options, credential); check(true, 'one-time consumption and device binding');
    phase = 'foreign credential';
    const other = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } }), otherPage = await other.newPage(); const otherDevice = await virtual(other, otherPage);
    await otp(otherPage, other, '+999000000402', true); await otherPage.getByRole('button', { name: 'Activar Passkey', exact: true }).click(); await addUI(otherPage, 'Otro dispositivo');
    options = await loginOptions(context, 'reauth'); credential = await signed(otherPage, options.options, true);
    await finish(context, options, credential, 400, 'reauth'); check(true, 'valid foreign credential cannot reverify this account');
    phase = 'recent verification';
    if (!/^[a-zA-Z0-9-]{1,450}$/.test(userId)) throw new Error('Invalid synthetic user');
    database(`UPDATE "AUTH_SESSIONS" SET "VerifiedAt"=now()-interval '6 minutes' WHERE "UserId"='${userId}' AND "RevokedAt" IS NULL;`);
    check((await post(context, '/passkeys/register/options', {})).status() === 403, 'sensitive operations require recent verification');
    await page.goto('/'); await page.getByRole('button', { name: 'Ajustes', exact: true }).click(); await page.getByRole('button', { name: 'Verificar con Passkey' }).click();
    await page.getByText('Identidad verificada.', { exact: true }).waitFor(); check(true, 'existing passkey reverifies current session');
    phase = 'credential revocation';
    await page.locator('.passkey-list li').filter({ hasText: 'Mi iPhone' }).getByRole('button', { name: 'Eliminar', exact: true }).click(); await page.getByRole('button', { name: 'Sí, eliminar' }).click();
    await page.getByText('Passkey eliminada.', { exact: true }).waitFor();
    const credentialsB = (await device.cdp.send('WebAuthn.getCredentials', { authenticatorId: device.id })).credentials;
    await logout(context); await device.cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId: device.id }); device.id = await device.add();
    for (const saved of credentialsA) await device.cdp.send('WebAuthn.addCredential', { authenticatorId: device.id, credential: saved });
    options = await loginOptions(context); credential = await signed(page, options.options); await finish(context, options, credential); check(true, 'revoked credential rejected cryptographically by Identity lookup');
    await device.cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId: device.id }); device.id = await device.add();
    for (const saved of credentialsB) await device.cdp.send('WebAuthn.addCredential', { authenticatorId: device.id, credential: saved });
    await page.goto('/'); await page.getByRole('button', { name: 'Entrar con Passkey', exact: true }).click(); await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
    await page.getByRole('button', { name: 'Eliminar', exact: true }).click(); await page.getByRole('button', { name: 'Sí, eliminar' }).click();
    await page.getByRole('heading', { name: 'Bienvenido de nuevo.' }).waitFor(); check((await context.request.get('/api/auth/session')).status() === 401, 'revocation terminates credential-backed sessions');
    phase = 'blocked account';
    const env = { ...process.env, ASPNETCORE_ENVIRONMENT: 'Testing', Database__ConnectionString: config.browser, Database__ApplyMigrationsOnStartup: 'false', Auth__OtpKey: config.otpKey, ALINEA_ADMIN_PHONE: '+999000000402' };
    const disabled = cp.spawnSync('dotnet', [path.join(root, 'backend/Alinea.Api/bin/AuthV22/net10.0/Alinea.Api.dll'), '--disable-user'], { env, windowsHide: true, stdio: 'ignore' });
    check(disabled.status === 0, 'local administrative block'); check((await other.request.get('/api/auth/session')).status() === 401, 'blocked account session rejected');
    options = await loginOptions(other); credential = await signed(otherPage, options.options); await finish(other, options, credential); check(true, 'blocked account cannot sign in with old passkey');
    await other.close();
    phase = 'email recovery'; while (Date.now() - initialOtpAt < 62000) await page.waitForTimeout(1000);
    await otp(page, context, '+999000000401', false); check((await (await context.request.get('/api/auth/session')).json()).id === userId, 'email recovery keeps the same account');
    await context.close();
    const compact = await browser.newContext({ baseURL, viewport: { width: 320, height: 740 } }); const compactPage = await compact.newPage(); await compactPage.goto('/'); await compactPage.getByRole('heading', { name: 'Bienvenido de nuevo.' }).waitFor();
    check(await compactPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'compact access has no horizontal overflow'); await compactPage.screenshot({ path: path.join(evidence, 'compact-access.png') }); await compact.close();
    fs.writeFileSync(path.join(evidence, 'playwright-result.json'), JSON.stringify({ virtualAuthenticator: true, physicalFaceIdTested: false, realMessages: 0, checks }, null, 2) + '\n');
    console.log(`Passkeys: ${checks.length} local assertions passed with native Identity and isolated PostgreSQL. Virtual authenticator only.`);
  } finally { await browser.close(); }
}
run().catch(() => { console.error(`Passkey verification failed at phase: ${phase}; credential details suppressed.`); process.exitCode = 1; });
