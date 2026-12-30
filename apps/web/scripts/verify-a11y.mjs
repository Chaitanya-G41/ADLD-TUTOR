import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const DIST_DIR = path.resolve(import.meta.dirname, '..', 'dist');
const QUESTIONS_PATH = path.resolve(import.meta.dirname, '..', '..', '..', 'content', 'seed', 'questions.json');
const QUESTIONS = fs.existsSync(QUESTIONS_PATH)
  ? JSON.parse(fs.readFileSync(QUESTIONS_PATH, 'utf8'))
  : [];

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const CHROME = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!CHROME) {
  console.error('Chrome/Chromium binary not found; set CHROME_PATH to run check:a11y.');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname.startsWith('/api/') || url.pathname === '/readiness') {
        res.setHeader('Content-Type', 'application/json');
        if (url.pathname === '/api/auth/me') {
          return res.end(JSON.stringify({
            id: 'a11y-user',
            email: 'a11y@rvce.edu.in',
            name: 'A11y Audit',
            role: 'faculty',
            section: '3A',
            totp_verified: true,
            csrf_token: 'csrf-a11y',
          }));
        }
        if (url.pathname === '/api/questions' || url.pathname === '/api/practice/questions' || url.pathname === '/api/faculty/questions') {
          return res.end(JSON.stringify(QUESTIONS));
        }
        if (url.pathname === '/api/notifications') return res.end(JSON.stringify({ notifications: [] }));
        if (url.pathname === '/api/overview') {
          return res.end(JSON.stringify({
            status: {},
            mastery: {},
            due: [],
            assignments: [],
            announcements: [],
            notebook: [],
            prelabs: [],
            queues: { questions: 0, videos: 0, moderation: 0, unanswered: 0 },
            sections: ['3A'],
          }));
        }
        if (url.pathname === '/api/practice/mastery' || url.pathname === '/api/practice/reviews' || url.pathname === '/api/faculty/co-attainment') {
          return res.end(JSON.stringify([]));
        }
        if (url.pathname === '/readiness') return res.end(JSON.stringify({ ready: true, missing_config: [] }));
        res.statusCode = 404;
        return res.end(JSON.stringify({ detail: 'Not implemented' }));
      }
      const rel = url.pathname === '/' ? '/index.html' : url.pathname;
      let filePath = path.join(DIST_DIR, rel);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(filePath);
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 1;
    this.pending = new Map();
  }
  async connect() {
    await new Promise((res, rej) => {
      this.ws.addEventListener('open', res, { once: true });
      this.ws.addEventListener('error', rej, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });
    await this.send('Page.enable');
    await this.send('Runtime.enable');
  }
  send(method, params = {}) {
    const id = this.id++;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const out = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (out.exceptionDetails) throw new Error(out.exceptionDetails.text);
    return out.result?.value;
  }
  async goto(url) {
    await this.send('Page.navigate', { url });
    await new Promise((r) => setTimeout(r, 700));
  }
  close() { this.ws.close(); }
}

const ROUTES = [
  '/',
  '/syllabus',
  '/practice',
  '/topic/U1-SIGNED',
  '/doubts',
  '/prelab',
  '/lab-notebook',
  '/login',
  '/onboarding',
  '/faculty',
  '/faculty/questions',
  '/faculty/insights',
  '/faculty/pilot',
];

async function run() {
  const { server, port } = await startServer();
  const baseUrl = `http://127.0.0.1:${port}`;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adld-a11y-'));
  const debugPort = 9235;
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let cdp;
  const failures = [];
  try {
    let wsUrl = null;
    for (let i = 0; i < 30; i++) {
      try {
        const list = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((r) => r.json());
        const page = list.find((t) => t.type === 'page');
        if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
      } catch {}
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!wsUrl) throw new Error('Chrome CDP failed to start');
    cdp = new CDP(wsUrl);
    await cdp.connect();

    for (const [label, width, height] of [['desktop', 1280, 800], ['mobile', 390, 844]]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: width < 600,
      });

      for (const route of ROUTES) {
        await cdp.goto(`${baseUrl}${route}`);
        const report = await cdp.eval(`(() => {
          const isVisible = (el) => {
            const st = getComputedStyle(el);
            return st.display !== 'none' && st.visibility !== 'hidden' && el.getClientRects().length > 0;
          };
          const hasMain = Boolean(document.querySelector('main'));
          const hasHeader = Boolean(document.querySelector('header'));
          const hasNav = Boolean(document.querySelector('nav'));
          const h1s = Array.from(document.querySelectorAll('h1')).filter(isVisible);

          const controls = Array.from(document.querySelectorAll('input, select, textarea')).filter(isVisible);
          const unlabelledControls = controls.filter((el) => {
            if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return false;
            if (el.id && document.querySelector('label[for="' + el.id + '"]')) return false;
            if (el.closest('label')) return false;
            return true;
          }).map((el) => el.outerHTML.slice(0, 80));

          const clickables = Array.from(document.querySelectorAll('button, a[href]')).filter(isVisible);
          const emptyClickables = clickables.filter((el) => {
            const label = (el.getAttribute('aria-label') || el.textContent || '').trim();
            if (label.length > 0) return false;
            const img = el.querySelector('img[alt]');
            return !(img && img.getAttribute('alt').trim().length > 0);
          }).map((el) => el.outerHTML.slice(0, 80));

          const badImgs = Array.from(document.querySelectorAll('img')).filter((img) => {
            return !img.hasAttribute('alt');
          }).map((img) => img.src);

          const rvceImg = document.querySelector('img[alt="RVCE"]');
          const overflowPx = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
          return {
            hasMain, hasHeader, hasNav,
            h1Count: h1s.length,
            unlabelledControls,
            emptyClickables,
            badImgs,
            hasRvceLogo: Boolean(rvceImg),
            overflowPx,
          };
        })()`);

        const routeIssues = [];
        if (!report.hasMain || !report.hasHeader || !report.hasNav) routeIssues.push('missing landmark (main/header/nav)');
        if (report.h1Count !== 1) routeIssues.push(`expected 1 visible h1, got ${report.h1Count}`);
        if (report.unlabelledControls.length > 0) routeIssues.push(`unlabelled controls: ${report.unlabelledControls.join('; ')}`);
        if (report.emptyClickables.length > 0) routeIssues.push(`empty button/link: ${report.emptyClickables.join('; ')}`);
        if (report.badImgs.length > 0) routeIssues.push(`img missing alt: ${report.badImgs.join(', ')}`);
        if (!report.hasRvceLogo) routeIssues.push('RVCE logo img[alt="RVCE"] missing');
        if (report.overflowPx > 2) routeIssues.push(`horizontal overflow ${report.overflowPx}px`);

        if (routeIssues.length > 0) {
          failures.push(`${label} ${route}: ${routeIssues.join(' | ')}`);
          console.log(`FAIL | ${label} | ${route} | ${routeIssues.join(' | ')}`);
        } else {
          console.log(`PASS | ${label} | ${route} | landmarks OK, h1=1, 0 unlabelled controls, overflow=${report.overflowPx}px`);
        }
      }
    }

    // Verify sidebar toggle aria-expanded & keyboard Tab reachability + dark theme RVCE logo un-inverted
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp.goto(`${baseUrl}/syllabus`);
    const shellCheck = await cdp.eval(`(() => {
      const toggle = document.querySelector('button[aria-controls]');
      if (!toggle) return Promise.resolve({ ok: false, reason: 'missing sidebar toggle[aria-controls]' });
      const before = toggle.getAttribute('aria-expanded');
      toggle.focus();
      const focusedIsToggle = document.activeElement === toggle;
      toggle.click();
      return new Promise((resolve) => setTimeout(() => {
        const after = toggle.getAttribute('aria-expanded');
        document.documentElement.setAttribute('data-theme', 'dark');
        const logoFilter = getComputedStyle(document.querySelector('img[alt="RVCE"]')).filter;
        resolve({ ok: before !== after && focusedIsToggle && logoFilter === 'none', before, after, focusedIsToggle, logoFilter });
      }, 60));
    })()`);
    if (!shellCheck.ok) {
      failures.push(`Shell a11y check failed: ${JSON.stringify(shellCheck)}`);
      console.log('FAIL | Shell keyboard/aria/dark-logo check:', JSON.stringify(shellCheck));
    } else {
      console.log('PASS | Shell toggle aria-expanded toggled', shellCheck.before, '->', shellCheck.after, '| logo filter in dark:', shellCheck.logoFilter);
    }

    if (failures.length > 0) {
      throw new Error(`${failures.length} accessibility check(s) failed`);
    }
    console.log(`\nAll ${ROUTES.length * 2 + 1} accessibility checks passed (desktop + mobile + keyboard/dark theme).`);
  } finally {
    cdp?.close();
    chrome.kill('SIGKILL');
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

run().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
