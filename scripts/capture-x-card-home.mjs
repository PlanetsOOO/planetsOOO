#!/usr/bin/env node
/**
 * Capture the homepage opening view from the real WebGL explorer.
 *
 * Usage:
 *   node scripts/capture-x-card-home.mjs [baseUrl]
 *
 * Defaults to http://127.0.0.1:3000/embed?capture=1
 */

import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outPath = path.join(root, "public", "x-card-home.jpg");
const base = process.argv[2] ?? "http://127.0.0.1:3000";
const url = `${base.replace(/\/$/, "")}/embed?capture=1`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
  headless: "new",
  args: [
    "--no-sandbox",
    "--ignore-gpu-blocklist",
    "--enable-unsafe-swiftshader",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--disable-dev-shm-usage",
  ],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  await page.goto(url, { waitUntil: "networkidle0", timeout: 120_000 });
  await page.waitForFunction(
    () => document.documentElement.dataset.xCardCapture === "ready",
    { timeout: 90_000 },
  );
  // Give approach textures a moment to replace the 2k daymap.
  await new Promise((resolve) => setTimeout(resolve, 8000));
  const unavailable = await page.$("[aria-label='Loading 3D view']");
  const fallback = await page.evaluate(() =>
    document.body.innerText.includes("3D view unavailable"),
  );
  if (fallback) {
    throw new Error("WebGL did not start; refusing to fake the card image.");
  }
  void unavailable;
  mkdirSync(path.dirname(outPath), { recursive: true });
  await page.screenshot({
    path: outPath,
    type: "jpeg",
    quality: 86,
    clip: { x: 0, y: 0, width: 1280, height: 720 },
  });
  console.log(`wrote ${outPath}`);
} finally {
  await browser.close();
}
