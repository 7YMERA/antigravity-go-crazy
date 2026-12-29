import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM ||
    (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  args: [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
  ],
});
const errors = [];
fs.mkdirSync("qa-shots", { recursive: true });
for (const [width, height] of [
  [1300, 800],
  [390, 844],
]) {
  const page = await browser.newPage({
    viewport: { width, height },
    colorScheme: width === 390 ? "light" : "dark",
    hasTouch: width === 390,
  });
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await page.goto("http://127.0.0.1:4173/?debug&shot");
  const capture = async (n) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: "qa-shots/" + width + "-" + n + ".png" });
    console.log(width, n, errors);
    assert(
      await page.evaluate(
        () =>
          window.__stage.calls > 0 &&
          window.__stage.calls < 110 &&
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          [...document.images].every((i) => i.naturalWidth > 0),
      ),
    );
  };
  await capture("start");
  if (process.env.QUICK) {
    await page.close();
    continue;
  }
  await page.click("#write");
  await page.fill("#wish", "A quiet morning");
  await capture("edit");
  await page.click("#next");
  await page.click("#send");
  await page.evaluate(() => window.__stage.seek(0.48));
  await capture("flight");
  await page.evaluate(() => window.__stage.seek(1));
  await capture("done");
  await page.click("#again");
  await page.reload();
  await page.click("#journal");
  assert.equal(
    await page.evaluate(
      () => document.querySelector("article p").firstChild.textContent,
    ),
    "A quiet morning",
  );
  await page.click("article p button");
  assert.equal(await page.inputValue("#wish"), "A quiet morning");
  await page.click("#cancel");
  await page.click("#journal");
  await page.click("article > button");
  assert.equal(await page.textContent("b"), "0");
  await page.keyboard.press("Escape");
  await page.keyboard.press("m");
  await page.keyboard.press("m");
  await page.emulateMedia({
    reducedMotion: "reduce",
    colorScheme: width === 390 ? "dark" : "light",
  });
  await page.click("#write");
  await page.fill("#wish", "Second wish");
  await page.keyboard.press("Enter");
  assert(await page.isVisible("#done"));
  await page.close();
}
await browser.close();
assert.deepEqual(errors, []);
