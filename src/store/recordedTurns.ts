// Düello turu / ortak çözüm bulmacası "bu cihazda geçmişe yazıldı" işaretleri.
//
// Bellekte tutulursa sayfa yenilenince kaybolur; aynı bitmiş oda yeniden
// açıldığında tur ikinci kez oyun geçmişine yazılır, para/coin tekrar verilir
// ve buluta ikinci bir istatistik belgesi gider. Kalıcı tutulur (son 300 kayıt).
const KEY = 'foxudoku-recorded-turns-v1'
const MAX = 300

function load(): string[] {
  try {
    const raw = localStorage.getItem(KEY)
    const arr = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function wasTurnRecorded(key: string): boolean {
  return load().includes(key)
}

export function markTurnRecorded(key: string): void {
  try {
    const arr = load()
    if (arr.includes(key)) return
    arr.push(key)
    localStorage.setItem(KEY, JSON.stringify(arr.slice(-MAX)))
  } catch {
    /* depolama kapalıysa yoksay */
  }
}
