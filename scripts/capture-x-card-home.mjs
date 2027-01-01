#!/usr/bin/env node
/**
 * Capture the card opening view from the real WebGL explorer.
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
const outPath = path.join(root, "public", "x-card-earth.jpg");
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
  // Wait for day map, night map, and clouds to replace the first low-res frame.
  await new Promise((resolve) => setTimeout(resolve, 10_000));
  const fallback = await page.evaluate(() =>
    document.body.innerText.includes("3D view unavailable"),
  );
  if (fallback) {
    throw new Error("WebGL did not start; refusing to fake the card image.");
  }
  const stats = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    if (!(canvas instanceof HTMLCanvasElement)) return null;
    const probe = document.createElement("canvas");
    probe.width = canvas.width;
    probe.height = canvas.height;
    const ctx = probe.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(canvas, 0, 0);
    const { data } = ctx.getImageData(0, 0, probe.width, probe.height);
    let sum = 0;
    let lit = 0;
    for (let i = 0; i < data.length; i += 4) {
      const y = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      sum += y;
      if (y > 28) lit += 1;
    }
    const pixels = data.length / 4;
    return { mean: sum / pixels, litFrac: lit / pixels };
  });
  console.log("capture stats", stats);
  mkdirSync(path.dirname(outPath), { recursive: true });
  await page.screenshot({
    path: outPath,
    type: "jpeg",
    quality: 88,
    clip: { x: 0, y: 0, width: 1280, height: 720 },
  });
  console.log(`wrote ${outPath}`);
} finally {
  await browser.close();
}
