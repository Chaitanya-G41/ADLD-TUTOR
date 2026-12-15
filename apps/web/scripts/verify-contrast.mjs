import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tokensPath = path.resolve(__dirname, '../src/styles/tokens.css');
const css = fs.readFileSync(tokensPath, 'utf8');

function extractVars(blockBody) {
  const vars = {};
  const regex = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  for (const match of blockBody.matchAll(regex)) {
    vars[match[1]] = match[2].trim();
  }
  return vars;
}

const rootMatch = css.match(/:root\s*\{([\s\S]*?)\}/);
const darkMatch = css.match(/\[data-theme='dark'\]\s*\{([\s\S]*?)\}/);
if (!rootMatch || !darkMatch) {
  console.error('Could not parse :root or [data-theme="dark"] blocks in tokens.css');
  process.exit(1);
}

const themes = {
  light: extractVars(rootMatch[1]),
  dark: extractVars(darkMatch[1]),
};

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) {
    throw new Error(`Expected 6-digit hex color, got "${hex}"`);
  }
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

const PAIRS = [
  ['Body text on page background', '--text', '--bg', 4.5],
  ['Body text on card surface', '--text', '--surface', 4.5],
  ['Body text on muted surface', '--text', '--surface-muted', 4.5],
  ['Body text on feature surface', '--text', '--surface-feature', 4.5],
  ['Muted text on page background', '--text-muted', '--bg', 4.5],
  ['Muted text on card surface', '--text-muted', '--surface', 4.5],
  ['Muted text on muted surface', '--text-muted', '--surface-muted', 4.5],
  ['Accent link on card surface', '--accent', '--surface', 4.5],
  ['Accent link on soft accent surface', '--accent', '--accent-soft', 4.5],
  ['Button text on primary button', '--accent-text', '--accent-strong', 4.5],
  ['Faculty accent on card surface', '--faculty-accent', '--surface', 4.5],
  ['Faculty accent on faculty soft surface', '--faculty-accent', '--faculty-soft', 4.5],
  ['Button text on faculty button', '--accent-text', '--faculty-accent-strong', 4.5],
  ['Bench text on bench background', '--bench-text', '--bench-bg', 4.5],
  ['Bench muted text on bench background', '--bench-muted', '--bench-bg', 4.5],
  ['Bench high bit text on high bit surface', '--bench-high-text', '--bench-high-bg', 4.5],
  ['Warning text on warning banner', '--warn-text', '--warn-bg', 4.5],
  ['Danger text on danger banner', '--danger-text', '--danger-bg', 4.5],
  ['Success text on success banner', '--success-text', '--success-bg', 4.5],
  ['Info text on info banner', '--text', '--info-bg', 4.5],
];

let failures = 0;
for (const [themeName, vars] of Object.entries(themes)) {
  console.log(`\n### Theme: ${themeName}`);
  for (const [label, fgVar, bgVar, minRatio] of PAIRS) {
    const fg = vars[fgVar];
    const bg = vars[bgVar];
    const ratio = contrastRatio(fg, bg);
    const ok = ratio >= minRatio;
    if (!ok) failures += 1;
    console.log(
      `${ok ? 'PASS' : 'FAIL'} | ${label} | ${fgVar} (${fg}) on ${bgVar} (${bg}) | ${ratio.toFixed(2)}:1 (min ${minRatio}:1)`,
    );
  }
}

if (failures > 0) {
  console.error(`\nWCAG AA contrast check failed with ${failures} violation(s).`);
  process.exit(1);
}
console.log(`\nAll ${PAIRS.length * 2} WCAG AA contrast checks passed (>= 4.5:1).`);
