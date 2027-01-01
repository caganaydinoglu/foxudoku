// Hesaba bağlı yerel veriler — oturum kapanınca / hesap değişince temizlenir.
//
// Neden? Veriler bulutla birleştirilirken (max/OR) hesap başına ayrılmazsa,
// A hesabından çıkıp B hesabıyla giren biri A'nın oyun geçmişini, parasını ve
// ders ilerlemesini B'nin bulutuna taşır. Cihaz tercihleri (tema, dil,
// onboarding) hesaba bağlı değildir; onlara dokunulmaz.

export const ACCOUNT_KEYS = [
  'foxudoku-stats-v1',
  'foxudoku-wallet-v1',
  'foxudoku-wallet-updated-v1',
  'foxudoku-lessons-v1',
  'foxudoku-daily-v1',
  'foxudoku-daily-dismissed-v1',
  'foxudoku-seen-badges-v1',
  // Eski widget kalıntısı (kart kaldırıldı; token yine de temizlensin)
  'foxudoku-widget-token-v1',
] as const

/** Hesaba bağlı tüm yerel verileri siler. */
export function clearAccountLocalData(): void {
  for (const key of ACCOUNT_KEYS) {
    try {
      localStorage.removeItem(key)
    } catch {
      /* depolama kapalıysa yoksay */
    }
  }
}
