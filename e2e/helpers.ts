// E2E yardımcıları — gizli test girişi (©'a 5 dokunuş) ile oturum açma.
// Parolalar repoda tutulmaz: E2E_HOST_PASSWORD ve E2E_GUEST_PASSWORD ortam değişkenlerinden okunur.
import { test as base, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

export const HOST = { email: 'host@foxudoku.test', password: process.env.E2E_HOST_PASSWORD ?? '' }
export const GUEST = { email: 'guest@foxudoku.test', password: process.env.E2E_GUEST_PASSWORD ?? '' }

// Günlük giriş ödülünü "bugün alınmış" işaretle: testler ödül penceresine takılmasın.
// (Ödül penceresinin kendisi daily-*.mjs / birim testlerinde doğrulanıyor.)
export const DAILY_SEED = () => {
  const now = new Date()
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  localStorage.setItem('foxudoku-daily-v1', JSON.stringify({
    v: 1, lastClaimDay: iso, streak: 1, claimedMilestones: [], reportedFreezeDays: [],
  }))
}

// Her testten önce onboarding'i atla, ödül penceresini kapat ve Türkçe/ORANGE/karanlık tema ayarla.
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      localStorage.setItem('foxudoku-onboarded-v1', '1')
      localStorage.setItem('foxudoku-lang-v1', 'tr')
      localStorage.setItem('foxudoku-settings-v1', JSON.stringify({ themeColor: 'ORANGE', themeMode: 'DARK' }))
      const now = new Date()
      const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      localStorage.setItem('foxudoku-daily-v1', JSON.stringify({
        v: 1, lastClaimDay: iso, streak: 1, claimedMilestones: [], reportedFreezeDays: [],
      }))
    })
    await use(page)
  },
})

export { expect }

export async function signIn(page: Page, creds: { email: string; password: string }) {
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  // settings'e git
  await page.getByRole('button', { name: /ayar/i }).click()
  await page.waitForTimeout(800)
  // © satırına 5 kez dokun
  const copyright = page.locator('div', { hasText: '© 2026 FOXUDOKU' }).last()
  for (let i = 0; i < 5; i++) {
    await copyright.click()
    await page.waitForTimeout(150)
  }
  await page.waitForSelector('input[type="email"]', { timeout: 10000 })
  await page.fill('input[type="email"]', creds.email)
  await page.fill('input[type="password"]', creds.password)
  await page.getByRole('button', { name: /giriş yap/i }).click()
  await page.waitForFunction(
    (em) => !document.querySelector('input[type="email"]') && (document.body.innerText || '').includes(em),
    creds.email,
    { timeout: 20000 },
  )
  // ana sayfaya dön
  await page.getByRole('button', { name: /geri/i }).click()
  await page.waitForTimeout(800)
}
