import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { formatVersion } from './src/domain/version'

/**
 * Ayarlar ekranındaki sürüm etiketi.
 *
 * Biçim: tek haneli basamaklar — "Sürüm 2.6.1" gibi. Numara, depodaki commit
 * sayısından üretilir; böylece her güncelleme (her commit + deploy) sürümü
 * kendiliğinden artırır, elle bump gerekmez.
 * 9.9.9 → 1.0.0.0, 9.9.9.9 → 1.0.0.00 geçişleri src/domain/version.ts'te.
 * Git yoksa (ör. paketlenmiş kaynak) 2.0.0'a düşer.
 */
function appVersion(): string {
  try {
    const out = execSync('git rev-list --count HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
    const count = Number.parseInt(out.toString().trim(), 10)
    // İlk commit = 2.0.0, sonraki her commit bir güncelleme.
    if (Number.isFinite(count) && count > 0) return formatVersion(count - 1)
  } catch {
    /* git yoksa aşağıdaki yedek kullanılır */
  }
  return formatVersion(0)
}

export default defineConfig({
  // Sürüm etiketi derleme anında sabitlenir; telefon hangi build'i çalıştırdığını görür.
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
  },
  plugins: [
    react(),
    VitePWA({
      // 'prompt': yeni sürüm arka planda indirilip BEKLETİLİR; kullanıcı "Yenile"ye
      // basınca devreye girer. Böylece oyun ortasında sayfa kendiliğinden yenilenmez.
      // (Eski 'autoUpdate' davranışı sessizce yeniliyordu, oyun yarıda kaybolabiliyordu.)
      registerType: 'prompt',
      // Kayıt işini src/store/pwaUpdate.ts üstleniyor (virtual:pwa-register).
      // Bu yüzden enjekte edilen registerSW.js dosyasına gerek yok.
      injectRegister: null,
      includeAssets: [
        'favicon.ico',
        'favicon-16x16.png',
        'favicon-32x32.png',
        'apple-touch-icon.png',
        'og-cover.png',
        'robots.txt',
        'sitemap.xml',
      ],
      manifest: {
        name: 'FOXUDOKU — Web Sudoku',
        short_name: 'FOXUDOKU',
        description: 'Tilki temalı hızlı Sudoku. 6x6 ve 9x9, günlük seri, skor ve rozetler.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Uygulama kabuğu çevrimdışıyken de açılır; skorlar localStorage'da durur.
        globPatterns: ['**/*.{js,css,html,ico,png,webmanifest,xml,txt}'],
        navigateFallback: '/index.html',
        // Firebase Auth'un kendi sayfaları (/__/auth/handler) uygulama kabuğuyla
        // DEĞİL, Firebase'in gerçek işleyicisiyle açılmalı. Aksi halde Google
        // giriş popup'ı uygulamanın 404 sayfasını gösterir.
        navigateFallbackDenylist: [/^\/__\//],
        // 'prompt' modunda skipWaiting kapalı: yeni SW, kullanıcı "Yenile"ye basana
        // kadar bekler. clientsClaim ise devreye girer girmez sayfayı devralır —
        // böylece "Yenile"den sonra controllerchange tetiklenir ve sayfa yenilenir.
        clientsClaim: true,
        // Web Push alıcısı: uygulama kapalıyken gelen push'u gösterir.
        // Dosya public/ içindedir; üretilen sw.js'e import edilir.
        importScripts: ['push-handler.js'],
        // Google profil fotoğrafları: okul/kurumsal ağlar lh3.googleusercontent.com'u
        // engelleyebiliyor. Bir kez yüklenen fotoğraf SW önbelleğinden (opaque yanıt
        // olduğu için status 0 da kabul edilir) engelli ağda/çevrimdışı da gösterilir.
        // StaleWhileRevalidate: önce önbellek, arkada tazeleme — Google'daki fotoğraf
        // değişince çevrimiçi ilk açılışta güncellenir.
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/lh3\.googleusercontent\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'google-profile-photos',
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server: { port: 5174 },
})
