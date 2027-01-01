// FOXUDOKU — © 2026 Çağan Aydınoğlu. Tüm hakları saklıdır. Kopyalama, klonlama ve
// yeniden üretme yasaktır; bkz. LICENSE ve NOTICE.md.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import './i18n'
import { initPwaUpdate } from './store/pwaUpdate'
import { importHandoffFromHash } from './store/domainFallback'
import { reloadForStaleChunk } from './components/lazyScreen'

// Yeni sürüm yayınlandıktan sonra eski sekmede bir kod parçası (chunk) istenirse
// sunucuda artık bulunmayabilir (dosya adı hash'lidir). Vite bu durumda
// `vite:preloadError` yayar; kullanıcıyı çarkta/çökme ekranında bırakmak yerine
// sayfayı bir kez otomatik tazeleriz (taze index.html yeni parça adlarını getirir).
window.addEventListener('vite:preloadError', () => {
  // preventDefault ETMİYORUZ: hata çağırana normal şekilde dönsün (çağıran da
  // kendi try/catch'iyle toparlanabilsin). Sayfa zaten tazelenmek üzere.
  reloadForStaleChunk()
})

// Yeni sürüm bekletildiğinde App'in "Yenile" şeridini gösterebilmesi için
// service worker kaydını React'ten önce başlat.
initPwaUpdate()

// İlerleme taşıma: başka bir alan adından geçildiyse URL hash'inde taşınan
// veriyi React açılmadan ÖNCE yerelle birleştir. App'in useState başlatıcıları
// localStorage'ı okuduğu için sıra önemli.
async function boot() {
  try {
    await importHandoffFromHash()
  } catch {
    /* taşıma başarısızsa normal açılışa devam */
  }
  document.documentElement.dataset.booted = '1'
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  )
}

void boot()
