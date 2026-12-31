#!/usr/bin/env node
// Çeviri tutarlılık denetimi.
// tr.json referans (kaynak) kabul edilir; en.json ve languages/*.json ile karşılaştırılır.
// Eksik / fazladan / boş anahtarlar ve kaybolan {{değişken}}ler raporlanır.
//
// Kullanım: node scripts/check-i18n.mjs   (npm run i18n:check)
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const i18nDir = join(here, '..', 'src', 'i18n')
const source = 'tr'

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out)
    else out[key] = v
  }
  return out
}

function load(path) {
  return flatten(JSON.parse(readFileSync(path, 'utf8')))
}

function varsOf(value) {
  if (typeof value !== 'string') return new Set()
  const set = new Set()
  for (const m of value.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)) set.add(m[1].trim())
  return set
}

const sourcePath = join(i18nDir, `${source}.json`)
const sourceKeys = load(sourcePath)
const sourceSet = new Set(Object.keys(sourceKeys))

const targets = []
targets.push({ code: 'en', path: join(i18nDir, 'en.json') })
const langDir = join(i18nDir, 'languages')
if (existsSync(langDir)) {
  for (const f of readdirSync(langDir).filter((f) => f.endsWith('.json')).sort()) {
    targets.push({ code: f.replace(/\.json$/, ''), path: join(langDir, f) })
  }
}

let problems = 0

console.log(`Kaynak (${source}): ${sourceSet.size} anahtar\n`)

for (const { code, path } of targets) {
  if (!existsSync(path)) {
    console.log(`! ${code}: dosya yok (${path})`)
    problems++
    continue
  }
  const keys = load(path)
  const set = new Set(Object.keys(keys))
  const missing = [...sourceSet].filter((k) => !set.has(k))
  const extra = [...set].filter((k) => !sourceSet.has(k))
  const empty = [...set].filter((k) => {
    // Kaynakta da boş olan değerler (ör. kasıtlı boş bırakılan metin) sorun sayılmaz.
    if (typeof sourceKeys[k] === 'string' && sourceKeys[k].trim() === '') return false
    return keys[k] === null || (typeof keys[k] === 'string' && keys[k].trim() === '')
  })
  const varMismatch = []
  for (const k of sourceSet) {
    if (!set.has(k)) continue
    const a = varsOf(sourceKeys[k])
    const b = varsOf(keys[k])
    const diff =
      [...a].some((x) => !b.has(x)) || [...b].some((x) => !a.has(x))
    if (diff) varMismatch.push(`${k} (${source}:[${[...a].join(',')}] ${code}:[${[...b].join(',')}])`)
  }

  const errs = missing.length + empty.length + varMismatch.length
  const flag = errs === 0 && extra.length === 0 ? 'OK ' : '!! '
  console.log(
    `${flag}${code}: ${set.size} anahtar | eksik=${missing.length} fazla=${extra.length} boş=${empty.length} değişken-uyuşmazlığı=${varMismatch.length}`,
  )
  if (missing.length) console.log(`    eksik: ${missing.slice(0, 20).join(', ')}${missing.length > 20 ? ' …' : ''}`)
  if (extra.length) console.log(`    fazla: ${extra.slice(0, 20).join(', ')}${extra.length > 20 ? ' …' : ''}`)
  if (empty.length) console.log(`    boş: ${empty.slice(0, 20).join(', ')}${empty.length > 20 ? ' …' : ''}`)
  if (varMismatch.length) console.log(`    değişken: ${varMismatch.slice(0, 20).join(' | ')}`)
  problems += errs
}

// ── Kod taraması: t('anahtar') çağrılarında kullanılan anahtarlar sözlükte var mı? ──
// (şablon dizgileri t(`a.${b}`) statik olarak çözülemez; onlar atlanır)
const srcRoot = join(here, '..', 'src')
const codeFiles = []
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === 'i18n' || name === 'node_modules') continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full)
    else if (/\.(ts|tsx)$/.test(name)) codeFiles.push(full)
  }
}
walk(srcRoot)
const used = new Map() // anahtar -> ilk görüldüğü dosya
const re = /\bt\(\s*['"]([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)['"]/g
for (const file of codeFiles) {
  const text = readFileSync(file, 'utf8')
  for (const m of text.matchAll(re)) {
    if (!used.has(m[1])) used.set(m[1], relative(join(here, '..'), file))
  }
}
const missingInCode = [...used.entries()].filter(([k]) => !sourceSet.has(k))
if (missingInCode.length) {
  console.log('')
  for (const [k, f] of missingInCode) console.log(`! kodda kullanılan anahtar sözlükte yok: ${k} (${f})`)
  problems += missingInCode.length
}

// Kullanılmayan anahtarlar (şablonla üretilenler yanlış pozitif olabilir; bilgi amaçlı).
const filesWithCode = codeFiles.map((f) => readFileSync(f, 'utf8')).join('\n')
const unused = [...sourceSet].filter((k) => !used.has(k) && !filesWithCode.includes(k))
if (unused.length) {
  console.log(`\nBilgi: ${unused.length} anahtar kodda birebir görünmüyor (şablonla üretiliyor olabilir):`)
  console.log('    ' + unused.slice(0, 30).join(', ') + (unused.length > 30 ? ' …' : ''))
}

console.log('')
if (problems > 0) {
  console.error(`✗ ${problems} sorun bulundu.`)
  process.exit(1)
} else {
  console.log('✓ Tüm diller kaynak anahtar yapısıyla uyumlu; kodda kullanılan tüm anahtarlar tanımlı.')
}
