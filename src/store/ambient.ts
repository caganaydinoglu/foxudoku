// Sentetik ama yumuşak ortam sesleri (Web Audio API, dosya gerekmez).
//
// Amacımız dikkat dağıtmayan, uzun süre dinlenebilir "odak" fonları:
//   • beyaz/pembe/kahverengi gürültü katmanları (bant geçiren filtre + yavaş LFO)
//   • yumuşak açılış (fade-in) ve kapanış (fade-out)
//   • aralıklı küçük olaylar (çıtırtı, damla, kuş, sayfa) kısık ve seyrek
// Tüm katmanlar tek bir "master" kazanca bağlanır; stop() yumuşakça kısar.

export type AmbientKind = 'rain' | 'fire' | 'cafe' | 'storm' | 'ocean' | 'forest' | 'library' | 'snow'

export const AMBIENT_KINDS: AmbientKind[] = ['rain', 'fire', 'cafe', 'storm', 'ocean', 'forest', 'library', 'snow']

export interface AmbientHandle {
  stop: () => void
  /** Çalarken ses seviyesini yumuşakça değiştirir (yeniden başlatmaz). */
  setVolume: (vol: number) => void
}

let ctx: AudioContext | null = null
const bufferCache = new WeakMap<AudioContext, Map<string, AudioBuffer>>()

function getCtx(): AudioContext | null {
  try {
    const AC = (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    if (!ctx) ctx = new AC()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

/** Kullanıcı hareketiyle ses bağlamını uyandır (Safari/iOS otomatik oynatmayı engeller). */
export function resumeAmbientAudio(): void {
  try {
    if (ctx && ctx.state === 'suspended') void ctx.resume()
  } catch {
    /* yoksay */
  }
}

type NoiseColor = 'white' | 'pink' | 'brown'

function noiseBuffer(ac: AudioContext, color: NoiseColor, seconds = 4): AudioBuffer {
  let byColor = bufferCache.get(ac)
  if (!byColor) {
    byColor = new Map()
    bufferCache.set(ac, byColor)
  }
  const cacheKey = `${color}:${seconds}`
  const cached = byColor.get(cacheKey)
  if (cached) return cached

  const length = Math.floor(ac.sampleRate * seconds)
  const buf = ac.createBuffer(2, length, ac.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch)
    if (color === 'white') {
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
    } else if (color === 'pink') {
      // Paul Kellet'in pembe gürültü yaklaşımı: beyaz gürültüden daha yumuşak.
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1
        b0 = 0.99886 * b0 + w * 0.0555179
        b1 = 0.99332 * b1 + w * 0.0750759
        b2 = 0.969 * b2 + w * 0.153852
        b3 = 0.8665 * b3 + w * 0.3104856
        b4 = 0.55 * b4 + w * 0.5329522
        b5 = -0.7616 * b5 - w * 0.016898
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11
        b6 = w * 0.115926
      }
    } else {
      // Kahverengi gürültü: sıcak, alçak frekanslı uğultu (yağmur/ateş/rüzgâr tabanı).
      let last = 0
      for (let i = 0; i < length; i++) {
        const w = Math.random() * 2 - 1
        last = (last + 0.02 * w) / 1.02
        data[i] = last * 3.5
      }
    }
    // Yumuşak kırpma: tepe değeri ~0.9'a sığdır.
    let peak = 0
    for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(data[i]!))
    if (peak > 0.9) {
      const k = 0.9 / peak
      for (let i = 0; i < length; i++) data[i]! *= k
    }
  }
  byColor.set(cacheKey, buf)
  return buf
}

interface LayerOptions {
  color?: NoiseColor
  /** Master'a göre bağıl kazanç. */
  gain: number
  filter: BiquadFilterType
  frequency: number
  q?: number
  /** Filtre frekansını yavaşça sallayan LFO. */
  lfo?: { rate: number; depth: number }
  /** Katman kazancını yavaşça sallayan LFO (dalga/hışırtı hissi). */
  gainLfo?: { rate: number; depth: number }
}

function addLayer(ac: AudioContext, dest: AudioNode, o: LayerOptions): () => void {
  const src = ac.createBufferSource()
  src.buffer = noiseBuffer(ac, o.color ?? 'pink')
  src.loop = true

  const filter = ac.createBiquadFilter()
  filter.type = o.filter
  filter.frequency.value = o.frequency
  filter.Q.value = o.q ?? 0.7

  const gain = ac.createGain()
  gain.gain.value = o.gain

  src.connect(filter)
  filter.connect(gain)
  gain.connect(dest)
  src.start()

  let lfo: OscillatorNode | null = null
  let lfoGain: GainNode | null = null
  if (o.lfo) {
    lfo = ac.createOscillator()
    lfoGain = ac.createGain()
    lfo.frequency.value = o.lfo.rate
    lfoGain.gain.value = o.lfo.depth
    lfo.connect(lfoGain)
    lfoGain.connect(filter.frequency)
    lfo.start()
  }
  let gainLfo: OscillatorNode | null = null
  let gainLfoGain: GainNode | null = null
  if (o.gainLfo) {
    gainLfo = ac.createOscillator()
    gainLfo.frequency.value = o.gainLfo.rate
    gainLfoGain = ac.createGain()
    gainLfoGain.gain.value = o.gainLfo.depth * o.gain
    gainLfo.connect(gainLfoGain)
    gainLfoGain.connect(gain.gain)
    gainLfo.start()
  }

  return () => {
    try { src.stop() } catch { /* yoksay */ }
    try { lfo?.stop() } catch { /* yoksay */ }
    try { gainLfo?.stop() } catch { /* yoksay */ }
  }
}

/** Aralıklı yumuşak olay (çıtırtı, damla, kuş, sayfa) zamanlayıcısı. */
function every(ms: () => number, run: () => void): ReturnType<typeof setTimeout> {
  let timer: ReturnType<typeof setTimeout>
  const tick = () => {
    run()
    timer = setTimeout(tick, ms())
  }
  timer = setTimeout(tick, ms())
  return timer
}

function createMaster(ac: AudioContext, vol: number, fadeIn = 1.4): GainNode {
  const master = ac.createGain()
  const now = ac.currentTime
  master.gain.setValueAtTime(0.0001, now)
  master.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), now + fadeIn)
  master.connect(ac.destination)
  return master
}

/** Çalan bir ambiyansın kullanılabilir tutamacı (durdurma + canlı ses). */
function makeHandle(ac: AudioContext, master: GainNode, stops: Array<() => void>, timers: Array<ReturnType<typeof setTimeout>>): AmbientHandle {
  return {
    stop: () => stopMaster(ac, master, stops, timers),
    setVolume: (v: number) => {
      try {
        master.gain.setTargetAtTime(Math.max(0.0001, Math.min(0.35, v)), ac.currentTime, 0.05)
      } catch {
        /* yoksay */
      }
    },
  }
}

/** Master'ı yumuşakça kısar, sonra tüm düğümleri serbest bırakır. */
function stopMaster(ac: AudioContext, master: GainNode, stops: Array<() => void>, timers: Array<ReturnType<typeof setTimeout>>): void {
  for (const t of timers) clearTimeout(t)
  try {
    master.gain.cancelScheduledValues(ac.currentTime)
    master.gain.setTargetAtTime(0.0001, ac.currentTime, 0.18)
  } catch { /* yoksay */ }
  setTimeout(() => {
    for (const fn of stops) {
      try { fn() } catch { /* yoksay */ }
    }
    try { master.disconnect() } catch { /* yoksay */ }
  }, 900)
}

/** Kısa, yumuşak gürültü patlaması (çıtırtı / sayfa / gök gürültüsü / dalga köpüğü). */
function noiseBurst(
  ac: AudioContext,
  dest: AudioNode,
  opts: { color?: NoiseColor; duration: number; gain: number; filter: BiquadFilterType; frequency: number; q?: number; attack?: number; hold?: number },
): void {
  try {
    const src = ac.createBufferSource()
    src.buffer = noiseBuffer(ac, opts.color ?? 'white', 4)
    const filter = ac.createBiquadFilter()
    filter.type = opts.filter
    filter.frequency.value = opts.frequency
    filter.Q.value = opts.q ?? 0.7
    const env = ac.createGain()
    const t0 = ac.currentTime
    const attack = Math.max(0.004, opts.attack ?? 0.02)
    const hold = opts.hold ?? 0
    env.gain.setValueAtTime(0.0001, t0)
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), t0 + attack)
    if (hold > 0) env.gain.setValueAtTime(Math.max(0.0002, opts.gain), t0 + attack + hold)
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + hold + opts.duration)
    src.connect(filter)
    filter.connect(env)
    env.connect(dest)
    src.start(t0)
    src.stop(t0 + attack + hold + opts.duration + 0.05)
  } catch {
    /* yoksay */
  }
}

function toneBurst(
  ac: AudioContext,
  dest: AudioNode,
  opts: { type?: OscillatorType; from: number; to?: number; duration: number; gain: number; attack?: number },
): void {
  try {
    const osc = ac.createOscillator()
    osc.type = opts.type ?? 'sine'
    const t0 = ac.currentTime
    osc.frequency.setValueAtTime(opts.from, t0)
    if (opts.to && opts.to !== opts.from) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t0 + opts.duration)
    }
    const env = ac.createGain()
    const attack = Math.max(0.004, opts.attack ?? 0.015)
    env.gain.setValueAtTime(0.0001, t0)
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), t0 + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + opts.duration)
    osc.connect(env)
    env.connect(dest)
    osc.start(t0)
    osc.stop(t0 + attack + opts.duration + 0.05)
  } catch {
    /* yoksay */
  }
}

// ── Sesler ──────────────────────────────────────────────────────────────────

/** Yağmur: sıcak alçak uğultu + yumuşak yüksek tıslama + seyrek damla. */
function startRain(vol: number): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  const master = createMaster(ac, vol, 1.6)
  const stops = [
    addLayer(ac, master, { color: 'pink', gain: 0.8, filter: 'lowpass', frequency: 1100, q: 0.6, lfo: { rate: 0.06, depth: 140 }, gainLfo: { rate: 0.07, depth: 0.12 } }),
    addLayer(ac, master, { color: 'white', gain: 0.13, filter: 'bandpass', frequency: 3400, q: 0.5, lfo: { rate: 0.09, depth: 300 } }),
  ]
  const timers: Array<ReturnType<typeof setTimeout>> = []
  timers.push(every(() => 2200 + Math.random() * 5000, () => {
    noiseBurst(ac, master, { color: 'white', duration: 0.06, gain: 0.10 + Math.random() * 0.06, filter: 'bandpass', frequency: 1800 + Math.random() * 1600, q: 4, attack: 0.008 })
  }))
  return makeHandle(ac, master, stops, timers)
}

/** Şömine: sıcak uğultu + aralıklı yumuşak çıtırtı. */
function startFire(vol: number): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  const master = createMaster(ac, vol, 1.4)
  const stops = [
    addLayer(ac, master, { color: 'brown', gain: 0.9, filter: 'lowpass', frequency: 480, q: 0.6, gainLfo: { rate: 0.13, depth: 0.16 } }),
    addLayer(ac, master, { color: 'pink', gain: 0.12, filter: 'bandpass', frequency: 900, q: 0.5 }),
  ]
  const timers: Array<ReturnType<typeof setTimeout>> = []
  timers.push(every(() => 500 + Math.random() * 1800, () => {
    noiseBurst(ac, master, { color: 'white', duration: 0.045 + Math.random() * 0.05, gain: 0.16 + Math.random() * 0.14, filter: 'bandpass', frequency: 1600 + Math.random() * 1800, q: 3.5, attack: 0.006 })
  }))
  return makeHandle(ac, master, stops, timers)
}

/** Kafe: yumuşak kalabalık uğultusu + seyrek fincan tıkırtısı. */
function startCafe(vol: number): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  const master = createMaster(ac, vol, 1.5)
  const stops = [
    addLayer(ac, master, { color: 'pink', gain: 0.65, filter: 'bandpass', frequency: 620, q: 0.45, lfo: { rate: 0.12, depth: 120 }, gainLfo: { rate: 0.09, depth: 0.16 } }),
    addLayer(ac, master, { color: 'brown', gain: 0.35, filter: 'lowpass', frequency: 260, q: 0.6 }),
  ]
  const timers: Array<ReturnType<typeof setTimeout>> = []
  timers.push(every(() => 2800 + Math.random() * 5500, () => {
    toneBurst(ac, master, { type: 'sine', from: 1500 + Math.random() * 1100, duration: 0.28, gain: 0.07, attack: 0.006 })
  }))
  return makeHandle(ac, master, stops, timers)
}

/** Fırtına: alçak rüzgâr + seyrek, yumuşak gök gürültüsü. */
function startStorm(vol: number): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  const master = createMaster(ac, vol, 1.8)
  const stops = [
    addLayer(ac, master, { color: 'brown', gain: 0.95, filter: 'lowpass', frequency: 300, q: 0.6, lfo: { rate: 0.05, depth: 110 }, gainLfo: { rate: 0.06, depth: 0.22 } }),
    addLayer(ac, master, { color: 'pink', gain: 0.16, filter: 'bandpass', frequency: 800, q: 0.5, gainLfo: { rate: 0.04, depth: 0.08 } }),
  ]
  const timers: Array<ReturnType<typeof setTimeout>> = []
  timers.push(every(() => 8000 + Math.random() * 11000, () => {
    noiseBurst(ac, master, { color: 'brown', duration: 2.6, gain: 1.6, filter: 'lowpass', frequency: 130, q: 0.8, attack: 0.12, hold: 0.25 })
  }))
  return makeHandle(ac, master, stops, timers)
}

/** Okyanus: yavaşça kabarıp çekilen dalga. */
function startOcean(vol: number): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  const master = createMaster(ac, vol, 1.8)
  const stops = [
    addLayer(ac, master, { color: 'pink', gain: 0.75, filter: 'lowpass', frequency: 900, q: 0.5, lfo: { rate: 0.09, depth: 400 }, gainLfo: { rate: 0.085, depth: 0.55 } }),
    addLayer(ac, master, { color: 'white', gain: 0.10, filter: 'bandpass', frequency: 2200, q: 0.5, gainLfo: { rate: 0.085, depth: 0.08 } }),
  ]
  const timers: Array<ReturnType<typeof setTimeout>> = []
  return makeHandle(ac, master, stops, timers)
}

/** Orman: yaprak hışırtısı + seyrek, yumuşak kuş cıvıltısı. */
function startForest(vol: number): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  const master = createMaster(ac, vol, 1.6)
  const stops = [
    addLayer(ac, master, { color: 'pink', gain: 0.55, filter: 'bandpass', frequency: 1400, q: 0.6, lfo: { rate: 0.1, depth: 260 }, gainLfo: { rate: 0.08, depth: 0.18 } }),
    addLayer(ac, master, { color: 'brown', gain: 0.2, filter: 'lowpass', frequency: 320, q: 0.6 }),
  ]
  const timers: Array<ReturnType<typeof setTimeout>> = []
  timers.push(every(() => 4500 + Math.random() * 8000, () => {
    const base = 2100 + Math.random() * 1200
    toneBurst(ac, master, { type: 'sine', from: base, to: base * 1.35, duration: 0.09, gain: 0.14, attack: 0.02 })
    setTimeout(() => {
      toneBurst(ac, master, { type: 'sine', from: base * 1.1, to: base * 0.9, duration: 0.12, gain: 0.10, attack: 0.02 })
    }, 140)
  }))
  return makeHandle(ac, master, stops, timers)
}

/** Kütüphane: çok kısık oda tonu + seyrek sayfa hışırtısı. */
function startLibrary(vol: number): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  const master = createMaster(ac, vol, 1.6)
  const stops = [
    addLayer(ac, master, { color: 'brown', gain: 0.55, filter: 'lowpass', frequency: 330, q: 0.6, gainLfo: { rate: 0.05, depth: 0.06 } }),
  ]
  const timers: Array<ReturnType<typeof setTimeout>> = []
  timers.push(every(() => 6000 + Math.random() * 9000, () => {
    noiseBurst(ac, master, { color: 'white', duration: 0.22, gain: 0.22, filter: 'bandpass', frequency: 1900, q: 0.8, attack: 0.04 })
  }))
  return makeHandle(ac, master, stops, timers)
}

/** Kar: ince, yumuşak, yüksek frekanslı esinti. */
function startSnow(vol: number): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  const master = createMaster(ac, vol, 1.8)
  const stops = [
    addLayer(ac, master, { color: 'pink', gain: 0.6, filter: 'highpass', frequency: 1300, q: 0.5, gainLfo: { rate: 0.065, depth: 0.22 } }),
    addLayer(ac, master, { color: 'white', gain: 0.08, filter: 'bandpass', frequency: 3600, q: 0.5, lfo: { rate: 0.05, depth: 400 } }),
  ]
  const timers: Array<ReturnType<typeof setTimeout>> = []
  return makeHandle(ac, master, stops, timers)
}

export function startAmbient(kind: AmbientKind, vol = 0.08): AmbientHandle | null {
  const v = Math.max(0.01, Math.min(0.35, vol))
  switch (kind) {
    case 'fire': return startFire(v)
    case 'cafe': return startCafe(v)
    case 'storm': return startStorm(v)
    case 'ocean': return startOcean(v)
    case 'forest': return startForest(v)
    case 'library': return startLibrary(v)
    case 'snow': return startSnow(v)
    case 'rain':
    default: return startRain(v)
  }
}
