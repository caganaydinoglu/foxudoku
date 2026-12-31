#!/usr/bin/env node
// README ekran görüntülerini üretir (docs/screenshots/*.png).
//
// Kullanım:  npm run preview  (ayrı terminalde)  &&  npm run screenshots
// Ortam:     SHOT_BASE=http://localhost:4173  (varsayılan)  |  SHOT_OUT=docs/screenshots
// Gereksinim: Playwright chromium kurulu olmalı (npx playwright install chromium).
// Veriler örnektir; localStorage'a yazılır, gerçek hesaba dokunulmaz.
import { chromium, devices } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const BASE = process.env.SHOT_BASE || 'http://localhost:4173'
const OUT = process.env.SHOT_OUT || 'docs/screenshots'
mkdirSync(OUT, { recursive: true })

const now = Date.now()
const DAY = 86_400_000
const sampleStats = () => {
  const stats = []
  for (let i = 39; i >= 0; i--) {
    if (i % 7 === 3) continue
    for (let k = 0; k < 1 + (i % 3); k++) {
      const win = (i + k) % 5 !== 0
      stats.push({
        id: `s-${i}-${k}`, gridSize: (i + k) % 2 ? 9 : 6, difficulty: ['KOLAY', 'ORTA', 'ZOR'][(i + k) % 3],
        timeTakenSeconds: 90 + ((i * 37 + k * 53) % 260), hintsUsed: k % 3,
        score: win ? 420 + ((i * 61 + k * 17) % 1500) : -80,
        badge: win ? ['Tamamlandı', 'Hızlı Zekâ', 'Kusursuz Seçim', 'Sudoku Ustası'][(i + k) % 4] : 'Başarısız',
        timestamp: now - i * DAY + k * 3_600_000,
      })
    }
  }
  return stats.sort((a, b) => b.timestamp - a.timestamp)
}
const sampleLessons = {
  v: 1, unlocked: 6, updatedAt: 1,
  results: Object.fromEntries(['rules', 'rows-cols', 'boxes', 'full-house', 'first-puzzle', 'foundations-check'].map((id, i) => [id, { done: true, stars: [3, 3, 2, 3, 2, 1][i], at: 1 }])),
}
const seed = ({ themeMode, stats, lessons }) => {
  localStorage.setItem('foxudoku-onboarded-v1', '1')
  localStorage.setItem('foxudoku-lang-v1', 'tr')
  localStorage.setItem('foxudoku-settings-v1', JSON.stringify({ themeColor: 'ORANGE', themeMode }))
  localStorage.setItem('foxudoku-wallet-v1', JSON.stringify({
    coins: 1280, freezes: 1, hints: 1,
    ownedAccessories: { hatParty: true, glassesRound: true, scarfRed: true },
    equipped: { hat: 'hatParty', glasses: 'glassesRound', scarf: 'scarfRed' }, equippedUpdatedAt: 1,
  }))
  localStorage.setItem('foxudoku-stats-v1', JSON.stringify(stats))
  localStorage.setItem('foxudoku-lessons-v1', JSON.stringify(lessons))
}

const browser = await chromium.launch()
async function open(viewport, opts) {
  const ctx = await browser.newContext(opts.mobile ? { ...devices['Galaxy S9+'], viewport, deviceScaleFactor: 2 } : { viewport, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  await page.addInitScript((p) => localStorage.setItem('__seed_marker', '1'), null)
  await page.addInitScript(seed, { themeMode: opts.theme, stats: sampleStats(), lessons: sampleLessons })
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.meta-bar', { timeout: 15000 })
  await page.waitForTimeout(900)
  return { ctx, page }
}
async function shot(name, opts, run) {
  const { ctx, page } = await open(opts.viewport, opts)
  try {
    await run(page)
    await page.waitForTimeout(250)
    await page.screenshot({ path: `${OUT}/${name}.png` })
    console.log('OK', name)
  } finally {
    await ctx.close()
  }
}
const hint = async (p) => {
  const empty = p.locator('.cell').filter({ hasNot: p.locator('.v-fixed, .v-user') }).first()
  await empty.click(); await p.waitForTimeout(150)
  await p.locator('.action-btn.primary').click(); await p.waitForTimeout(500)
}
const M = { viewport: { width: 360, height: 800 }, mobile: true }
const D = { viewport: { width: 1440, height: 860 }, mobile: false }

await shot('oyun-koyu', { ...M, theme: 'DARK' }, hint)
await shot('oyun-acik', { ...M, theme: 'LIGHT' }, hint)
await shot('magaza', { ...M, theme: 'DARK' }, async (p) => { await p.locator('.coin-pill').click(); await p.waitForTimeout(800) })
await shot('egitmen', { ...M, theme: 'DARK' }, async (p) => {
  await p.locator('.modes-mobile button[aria-haspopup="menu"]').click(); await p.waitForTimeout(300)
  await p.locator('.modes-dropdown button').filter({ hasText: /EĞİTMEN/ }).click(); await p.waitForTimeout(900)
})
await shot('istatistik', { ...M, theme: 'DARK' }, async (p) => {
  await p.locator('.more-mobile button').click(); await p.waitForTimeout(250)
  await p.locator('.more-menu button').filter({ hasText: 'Ayarlar' }).click(); await p.waitForTimeout(500)
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(200)
  await p.locator('button').filter({ hasText: 'GÖRÜNTÜLE' }).click(); await p.waitForTimeout(1000)
})
await shot('masaustu-oyun-koyu', { ...D, theme: 'DARK' }, hint)
await shot('masaustu-oyun-acik', { ...D, theme: 'LIGHT' }, hint)
await shot('masaustu-ayarlar', { viewport: { width: 1440, height: 1120 }, mobile: false, theme: 'DARK' }, async (p) => {
  await p.locator('button[title="Ayarlar"]').click(); await p.waitForTimeout(800)
})
await browser.close()
console.log('Bitti →', OUT)
