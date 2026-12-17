const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { chromium } = require('playwright-core');

function markup(openTools=false) {
  let stateIndex = 0;
  const box = { exports: {} };
  const icon = () => React.createElement('svg', { width: 18, height: 18 });
  const mocks = {
    react: { ...React, useState: value => React.useState(stateIndex++ === (openTools ? 1 : 0) ? true : value) },
    'lucide-react': new Proxy({}, { get: () => icon }),
    'react-router-dom': {
      useLocation: () => ({ pathname: '/pickup-verification' }),
      useNavigate: () => () => {},
      Outlet: () => React.createElement('section', { style: { minHeight: 1400 } }, 'Pickup tasks'),
      NavLink: ({ to, children, className }) => React.createElement(
        'a', { href: to, className: typeof className === 'function' ? className({ isActive: false }) : className },
        typeof children === 'function' ? children({ isActive: false }) : children,
      ),
    },
    '../integrations/supabase/client': { supabase: {} },
    '../hooks/useAppState': { useAppState: () => ({ language: 'my', toggleLanguage: () => {} }) },
    '../lib/riderFeedback': { riderFeedback: () => {} },
    '../contexts/AuthContext': { useAuth: () => ({ user: { id: 'readonly-layout-fixture' } }) },
  };
  const source = fs.readFileSync('src/components/Layout.tsx', 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  }}).outputText;
  vm.runInNewContext(code, { module: box, exports: box.exports, require: name => mocks[name] ?? require(name), console });
  return renderToStaticMarkup(React.createElement(box.exports.Layout));
}

const toolsMarkup = markup(true);
for (const route of ['/rider-portal','/history','/profile','/pickup-verification','/branch-sync','/wallet','/availability','/documents','/support']) assert.ok(toolsMarkup.includes(`href="${route}"`), `Reachable tool: ${route}`);
for (const route of ['/dashboard','/jobs','/route','/delivery','/cod-settlement']) assert.ok(toolsMarkup.includes(`href="${route}"`), `Primary tab: ${route}`);
assert.ok(toolsMarkup.includes('data-rider-logout'), 'visible logout');
assert.ok(toolsMarkup.includes('aria-expanded="true"'), 'tools expanded');
console.log('PASS mobile-first Rider shell: five workflow tabs, nine tools, persistent logout');

async function verify() {
  const css = fs.readdirSync('dist/assets').filter(name => name.endsWith('.css'))
    .map(name => fs.readFileSync(`dist/assets/${name}`, 'utf8')).join('\n');
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const viewports = [[320,568], [360,640], [390,844], [360,300], [640,360], [768,1024], [1024,768], [1280,800], [1920,1080]];
  try {
    for (const [width, height] of viewports) {
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 1024 });
      try {
        await page.setContent(`<style>${css}</style><div id="root">${markup()}</div>`);
        const checks = await page.evaluate(() => {
          const header = document.querySelector('[data-rider-screen-header]');
          const more = header.querySelector('[data-rider-tools-toggle]');
          const nav = document.querySelector('.be-mobile-bottom-nav');
          const panel = document.querySelector('.be-rider-notification-panel');
          const close = panel.querySelector('button.be-secondary-button');
          window.scrollTo(0, 250);
          const bounds = element => {
            const { top, bottom, left, right } = element.getBoundingClientRect();
            return { top, bottom, left, right };
          };
          return {
            nav: bounds(nav), more: bounds(more), panel: bounds(panel), close: bounds(close),
            header: bounds(header), documentWidth: document.documentElement.scrollWidth, scrollY: window.scrollY,
            moreHeight: more.getBoundingClientRect().height, logout: bounds(header.querySelector('[data-rider-logout]')),
          };
        });
        assert.ok(checks.scrollY > 0 && Math.abs(checks.header.top) < 1, 'screen title stays pinned while the page scrolls');
        assert.ok(checks.documentWidth <= width + 1, 'no horizontal page overflow');
        assert.ok(checks.panel.bottom <= height + 1 && checks.close.bottom <= height + 1, 'notifications and Close fit the viewport');
        assert.ok(checks.nav.right <= width + 1 && checks.nav.left >= -1, 'navigation fits the viewport');
        assert.ok(checks.more.right <= width + 1 && checks.more.left >= -1 && checks.moreHeight >= 44, 'More remains reachable');
        assert.ok(checks.logout.right <= width + 1 && checks.logout.left >= -1, 'Logout remains reachable');
        assert.ok(checks.nav.bottom <= height + 1, 'fixed navigation fits viewport');
        console.log(`${width}×${height}: PASS`);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}

if (!process.argv.includes('--shell-only')) verify().catch(error => { console.error(error); process.exitCode = 1; });
