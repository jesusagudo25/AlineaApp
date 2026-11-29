// Explicit local-only verification. No traces, videos, OTP logs or real delivery.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('../frontend/node_modules/playwright');
const root = path.resolve(__dirname, '..');
const config = JSON.parse(fs.readFileSync(path.join(root, '.local/auth-v21/runtime.json'), 'utf8'));
const baseURL = 'http://127.0.0.1:5178';
const evidence = path.join(root, 'docs/evidence/auth-v21');
const captureOnly = process.argv.includes('--capture');
const firstPhone = captureOnly ? Number(process.argv[3] || 403) : 401;
if (!Number.isInteger(firstPhone) || firstPhone < 401 || firstPhone > 498) throw new Error('Synthetic phone range required.');
fs.mkdirSync(evidence, { recursive: true });
function check(condition, message) { if (!condition) throw new Error(message); }
async function run() {
  const browser = await chromium.launch({ headless: true });
  const results = [];
  try {
    for (const [label, width, height, phone] of [
      ['mobile', 390, 844, '+999000000' + firstPhone], ['desktop', 1440, 900, '+999000000' + (firstPhone + 1)],
    ]) {
      const context = await browser.newContext({ viewport: { width, height }, baseURL });
      const page = await context.newPage();
      await page.goto('/');
      await page.locator('#phone').waitFor(); await page.evaluate(() => document.fonts.ready);
      const status = await (await context.request.get('/api/auth/status')).json();
      check(status.deliveryMode === 'local-email', 'Local email mode is required; aborting.');
      await page.screenshot({ path: path.join(evidence, `${label}-access.png`) });
      await page.getByRole('button', { name: 'Registrarme', exact: true }).click();
      async function requestCode() {
        await page.locator('#phone').fill(phone);
        const response = page.waitForResponse(r => r.url().endsWith('/api/auth/otp/request') && r.request().method() === 'POST');
        await page.locator('button[type=submit]').click();
        const payload = await (await response).json();
        const inbox = await context.request.get(`/api/development/email/${payload.challengeId}`, { headers: { 'X-Local-Email-Inbox': config.inboxKey } });
        check(inbox.ok(), 'Local delivery did not produce an eligible challenge.');
        const { code } = await inbox.json();
        await page.locator('#code').waitFor();
        check(await page.locator('#code').getAttribute('autocomplete') === 'one-time-code', 'Missing OTP autocomplete.');
        return code;
      }
      let code = await requestCode();
      await page.screenshot({ path: path.join(evidence, `${label}-code.png`) });
      await page.locator('#code').fill(code === '000000' ? '000001' : '000000');
      await page.locator('button[type=submit]').click();
      await page.getByRole('alert').waitFor();
      await page.locator('#code').fill('');
      await page.screenshot({ path: path.join(evidence, `${label}-error.png`) });
      await page.locator('#code').fill(code); code = '';
      await page.locator('button[type=submit]').click();
      await page.locator('#name').waitFor();
      check(await page.locator('#email').count() === 0, 'Registration must not accept a recipient.');
      await page.screenshot({ path: path.join(evidence, `${label}-registration.png`) });
      await page.locator('#name').fill('Piloto correo');
      await page.locator('button[type=submit]').click();
      await page.getByRole('button', { name: 'Ajustes', exact: true }).waitFor();
      const session = await (await context.request.get('/api/auth/session')).json();
      check(session.emailVerified === true && session.phoneVerified === false, 'Email must not verify phone possession.');
      await page.getByRole('button', { name: 'Registrar gasto', exact: true }).waitFor();
      await page.screenshot({ path: path.join(evidence, `${label}-authenticated.png`) });
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal overflow.');
      if (!captureOnly) {
      await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
      await page.locator('.session-header button').click();
      await page.locator('#phone').waitFor();
      // Registration and login share the same phone cooldown: do not bypass it.
      const started = Date.now();
      while (Date.now() - started < 61000) await page.waitForTimeout(1000);
      code = await requestCode();
      await page.locator('#code').fill(code); code = '';
      await page.locator('button[type=submit]').click();
      await page.getByRole('button', { name: 'Ajustes', exact: true }).waitFor();
      }
      results.push({ viewport: label, registration: true, wrongCodeRejected: true, emailVerified: true, phoneVerified: false, login: !captureOnly, overflow: false });
      await context.close();
    }
    const context = await browser.newContext({ viewport: { width: 320, height: 740 }, baseURL });
    const page = await context.newPage(); await page.goto('/'); await page.locator('#phone').waitFor();
    await page.screenshot({ path: path.join(evidence, 'compact-access.png') });
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Compact overflow.');
    const source = fs.readFileSync(path.join(root, 'backend/Alinea.Api/Features/Auth/EmailSender.cs'), 'utf8');
    const html = source.split('$$"""')[1].split('""";')[0].replace('{{WebUtility.HtmlEncode(code)}}', '000000');
    await page.setViewportSize({ width: 390, height: 844 }); await page.setContent(html);
    await page.screenshot({ path: path.join(evidence, 'email-template.png') });
    await context.close();
    fs.writeFileSync(path.join(evidence, captureOnly ? 'final-review.json' : 'playwright-result.json'), JSON.stringify({ localOnly: true, realEmails: 0, results }, null, 2) + '\n');
    console.log(captureOnly ? 'Final local email registration captures verified on mobile and desktop.' : 'Playwright: mobile and desktop registration, rejected code, authenticated session and login passed; compact and template captured. No real email.');
  } finally { await browser.close(); }
}
run().catch(() => { console.error('Local email UI verification failed; sensitive details suppressed.'); process.exitCode = 1; });
