#!/usr/bin/env node
/**
 * Playwright + SwiftShader Visual QA & Screenshot Verification Harness for HELIOSTAT.
 * Serves the built dist/ directory on localhost, launches headless Chromium with SwiftShader
 * WebGL2 flags, asserts 0 pageerror / 0 console.error / 0 HTTP>=400 / 0 broken images /
 * 0 horizontal overflow, and captures deterministic desktop (1300x800) & mobile (390x844) PNGs.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const SHOT_DIR = path.join(ROOT, 'qa-shots');

if (!fs.existsSync(DIST)) {
  console.error('dist/ not found. Run `npm run build` first.');
  process.exit(1);
}
fs.mkdirSync(SHOT_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let filePath = path.join(DIST, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}/heliostat.html?debug&shot`;

const pyDriver = `
import json, os, sys
from playwright.sync_api import sync_playwright

base_url = sys.argv[1]
shot_dir = sys.argv[2]

chrome_path = "/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else ("/usr/bin/chromium" if os.path.exists("/usr/bin/chromium") else None)
launch_args = [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--enable-webgl",
    "--no-sandbox",
]

SHOTS_DESKTOP = [
    ("desktop-01-threshold-light.png", {"p": 0.04, "scenario": "calibration", "dark": False, "xray": False, "splitRatio": 0}),
    ("desktop-02-escapement-xray.png", {"p": 0.34, "scenario": "equinox", "dark": False, "xray": True, "splitRatio": 0}),
    ("desktop-03-resonance-pins.png",  {"p": 0.58, "scenario": "perigee", "dark": False, "xray": False, "splitRatio": 0}),
    ("desktop-04-split-wipe.png",      {"p": 0.78, "scenario": "calibration", "dark": False, "xray": False, "splitRatio": 0.5}),
    ("desktop-05-eclipse-syzygy.png",  {"p": 0.96, "scenario": "eclipse", "dark": True, "xray": True, "syzygy": True, "splitRatio": 0}),
]

SHOTS_MOBILE = [
    ("mobile-01-threshold-light.png",  {"p": 0.04, "scenario": "calibration", "dark": False, "xray": False, "splitRatio": 0}),
    ("mobile-02-split-dark.png",       {"p": 0.78, "scenario": "eclipse", "dark": True, "xray": False, "splitRatio": 0.5}),
    ("mobile-03-eclipse-syzygy.png",   {"p": 0.96, "scenario": "eclipse", "dark": True, "xray": True, "syzygy": True, "splitRatio": 0}),
]

report = {"errors": [], "shots": []}

def run_viewport(browser, label, width, height, color_scheme, shots):
    ctx = browser.new_context(viewport={"width": width, "height": height}, color_scheme=color_scheme, device_scale_factor=1)
    page = ctx.new_page()
    page.on("pageerror", lambda err: report["errors"].append(f"[{label}] pageerror: {err}"))
    page.on("console", lambda msg: report["errors"].append(f"[{label}] console.error: {msg.text}") if msg.type == "error" else None)
    page.on("response", lambda res: report["errors"].append(f"[{label}] HTTP {res.status}: {res.url}") if res.status >= 400 else None)

    page.goto(base_url, wait_until="networkidle", timeout=30000)
    page.wait_for_function("() => Boolean(window.__stage)", timeout=15000)
    page.wait_for_timeout(300)

    # Check horizontal overflow, clipped HUD buttons & broken images
    layout = page.evaluate("""() => {
      const brokenImgs = Array.from(document.images).filter(i => !i.complete || i.naturalWidth === 0).length;
      const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
      const clipped = [];
      for (const el of document.querySelectorAll('.hs-topbar button, .hs-bottom button')) {
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.right > window.innerWidth + 1 || r.left < -1) {
          clipped.push((el.id || el.textContent.trim()) + ': right=' + Math.round(r.right) + ' > ' + window.innerWidth);
        }
      }
      return { scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, overflow, brokenImgs, clipped };
    }""")
    if layout["overflow"]:
        report["errors"].append(f"[{label}] horizontal overflow: scrollWidth={layout['scrollWidth']} > innerWidth={layout['innerWidth']}")
    if layout["clipped"]:
        report["errors"].append(f"[{label}] clipped HUD controls: {layout['clipped']}")
    if layout["brokenImgs"] > 0:
        report["errors"].append(f"[{label}] broken images: {layout['brokenImgs']}")

    for fname, opts in shots:
        info = page.evaluate("(o) => window.__stage.jump(o)", opts)
        page.wait_for_timeout(160)
        # Per-shot button viewport bounds & horizontal overflow check
        shot_layout = page.evaluate("""() => {
          const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
          const clipped = [];
          for (const el of document.querySelectorAll('.hs-topbar button, .hs-bottom button')) {
            const style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            if (r.right > window.innerWidth + 1 || r.left < -1) {
              clipped.push((el.id || el.textContent.trim()) + ': right=' + Math.round(r.right) + ' > ' + window.innerWidth);
            }
          }
          return { overflow, clipped };
        }""")
        if shot_layout["overflow"]:
            report["errors"].append(f"[{label}:{fname}] horizontal overflow")
        if shot_layout["clipped"]:
            report["errors"].append(f"[{label}:{fname}] clipped HUD controls: {shot_layout['clipped']}")
        # Pixel liveness check on WebGL canvas (guard against black frames or NaN blowouts)
        stats = page.evaluate("""() => {
          const c = document.getElementById('stage-canvas');
          const tmp = document.createElement('canvas');
          tmp.width = 64; tmp.height = 40;
          const ctx = tmp.getContext('2d');
          ctx.drawImage(c, 0, 0, 64, 40);
          const data = ctx.getImageData(0, 0, 64, 40).data;
          let sum = 0, bright = 0, minV = 255, maxV = 0;
          for (let i = 0; i < data.length; i += 4) {
            const lum = 0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2];
            sum += lum;
            if (lum > 248) bright++;
            if (lum < minV) minV = lum;
            if (lum > maxV) maxV = lum;
          }
          const n = data.length / 4;
          return { meanLum: sum / n, blownRatio: bright / n, minV, maxV };
        }""")
        out_path = os.path.join(shot_dir, fname)
        page.screenshot(path=out_path)
        if stats["maxV"] - stats["minV"] < 12:
            report["errors"].append(f"[{label}:{fname}] Flat/blank render detected: {stats}")
        if stats["blownRatio"] > 0.65:
            report["errors"].append(f"[{label}:{fname}] Blown-out/NaN bloom suspected: blownRatio={stats['blownRatio']:.2f}")
        if info["drawCalls"] > 170:
            report["errors"].append(f"[{label}:{fname}] Draw call budget exceeded: {info['drawCalls']}")
        report["shots"].append({"file": fname, "info": info, "stats": stats})

    ctx.close()

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path=chrome_path, args=launch_args)
    try:
        run_viewport(browser, "desktop-1300x800", 1300, 800, "light", SHOTS_DESKTOP)
        run_viewport(browser, "mobile-390x844", 390, 844, "dark", SHOTS_MOBILE)
    finally:
        browser.close()

print(json.dumps(report, indent=2))
if report["errors"]:
    sys.exit(1)
`;

const exitCode = await new Promise((resolve) => {
  const child = spawn('python3', ['-c', pyDriver, baseUrl, SHOT_DIR], {
    stdio: 'inherit',
  });
  child.on('close', (code) => resolve(code ?? 1));
});

server.close();
if (exitCode !== 0) {
  console.error('VISUAL QA FAILED');
  process.exit(1);
}
console.log(`VISUAL QA PASSED — Screenshots saved to ${path.relative(ROOT, SHOT_DIR)}/`);
