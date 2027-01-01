// "Bu odayı bu sekmede ben kurdum" işareti.
//
// Neden? Tarayıcı tek bir Google oturumunu tüm sekmeler/cihazlar arasında
// paylaşır. Aynı hesapla İKİNCİ bir cihaz/sekme davet bağlantısını açarsa,
// oda sahibiyle aynı uid'ye sahip olduğu için kendini "host" sanır ve oyun
// asla başlamaz. Öte yandan sayfa YENİLENDİĞİNDE sahibin kendi odasına
// dönebilmesi gerekir.
//
// sessionStorage sekmeye özeldir (yenilemede yaşar, yeni sekmede/cihazda boştur).
// Bu yüzden oda sahibi işareti orada tutulur: yenileyen sahip döner, ikinci
// cihaz/sekme ise açık bir hata mesajı görür.
export type RoomMode = 'duel' | 'coop'

const keyFor = (mode: RoomMode) => (mode === 'duel' ? 'foxudoku-duel-host' : 'foxudoku-coop-host')

export function markHosting(mode: RoomMode, code: string): void {
  try {
    sessionStorage.setItem(keyFor(mode), code.toUpperCase())
  } catch {
    /* depolama kapalıysa yoksay */
  }
}

/** Yalnızca işaret bu odayı gösteriyorsa siler (başka odanın işaretini bozmaz). */
export function clearHosting(mode: RoomMode, code?: string): void {
  try {
    const k = keyFor(mode)
    if (!code || sessionStorage.getItem(k) === code.toUpperCase()) sessionStorage.removeItem(k)
  } catch {
    /* yoksay */
  }
}

export function isHosting(mode: RoomMode, code: string): boolean {
  try {
    return sessionStorage.getItem(keyFor(mode)) === code.toUpperCase()
  } catch {
    return false
  }
}
