/**
 * Performance report for docs/PROFILING.md.
 *
 * 1. In one terminal:  npm run build && npm run preview
 * 2. In another one:   npm run profile            (add -- --headed to watch it)
 *
 * It plays a full 3-minute match (180 s, spawn every 3 s) with the real clock
 * (the player is invincible, so the match lasts the whole time),
 * records FPS, p95 frame time and the entity count, then runs 5 cycles of
 * start / play / leave and measures the JS heap after a forced garbage collection.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';

const URL = process.env.PROFILE_URL ?? 'http://localhost:4173';
const headed = process.argv.includes('--headed');

const browser = await chromium.launch({ headless: !headed });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');

async function heapMb() {
  await cdp.send('HeapProfiler.collectGarbage');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const used = metrics.find((m) => m.name === 'JSHeapUsedSize').value;
  return Math.round((used / 1024 / 1024) * 10) / 10;
}

await page.addInitScript(() => {
  localStorage.setItem('pirate-battle:options', JSON.stringify({ sessionSeconds: 180, spawnIntervalSeconds: 3 }));
});
// ?invincible=1 (test mode only) keeps the player alive, so the match really lasts 3 minutes.
await page.goto(`${URL}/?test=1&seed=1&invincible=1`);
await page.getByRole('button', { name: 'Play' }).click();
await page.waitForFunction(() => Boolean(window.__pirate));

// Sail in circles and keep every cannon firing, so the arena stays busy.
console.log('Playing a 3-minute match… (180 s)');
for (const key of ['KeyW', 'KeyD', 'Space', 'KeyQ', 'KeyE']) await page.keyboard.down(key);
let report = null;
for (let s = 0; s < 200; s++) {
  await page.waitForTimeout(1000);
  const snapshot = await page.evaluate(() => {
    const game = window.__pirate;
    if (!game) return null;
    return { state: game.state(), frames: game.controller.frameStats.report() };
  });
  if (!snapshot) {
    // The match ended and the result screen replaced it.
    if (report) report.state.endReason = report.state.elapsed > 170 ? 'time_up' : 'unknown';
    break;
  }
  report = snapshot;
  if (snapshot.state.status === 'ended') break;
}
for (const key of ['KeyW', 'KeyD', 'Space', 'KeyQ', 'KeyE']) await page.keyboard.up(key);

console.log('Measuring memory over 5 start / play / leave cycles…');
await page.goto(`${URL}/?test=1&seed=1`);
const heap = [await heapMb()];
for (let cycle = 1; cycle <= 5; cycle++) {
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForFunction(() => Boolean(window.__pirate));
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(8000);
  await page.keyboard.up('KeyW');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Main Menu' }).click();
  await page.waitForTimeout(500);
  heap.push(await heapMb());
}

const result = {
  date: new Date().toISOString(),
  machine: { cpu: os.cpus()[0]?.model, cores: os.cpus().length, memoryGb: Math.round(os.totalmem() / 1e9), platform: `${os.platform()} ${os.release()}` },
  browser: `Chromium ${browser.version()}${headed ? ' (headed)' : ' (headless)'}`,
  viewport: '1920x1080',
  match: { sessionSeconds: 180, spawnIntervalSeconds: 3, seed: 1, endReason: report?.state.endReason, playedSeconds: Math.round(report?.state.elapsed ?? 0) },
  frames: report?.frames,
  heapMbAfterEachCycle: heap,
};

mkdirSync('docs', { recursive: true });
writeFileSync('docs/profiling-results.json', `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 2));
console.log('Saved to docs/profiling-results.json');
await browser.close();
