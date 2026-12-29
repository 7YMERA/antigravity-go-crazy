#!/usr/bin/env node
/**
 * Zero-dependency static QA rule engine for HELIOSTAT.
 * Verifies JS syntax, zero emoji in UI, zero purple/magenta palette leakage,
 * zero backdrop-filter over 3D, zero privacy/secret leaks, and engine/UI separation.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');

function walk(dir, exts, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, exts, out);
    else if (exts.includes(path.extname(entry.name))) out.push(full);
  }
  return out;
}

const errors = [];
const jsFiles = walk(SRC, ['.js', '.mjs']).concat(walk(path.join(ROOT, 'tools'), ['.js', '.mjs']));
const uiFiles = walk(SRC, ['.js', '.css']).concat([path.join(ROOT, 'index.html')]);

// 1. Node syntax check on every JS/MJS file
for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    errors.push(`Syntax error in ${path.relative(ROOT, file)}: ${err.stderr?.toString() || err.message}`);
  }
}

// 2. Engine files must remain 100% free of UI framework imports or DOM HUD coupling
const engineFiles = walk(path.join(SRC, 'engine'), ['.js']);
for (const file of engineFiles) {
  const txt = fs.readFileSync(file, 'utf8');
  if (/from\s+['"](react|vue|svelte|..\/ui\/)/.test(txt)) {
    errors.push(`Engine purity violation in ${path.relative(ROOT, file)}: imports UI module`);
  }
}

// 3. No emojis in product UI, no backdrop-filter over WebGL, no purple/magenta hex codes, no privacy leaks
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;
const PRIVACY_RE = /(seksyen\s*13|section\s*13)/i;

function hasForbiddenPurpleHex(text) {
  const matches = text.match(/#[0-9a-fA-F]{6}\b/g) || [];
  for (const hex of matches) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    if (r > 110 && b > 110 && g < Math.min(r, b) - 40) return hex;
  }
  return null;
}

for (const file of uiFiles) {
  const txt = fs.readFileSync(file, 'utf8');
  const rel = path.relative(ROOT, file);
  if (EMOJI_RE.test(txt)) errors.push(`Emoji detected in product UI: ${rel}`);
  if (/backdrop-filter\s*:/i.test(txt)) errors.push(`Forbidden backdrop-filter over 3D in ${rel}`);
  const purple = hasForbiddenPurpleHex(txt);
  if (purple) errors.push(`Forbidden purple/magenta color token (${purple}) in ${rel}`);
  if (PRIVACY_RE.test(txt)) errors.push(`Privacy rule violation in ${rel}`);
}

if (errors.length > 0) {
  console.error(`STATIC QA FAILED (${errors.length} issues):`);
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log(`STATIC QA PASSED: ${jsFiles.length} JS/MJS syntax-checked, engine pure, 0 emoji/backdrop-filter/palette/privacy issues.`);
