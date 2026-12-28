const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');

async function check() {
  const { preview } = await import('vite');
  const server = await preview({
    root: path.resolve(__dirname, '..'),
    configFile: false,
    preview: { host: '127.0.0.1', port: 4193, strictPort: true },
  });
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const width of [1280, 390, 360]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 1280 ? 850 : 844 },
        hasTouch: width < 500,
        reducedMotion: 'reduce',
        colorScheme: width === 360 ? 'dark' : 'light',
        serviceWorkers: 'block',
      });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await page.route('**/api/**', async route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/api/auth/me') {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              id: 'roadmap-check',
              email: 'roadmap@rvce.edu.in',
              name: 'Roadmap Check',
              role: 'student',
              section: '3A',
              totp_verified: true,
              csrf_token: 'csrf-roadmap',
            }),
          });
        }
        if (url.pathname === '/api/notifications') {
          return route.fulfill({ status: 200, contentType: 'application/json', body: '{"notifications":[]}' });
        }
        if (url.pathname === '/api/videos') {
          return route.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[]}' });
        }
        if (url.pathname === '/api/questions' || url.pathname === '/api/practice/questions' || url.pathname === '/api/practice/mastery' || url.pathname === '/api/practice/reviews') {
          return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
        }
        return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"items":[]}' });
      });
      await page.goto('http://127.0.0.1:4193/syllabus?unit=U2');
      const first = page.locator('.map-topic-node').first();
      await first.waitFor();
      await page.evaluate(() => document.fonts.ready);
      if (process.env.SCREENSHOT_DIR) {
        await page.screenshot({ path: path.join(process.env.SCREENSHOT_DIR, 'syllabus-' + width + '.png') });
      }
      await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
      const violations = await page.evaluate(async () => (await axe.run()).violations.map(
        item => ({ id: item.id, targets: item.nodes.map(node => node.target) })
      ));
      assert.deepEqual(violations, []);
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
      if (width === 390) await first.tap();
      else await first.press('Enter');
      await page.waitForURL('**/topics/U2-*');
      const step = page.locator('[aria-current="step"]');
      await step.waitFor();
      assert.match(await step.innerText(), /Learn/);
      assert.deepEqual(errors, []);
      console.log(width, 'px map, axe, Learn navigation passed');
      await page.close();
    }
  } finally {
    await browser?.close();
    server.httpServer.close();
  }
}

check().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
