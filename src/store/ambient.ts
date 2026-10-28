// Sentetik ama gerçekçi ortam sesleri (AudioBuffer + Oscillator).
// MP3 gerekmez — tamamen Web Audio API ile üretilir.
//
// Mağazadan açılan her ses burada karşılığı olan bir üreticiye sahiptir;
// seçim cüzdanda (wallet.ambientSelected) tutulur ve oyun ekranı o sesi çalar.

export type AmbientKind = 'rain' | 'fire' | 'cafe' | 'storm' | 'ocean' | 'forest' | 'library' | 'snow'

export const AMBIENT_KINDS: AmbientKind[] = ['rain', 'fire', 'cafe', 'storm', 'ocean', 'forest', 'library', 'snow']

export interface AmbientHandle {
  stop: () => void
}

let ctx: AudioContext | null = null
function getCtx(): AudioContext | null {
  try {
    const AC = (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    if (!ctx) ctx = new AC()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch { return null }
}

function makeNoiseBuffer(ac: AudioContext, duration: number): AudioBuffer {
  const samples = Math.floor(ac.sampleRate * duration)
  const buf = ac.createBuffer(1, samples, ac.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < samples; i++) data[i] = Math.random() * 2 - 1
  return buf
}

interface NoiseOptions {
  filter?: BiquadFilterType
  frequency?: number
  q?: number
  /** Filtre frekansını yavaşça sallayan LFO hızı (Hz) ve derinliği (Hz). */
  lfo?: { rate: number; depth: number }
  /** Sesin yumuşak açılış süresi (saniye). */
  fadeIn?: number
}

/** Döngüsel gürültü kaynağı + filtre. */
function loopNoise(ac: AudioContext, vol: number, opts: NoiseOptions = {}): AmbientHandle & { gain: GainNode } {
  const src = ac.createBufferSource()
  src.buffer = makeNoiseBuffer(ac, 2)
  src.loop = true
  const filter = ac.createBiquadFilter()
  filter.type = opts.filter ?? 'lowpass'
  filter.frequency.value = opts.frequency ?? 800
  if (opts.q !== undefined) filter.Q.value = opts.q
  const gain = ac.createGain()
  const now = ac.currentTime
  const fade = Math.max(0, opts.fadeIn ?? 0.6)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), now + fade)
  src.connect(filter)
  filter.connect(gain)
  gain.connect(ac.destination)
  src.start()

  let lfo: OscillatorNode | null = null
  let lfoGain: GainNode | null = null
  if (opts.lfo) {
    lfo = ac.createOscillator()
    lfoGain = ac.createGain()
    lfo.frequency.value = opts.lfo.rate
    lfoGain.gain.value = opts.lfo.depth
    lfo.connect(lfoGain)
    lfoGain.connect(filter.frequency)
    lfo.start()
  }

  return {
    gain,
    stop: () => {
      try {
        src.stop()
        gain.gain.setTargetAtTime(0.0001, ac.currentTime, 0.2)
        lfo?.stop()
      } catch { /* yoksay */ }
    },
  }
}

/** Kısa, aralıklı sesler (cızırtı, kuş, sayfa hışırtısı) için zamanlayıcı. */
function every(ms: () => number, run: () => void): ReturnType<typeof setTimeout> {
  let timer: ReturnType<typeof setTimeout>
  const tick = () => {
    run()
    timer = setTimeout(tick, ms())
  }
  timer = setTimeout(tick, ms())
  return timer
}

function clearEvery(timer: ReturnType<typeof setTimeout> | null) {
  if (timer !== null) clearTimeout(timer)
}

// Yağmur: beyaz gürültü + alçak geçiren filtre + hafif dalgalanma.
export function startRain(vol = 0.08): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  return loopNoise(ac, vol, { filter: 'lowpass', frequency: 800, lfo: { rate: 0.07, depth: 120 } })
}

// Şömine: derin uğultu + aralıklı kıvılcım çıtırtısı.
export function startFire(vol = 0.07): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  const noise = loopNoise(ac, vol, { filter: 'lowpass', frequency: 420 })

  const rumble = ac.createOscillator()
  rumble.type = 'triangle'
  rumble.frequency.value = 65
  const rumbleGain = ac.createGain()
  rumbleGain.gain.value = vol * 0.8
  rumble.connect(rumbleGain)
  rumbleGain.connect(ac.destination)
  rumble.start()

  const crackle = () => {
    try {
      const c = ac.createBufferSource()
      c.buffer = makeNoiseBuffer(ac, 0.05)
      const g = ac.createGain()
      g.gain.setValueAtTime(vol * 0.5, ac.currentTime)
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.05)
      const hp = ac.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = 1800
      c.connect(hp); hp.connect(g); g.connect(ac.destination)
      c.start(); c.stop(ac.currentTime + 0.06)
    } catch { /* yoksay */ }
  }
  const timer = every(() => 900 + Math.random() * 2200, crackle)

  return {
    stop: () => {
      clearEvery(timer)
      noise.stop()
      try { rumble.stop() } catch { /* yoksay */ }
    },
  }
}

// Kafe: alçak uğultu + ara sıra fincan tıkırtısı.
export function startCafe(vol = 0.07): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  const murmur = loopNoise(ac, vol, { filter: 'lowpass', frequency: 600, lfo: { rate: 0.12, depth: 90 } })

  const clink = () => {
    try {
      const osc = ac.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = 1600 + Math.random() * 900
      const g = ac.createGain()
      g.gain.setValueAtTime(vol * 0.25, ac.currentTime)
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.35)
      osc.connect(g); g.connect(ac.destination)
      osc.start(); osc.stop(ac.currentTime + 0.36)
    } catch { /* yoksay */ }
  }
  const timer = every(() => 2500 + Math.random() * 5000, clink)

  return { stop: () => { clearEvery(timer); murmur.stop() } }
}

// Fırtına: kalın rüzgâr + ara sıra gök gürültüsü.
export function startStorm(vol = 0.08): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  const wind = loopNoise(ac, vol, { filter: 'lowpass', frequency: 320, lfo: { rate: 0.05, depth: 140 } })

  const thunder = () => {
    try {
      const boom = ac.createOscillator()
      boom.type = 'sawtooth'
      boom.frequency.setValueAtTime(55, ac.currentTime)
      boom.frequency.exponentialRampToValueAtTime(28, ac.currentTime + 1.4)
      const lp = ac.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 180
      const g = ac.createGain()
      g.gain.setValueAtTime(0.0001, ac.currentTime)
      g.gain.exponentialRampToValueAtTime(vol * 1.8, ac.currentTime + 0.08)
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 1.8)
      boom.connect(lp); lp.connect(g); g.connect(ac.destination)
      boom.start(); boom.stop(ac.currentTime + 1.9)
    } catch { /* yoksay */ }
  }
  const timer = every(() => 7000 + Math.random() * 9000, thunder)

  return { stop: () => { clearEvery(timer); wind.stop() } }
}

// Okyanus: yavaşça kabaran çekilen dalga gürültüsü.
export function startOcean(vol = 0.08): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  return loopNoise(ac, vol, { filter: 'lowpass', frequency: 520, lfo: { rate: 0.11, depth: 320 }, fadeIn: 1.2 })
}

// Orman: yaprak hışırtısı + seyrek kuş cıvıltısı.
export function startForest(vol = 0.06): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  const leaves = loopNoise(ac, vol, { filter: 'bandpass', frequency: 1100, q: 0.7, lfo: { rate: 0.09, depth: 260 } })

  const bird = () => {
    try {
      const osc = ac.createOscillator()
      osc.type = 'sine'
      const t0 = ac.currentTime
      const base = 2200 + Math.random() * 1400
      osc.frequency.setValueAtTime(base, t0)
      osc.frequency.exponentialRampToValueAtTime(base * 1.5, t0 + 0.09)
      osc.frequency.exponentialRampToValueAtTime(base * 0.9, t0 + 0.22)
      const g = ac.createGain()
      g.gain.setValueAtTime(0.0001, t0)
      g.gain.exponentialRampToValueAtTime(vol * 0.5, t0 + 0.03)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28)
      osc.connect(g); g.connect(ac.destination)
      osc.start(); osc.stop(t0 + 0.3)
    } catch { /* yoksay */ }
  }
  const timer = every(() => 4000 + Math.random() * 7000, bird)

  return { stop: () => { clearEvery(timer); leaves.stop() } }
}

// Kütüphane: neredeyse sessiz oda + ara sıra sayfa hışırtısı.
export function startLibrary(vol = 0.05): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  const room = loopNoise(ac, vol * 0.35, { filter: 'lowpass', frequency: 380 })

  const page = () => {
    try {
      const rustle = ac.createBufferSource()
      rustle.buffer = makeNoiseBuffer(ac, 0.18)
      const bp = ac.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 2400
      bp.Q.value = 0.8
      const g = ac.createGain()
      g.gain.setValueAtTime(0.0001, ac.currentTime)
      g.gain.exponentialRampToValueAtTime(vol * 0.8, ac.currentTime + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.18)
      rustle.connect(bp); bp.connect(g); g.connect(ac.destination)
      rustle.start(); rustle.stop(ac.currentTime + 0.2)
    } catch { /* yoksay */ }
  }
  const timer = every(() => 6000 + Math.random() * 8000, page)

  return { stop: () => { clearEvery(timer); room.stop() } }
}

// Kar: ince, yüksek frekanslı rüzgâr.
export function startSnow(vol = 0.05): AmbientHandle | null {
  const ac = getCtx(); if (!ac) return null
  return loopNoise(ac, vol, { filter: 'highpass', frequency: 1800, lfo: { rate: 0.06, depth: 500 }, fadeIn: 1 })
}

/** Cüzdandaki seçime göre doğru ortam sesini başlatır. */
export function startAmbient(kind: AmbientKind, vol = 0.08): AmbientHandle | null {
  switch (kind) {
    case 'fire': return startFire(vol)
    case 'cafe': return startCafe(vol)
    case 'storm': return startStorm(vol)
    case 'ocean': return startOcean(vol)
    case 'forest': return startForest(vol)
    case 'library': return startLibrary(vol)
    case 'snow': return startSnow(vol)
    case 'rain':
    default: return startRain(vol)
  }
}
