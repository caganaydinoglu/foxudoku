import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, BookOpen, CloudLightning, CloudRain, Coffee, Coins, Eye, Flame, Gift, Hourglass, Lightbulb, LifeBuoy, Package, Palette, Play, Shield, ShieldCheck, Shirt, Snowflake, Sparkles, BatteryCharging, Square, Trees, Volume2, Waves, Zap } from "lucide-react"
import {
  FREEHINT_PRICE,
  FREEZE_PRICE,
  GOLD_PRICE,
  HINT_PRICE,
  MAX_BUFFS,
  MAX_FREEZES,
  MULT_PRICE,
  OPENER_PRICE,
  ERROR_ABSORB_PRICE,
  REVIVE_PRICE,
  TIME_SHIELD_PRICE,
  ROSE_PRICE,
  AMBIENT_FIRE_PRICE,
  AMBIENT_CAFE_PRICE,
  AMBIENT_STORM_PRICE,
  AMBIENT_OCEAN_PRICE,
  AMBIENT_FOREST_PRICE,
  AMBIENT_LIBRARY_PRICE,
  AMBIENT_SNOW_PRICE,
  SHIELD_PRICE,
  buyAccessory,
  buyItem,
  ownsAccessory,
  ownsAmbient,
  selectAmbient,
  setEquipped,
  setNextUse,
  type AmbientKind,
  type BuffKind,
  type ShopItem,
  type Wallet,
} from '../store/wallet'
import {
  ACCESSORIES,
  ACCESSORY_SLOTS,
  accessoryRarity,
  accessoriesBySlot,
  type Accessory,
} from '../domain/accessories'
import { FoxLogo } from '../components/FoxLogo'
import { useEscapeKey } from '../components/a11y'
import { resumeAmbientAudio, startAmbient, type AmbientHandle } from '../store/ambient'
import { CHEST_COSMETICS, CHEST_PRICE, openChest, type ChestReward } from '../store/chest'
import { CHEST_COSMETIC_IDS, accessoryById } from '../domain/accessories'
import type { AppSettings } from '../store/settings'

type Nav = 'game' | 'streak' | 'stats' | 'settings' | 'badges' | 'shop' | 'lessons'
type ShopTab = 'outfits' | 'boosters' | 'themes' | 'ambience' | 'chest'

/** Satın alma sonrası otomatik "sonraki oyunda kullan" işaretlenecek tüketilebilirler. */
const BUFF_OF_ITEM: Partial<Record<ShopItem, BuffKind>> = {
  shield: 'shield', hint: 'hint', mult: 'mult', freehint: 'freehint',
  opener: 'opener', timeShield: 'timeShield', errorAbsorb: 'errorAbsorb', revive: 'revive',
}
/** Satın alma sonrası hemen önizlenecek/etkinleştirilecek ortam sesleri. */
const AMBIENT_OF_ITEM: Partial<Record<ShopItem, AmbientKind>> = {
  ambientFire: 'fire', ambientCafe: 'cafe', ambientStorm: 'storm', ambientOcean: 'ocean',
  ambientForest: 'forest', ambientLibrary: 'library', ambientSnow: 'snow',
}

const TABS: { id: ShopTab; icon: React.ReactNode }[] = [
  { id: 'outfits', icon: <Shirt size={16} /> },
  { id: 'boosters', icon: <BatteryCharging size={16} /> },
  { id: 'themes', icon: <Palette size={16} /> },
  { id: 'ambience', icon: <Volume2 size={16} /> },
  { id: 'chest', icon: <Package size={16} /> },
]

export function ShopScreen({
  wallet,
  onWallet,
  onNav,
  settings,
  onSettingsChange,
}: {
  wallet: Wallet
  onWallet: (w: Wallet) => void
  onNav: (n: Nav) => void
  settings: AppSettings
  onSettingsChange: (s: AppSettings) => void
}) {
  const [msg, setMsg] = useState<string | null>(null)
  const [tab, setTab] = useState<ShopTab>('outfits')
  const [preview, setPreview] = useState<AmbientKind | null>(null)
  const [chestResult, setChestResult] = useState<ChestReward | null>(null)
  useEscapeKey(() => setChestResult(null), chestResult !== null)
  const previewRef = useRef<AmbientHandle | null>(null)
  const { t } = useTranslation()
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  const stopPreview = () => {
    previewRef.current?.stop?.()
    previewRef.current = null
    setPreview(null)
  }
  const playPreview = (kind: AmbientKind, force = false) => {
    if (preview === kind && !force) {
      stopPreview()
      return
    }
    previewRef.current?.stop?.()
    previewRef.current = null
    resumeAmbientAudio()
    const vol = Math.max(0.05, Math.min(0.35, settingsRef.current.ambientVolume || 0.1))
    const handle = startAmbient(kind, vol)
    previewRef.current = handle
    setPreview(handle ? kind : null)
  }
  const enableAmbient = () => {
    if (!settingsRef.current.ambientEnabled) {
      onSettingsChange({ ...settingsRef.current, ambientEnabled: true })
    }
  }
  // Sekmeden çıkınca veya ekrandan ayrılınca önizlemeyi durdur.
  useEffect(() => {
    if (tab !== 'ambience') stopPreview()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])
  useEffect(() => () => {
    previewRef.current?.stop?.()
    previewRef.current = null
  }, [])

  // Stok üst sınırda mı? (satın alma sessizce yutulduğunda doğru mesajı seçmek için)
  const isMaxed = (item: ShopItem): boolean => {
    if (item === 'freeze') return wallet.freezes >= MAX_FREEZES
    if (item === 'shield') return wallet.shields >= MAX_BUFFS
    if (item === 'hint') return wallet.hints >= MAX_BUFFS
    if (item === 'mult') return wallet.mults >= MAX_BUFFS
    if (item === 'freehint') return wallet.freeHints >= MAX_BUFFS
    if (item === 'opener') return wallet.openers >= MAX_BUFFS
    if (item === 'timeShield') return wallet.timeShields >= MAX_BUFFS
    if (item === 'errorAbsorb') return wallet.errorAbsorbs >= MAX_BUFFS
    if (item === 'revive') return wallet.revives >= MAX_BUFFS
    if (item === 'gold') return wallet.goldUnlocked
    if (item === 'rose') return wallet.roseUnlocked
    return false
  }

  const buy = (item: ShopItem, name: string) => {
    let after = buyItem(item)
    const buffKind = BUFF_OF_ITEM[item]
    if (buffKind) {
      // Alınan güçlendirici sonraki oyun için otomatik işaretlenir; oyuncunun
      // ayrıca küçük bir anahtarı bulması gerekmez.
      after = setNextUse(buffKind, true)
      onWallet(after)
      if (after.coins < wallet.coins) setMsg(t('shop.boughtArmed', { name }))
      else if (isMaxed(item)) setMsg(t('shop.maxed'))
      else setMsg(t('shop.insufficient'))
      return
    }
    onWallet(after)
    // Tek güvenilir işaret: para gerçekten düştü mü? (kalıcı kilitler ve sesler dahil)
    if (after.coins < wallet.coins) {
      setMsg(t('shop.bought', { name }))
      const ambientKind = AMBIENT_OF_ITEM[item]
      if (ambientKind) {
        enableAmbient()
        playPreview(ambientKind, true)
      }
    } else if (isMaxed(item)) setMsg(t('shop.maxed'))
    else setMsg(t('shop.insufficient'))
  }

  const useAmbientInGame = (kind: AmbientKind) => {
    const selected = wallet.ambientSelected === kind
    if (selected && settingsRef.current.ambientEnabled) {
      // Zaten oyunda açık olan ses: kapat.
      stopPreview()
      onSettingsChange({ ...settingsRef.current, ambientEnabled: false })
      return
    }
    onWallet(selectAmbient(kind))
    enableAmbient()
    playPreview(kind, true)
  }

  // Çevre sesleri: yağmur ücretsiz varsayılan; diğerleri satın alınır ve seçilir.
  const ambientRows: { kind: AmbientKind; icon: React.ReactNode; item: ShopItem | null; price: number }[] = [
    { kind: 'rain', icon: <CloudRain size={26} />, item: null, price: 0 },
    { kind: 'fire', icon: <Flame size={26} />, item: 'ambientFire', price: AMBIENT_FIRE_PRICE },
    { kind: 'cafe', icon: <Coffee size={26} />, item: 'ambientCafe', price: AMBIENT_CAFE_PRICE },
    { kind: 'storm', icon: <CloudLightning size={26} />, item: 'ambientStorm', price: AMBIENT_STORM_PRICE },
    { kind: 'ocean', icon: <Waves size={26} />, item: 'ambientOcean', price: AMBIENT_OCEAN_PRICE },
    { kind: 'forest', icon: <Trees size={26} />, item: 'ambientForest', price: AMBIENT_FOREST_PRICE },
    { kind: 'library', icon: <BookOpen size={26} />, item: 'ambientLibrary', price: AMBIENT_LIBRARY_PRICE },
    { kind: 'snow', icon: <Snowflake size={26} />, item: 'ambientSnow', price: AMBIENT_SNOW_PRICE },
  ]

  const toggle = (kind: BuffKind) => {
    const key = {
      shield: wallet.useShieldNext,
      hint: wallet.useHintNext,
      mult: wallet.useMultNext,
      freehint: wallet.useFreeHintNext,
      opener: wallet.useOpenerNext,
      timeShield: wallet.useTimeShieldNext,
      errorAbsorb: wallet.useErrorAbsorbNext,
      revive: wallet.useReviveNext,
    }[kind]
    onWallet(setNextUse(kind, !key))
  }

  const buyAcc = (acc: Accessory) => {
    const wasOwned = ownsAccessory(wallet, acc.id)
    const after = buyAccessory(acc.id)
    onWallet(after)
    setMsg(!wasOwned && ownsAccessory(after, acc.id) ? t('shop.bought', { name: t(`accessories.${acc.id}.name`) }) : t('shop.insufficient'))
  }

  const openOneChest = () => {
    if (wallet.coins < CHEST_PRICE) return
    const res = openChest()
    if (!res) return
    onWallet(res.wallet)
    setChestResult(res.reward)
    setMsg(null)
  }

  const wearAcc = (acc: Accessory) => {
    const worn = wallet.equipped[acc.slot] === acc.id
    onWallet(setEquipped(acc.slot, worn ? null : acc.id))
  }

  // Vitrin: koleksiyon ilerlemesi ve takılı parçaların adları.
  const ownedCount = useMemo(
    () => ACCESSORIES.filter((a) => ownsAccessory(wallet, a.id)).length,
    [wallet],
  )
  const ownedPct = Math.round((ownedCount / ACCESSORIES.length) * 100)
  const wornNames = ACCESSORY_SLOTS
    .map((slot) => wallet.equipped[slot])
    .filter((id): id is string => !!id)
    .map((id) => t(`accessories.${id}.name`))

  return (
    <>
      <header className="topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="icon-btn" onClick={() => onNav('game')} title={t('common.back')}>
            <ArrowLeft size={20} />
          </button>
          <h1 className="page-title">{t('shop.title')}</h1>
        </div>
        <div className="coin-pill">
          <Coins size={16} /> {wallet.coins}
        </div>
      </header>

      <div className="page">
        {/* Vitrin: tilki, koleksiyon ilerlemesi ve takılı parçalar */}
        <div className="shop-hero">
          <div className="shop-hero-glow" aria-hidden />
          <div className="shop-hero-fox">
            <FoxLogo size={148} equipped={wallet.equipped} />
          </div>
          <div className="shop-hero-info">
            <div className="shop-hero-title">{t('shop.accessoryTitle')}</div>
            <div className="shop-hero-count">{t('shop.collection', { owned: ownedCount, total: ACCESSORIES.length })}</div>
            <div className="shop-progress" role="progressbar" aria-valuenow={ownedPct} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${ownedPct}%` }} />
            </div>
            <div className="shop-hero-worn">{wornNames.length ? wornNames.join(' · ') : t('shop.heroEmpty')}</div>
          </div>
        </div>
        <div className="shop-hero-sub">{t('shop.accessorySub')}</div>

        {msg && <div className="sync-msg">{msg}</div>}

        {/* Kategori sekmeleri */}
        <div className="shop-tabs" role="tablist">
          {TABS.map(({ id, icon }) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'shop-tab on' : 'shop-tab'}
              onClick={() => { setTab(id); setMsg(null) }}
            >
              {icon}
              {t(`shop.tabs.${id}`)}
            </button>
          ))}
        </div>

        {tab === 'outfits' && (
          <>
            {ACCESSORY_SLOTS.map((slot) => {
              const items = accessoriesBySlot(slot)
              const ownedHere = items.filter((a) => ownsAccessory(wallet, a.id)).length
              return (
                <section key={slot} className="slot-section">
                  <div className="slot-head">
                    <span>{t(`shop.slot.${slot}`)}</span>
                    <span className="slot-count">{ownedHere}/{items.length}</span>
                  </div>
                  {items.map((acc) => {
                    const owned = ownsAccessory(wallet, acc.id)
                    const worn = wallet.equipped[acc.slot] === acc.id
                    const rarity = accessoryRarity(acc)
                    return (
                      <div className={worn ? 'card shop-row accessory-row worn' : 'card shop-row accessory-row'} key={acc.id}>
                        <div className="accessory-thumb">
                          <FoxLogo size={46} equipped={{ [acc.slot]: acc.id }} />
                        </div>
                        <div className="accessory-main">
                          <div className="accessory-name">
                            <b>{t(`accessories.${acc.id}.name`)}</b>
                            {/* Nadirlik yalnızca satın alma kararında anlamlı; giyiliyken yerini durum etiketine bırakır. */}
                            {!worn && <span className={`rarity rarity-${rarity}`}>{t(`shop.rarity.${rarity}`)}</span>}
                            {worn && <span className="owned-pill">{t('shop.equippedTag')}</span>}
                          </div>
                          <span className="accessory-desc">{t(`accessories.${acc.id}.desc`)}</span>
                        </div>
                        {owned ? (
                          <button className={worn ? 'buy-btn worn' : 'buy-btn'} onClick={() => wearAcc(acc)}>
                            {worn ? t('shop.unequip') : t('shop.equip')}
                          </button>
                        ) : (
                          <button className="buy-btn" disabled={wallet.coins < acc.price} onClick={() => buyAcc(acc)}>
                            <Coins size={14} /> {acc.price}
                          </button>
                        )}
                      </div>
                    )
                  })}
                </section>
              )
            })}
            <section className="slot-section">
              <div className="slot-head">
                <span>{t('shop.chestCollection')}</span>
                <span className="slot-count">{CHEST_COSMETICS.filter((c) => ownsAccessory(wallet, c.id)).length}/{CHEST_COSMETICS.length}</span>
              </div>
              {CHEST_COSMETICS.map((c) => {
                const owned = ownsAccessory(wallet, c.id)
                const worn = wallet.equipped[c.slot] === c.id
                const acc = accessoryById(c.id)
                return (
                  <div className={worn ? 'card shop-row accessory-row worn' : 'card shop-row accessory-row'} key={c.id}>
                    <div className="accessory-thumb">
                      <FoxLogo size={46} equipped={{ [c.slot]: c.id }} />
                    </div>
                    <div className="accessory-main">
                      <div className="accessory-name">
                        <b>{t(`accessories.${c.id}.name`)}</b>
                        {worn ? (
                          <span className="owned-pill">{t('shop.equippedTag')}</span>
                        ) : (
                          <span className="rarity rarity-epic">{t('shop.rarity.epic')}</span>
                        )}
                      </div>
                      <span className="accessory-desc">{t(`accessories.${c.id}.desc`)}</span>
                    </div>
                    {owned ? (
                      <button
                        className={worn ? 'buy-btn worn' : 'buy-btn'}
                        onClick={() => onWallet(setEquipped(c.slot, worn ? null : c.id))}
                      >
                        {worn ? t('shop.unequip') : t('shop.equip')}
                      </button>
                    ) : (
                      <button className="buy-btn" disabled onClick={() => undefined}>
                        {t('shop.chestOnly')}
                      </button>
                    )}
                    {acc ? null : null}
                  </div>
                )
              })}
            </section>
          </>
        )}

        {tab === 'boosters' && (
          <>
            <p className="shop-hint">{t('shop.boostersHint')}</p>
            <ShopRow
              icon={<Snowflake size={26} />}
              cls="cat-hiz"
              name={t('shop.items.freeze.name')}
              desc={t('shop.items.freeze.desc')}
              price={FREEZE_PRICE}
              owned={`${wallet.freezes}/${MAX_FREEZES}`}
              canBuy={wallet.coins >= FREEZE_PRICE && wallet.freezes < MAX_FREEZES}
              onBuy={() => buy('freeze', t('shop.buyNames.freeze'))}
            />

            <ShopRow
              icon={<Shield size={26} />}
              cls="cat-zorluk"
              name={t('shop.items.shield.name')}
              desc={t('shop.items.shield.desc')}
              price={SHIELD_PRICE}
              owned={`${wallet.shields}/${MAX_BUFFS}`}
              canBuy={wallet.coins >= SHIELD_PRICE && wallet.shields < MAX_BUFFS}
              onBuy={() => buy('shield', t('shop.buyNames.shield'))}
              toggle={wallet.shields > 0 ? <ToggleMini label={t('shop.useNext')} checked={wallet.useShieldNext} onChange={() => toggle('shield')} /> : undefined}
            />

            <ShopRow
              icon={<Lightbulb size={26} />}
              cls="cat-skor"
              name={t('shop.items.hint.name')}
              desc={t('shop.items.hint.desc')}
              price={HINT_PRICE}
              owned={`${wallet.hints}/${MAX_BUFFS}`}
              canBuy={wallet.coins >= HINT_PRICE && wallet.hints < MAX_BUFFS}
              onBuy={() => buy('hint', t('shop.buyNames.hint'))}
              toggle={wallet.hints > 0 ? <ToggleMini label={t('shop.useNext')} checked={wallet.useHintNext} onChange={() => toggle('hint')} /> : undefined}
            />

            <ShopRow
              icon={<Zap size={26} />}
              cls="cat-skor"
              name={t('shop.items.mult.name')}
              desc={t('shop.items.mult.desc')}
              price={MULT_PRICE}
              owned={`${wallet.mults}/${MAX_BUFFS}`}
              canBuy={wallet.coins >= MULT_PRICE && wallet.mults < MAX_BUFFS}
              onBuy={() => buy('mult', t('shop.buyNames.mult'))}
              toggle={wallet.mults > 0 ? <ToggleMini label={t('shop.useNext')} checked={wallet.useMultNext} onChange={() => toggle('mult')} /> : undefined}
            />

            <ShopRow
              icon={<Gift size={26} />}
              cls="cat-ustalik"
              name={t('shop.items.freehint.name')}
              desc={t('shop.items.freehint.desc')}
              price={FREEHINT_PRICE}
              owned={`${wallet.freeHints}/${MAX_BUFFS}`}
              canBuy={wallet.coins >= FREEHINT_PRICE && wallet.freeHints < MAX_BUFFS}
              onBuy={() => buy('freehint', t('shop.buyNames.freehint'))}
              toggle={wallet.freeHints > 0 ? <ToggleMini label={t('shop.useNext')} checked={wallet.useFreeHintNext} onChange={() => toggle('freehint')} /> : undefined}
            />

            <ShopRow
              icon={<Eye size={26} />}
              cls="cat-oyun"
              name={t('shop.items.opener.name')}
              desc={t('shop.items.opener.desc')}
              price={OPENER_PRICE}
              owned={`${wallet.openers}/${MAX_BUFFS}`}
              canBuy={wallet.coins >= OPENER_PRICE && wallet.openers < MAX_BUFFS}
              onBuy={() => buy('opener', t('shop.buyNames.opener'))}
              toggle={wallet.openers > 0 ? <ToggleMini label={t('shop.useNext')} checked={wallet.useOpenerNext} onChange={() => toggle('opener')} /> : undefined}
            />

            <ShopRow
              icon={<Hourglass size={26} />}
              cls="cat-hiz"
              name={t('shop.items.timeShield.name')}
              desc={t('shop.items.timeShield.desc')}
              price={TIME_SHIELD_PRICE}
              owned={`${wallet.timeShields}/${MAX_BUFFS}`}
              canBuy={wallet.coins >= TIME_SHIELD_PRICE && wallet.timeShields < MAX_BUFFS}
              onBuy={() => buy('timeShield', t('shop.buyNames.timeShield'))}
              toggle={wallet.timeShields > 0 ? <ToggleMini label={t('shop.useNext')} checked={wallet.useTimeShieldNext} onChange={() => toggle('timeShield')} /> : undefined}
            />

            <ShopRow
              icon={<ShieldCheck size={26} />}
              cls="cat-zorluk"
              name={t('shop.items.errorAbsorb.name')}
              desc={t('shop.items.errorAbsorb.desc')}
              price={ERROR_ABSORB_PRICE}
              owned={`${wallet.errorAbsorbs}/${MAX_BUFFS}`}
              canBuy={wallet.coins >= ERROR_ABSORB_PRICE && wallet.errorAbsorbs < MAX_BUFFS}
              onBuy={() => buy('errorAbsorb', t('shop.buyNames.errorAbsorb'))}
              toggle={wallet.errorAbsorbs > 0 ? <ToggleMini label={t('shop.useNext')} checked={wallet.useErrorAbsorbNext} onChange={() => toggle('errorAbsorb')} /> : undefined}
            />

            <ShopRow
              icon={<LifeBuoy size={26} />}
              cls="cat-ustalik"
              name={t('shop.items.revive.name')}
              desc={t('shop.items.revive.desc')}
              price={REVIVE_PRICE}
              owned={`${wallet.revives}/${MAX_BUFFS}`}
              canBuy={wallet.coins >= REVIVE_PRICE && wallet.revives < MAX_BUFFS}
              onBuy={() => buy('revive', t('shop.buyNames.revive'))}
              toggle={wallet.revives > 0 ? <ToggleMini label={t('shop.useNext')} checked={wallet.useReviveNext} onChange={() => toggle('revive')} /> : undefined}
            />
          </>
        )}

        {tab === 'themes' && (
          <>
            <ShopRow
              icon={<Palette size={26} />}
              cls="cat-skor"
              name={t('shop.items.gold.name')}
              desc={t('shop.items.gold.desc')}
              price={GOLD_PRICE}
              owned={wallet.goldUnlocked ? t('shop.unlocked') : t('shop.locked')}
              canBuy={!wallet.goldUnlocked && wallet.coins >= GOLD_PRICE}
              onBuy={() => buy('gold', t('shop.buyNames.gold'))}
            />

            <ShopRow
              icon={<Palette size={26} />}
              cls="cat-rozet"
              name={t('shop.items.rose.name')}
              desc={t('shop.items.rose.desc')}
              price={ROSE_PRICE}
              owned={wallet.roseUnlocked ? t('shop.unlocked') : t('shop.locked')}
              canBuy={!wallet.roseUnlocked && wallet.coins >= ROSE_PRICE}
              onBuy={() => buy('rose', t('shop.buyNames.rose'))}
            />
          </>
        )}

        {tab === 'ambience' && (
          <>
            <p className="shop-hint">{t('shop.ambientHint')}</p>
            {/* Çevre sesleri: yağmur ücretsiz varsayılan, diğerleri satın alınıp seçilir */}
            {ambientRows.map(({ kind, icon, item, price }) => {
              const owned = ownsAmbient(wallet, kind)
              const selected = wallet.ambientSelected === kind
              const key = `ambient${kind.charAt(0).toUpperCase()}${kind.slice(1)}`
              return (
                <ShopRow
                  key={kind}
                  icon={icon}
                  cls="cat-ambient"
                  name={t(`shop.items.${key}.name`)}
                  desc={t(`shop.items.${key}.desc`)}
                  price={owned ? undefined : price}
                  owned={owned ? t('shop.unlocked') : t('shop.locked')}
                  canBuy={!owned && wallet.coins >= price}
                  onBuy={item ? () => buy(item, t(`shop.buyNames.${key}`)) : undefined}
                  toggle={
                    owned ? (
                      <button
                        className="toggle-mini"
                        onClick={() => playPreview(kind)}
                        aria-pressed={preview === kind}
                      >
                        {preview === kind ? <Square size={12} /> : <Play size={12} />}
                        {preview === kind ? t('shop.stopAudio') : t('shop.listen')}
                      </button>
                    ) : undefined
                  }
                  action={
                    owned ? (
                      <button
                        className={selected && settings.ambientEnabled ? 'buy-btn worn' : 'buy-btn'}
                        onClick={() => useAmbientInGame(kind)}
                      >
                        {selected && settings.ambientEnabled ? t('shop.activeInGame') : t('shop.useInGame')}
                      </button>
                    ) : undefined
                  }
                />
              )
            })}
          </>
        )}

        {tab === 'chest' && (
          <>
            <div className="chest-card">
              <div className="chest-glow" aria-hidden />
              <div className="chest-box">🎁</div>
              <div className="chest-title">{t('shop.chestTitle')}</div>
              <p className="chest-desc">{t('shop.chestDesc')}</p>
              <div className="chest-prizes">
                <span>🪙 {t('shop.chestPrizeCoins')}</span>
                <span>⚡ {t('shop.chestPrizeBuffs')}</span>
                <span>✨ {t('shop.chestPrizeCosmetic')}</span>
              </div>
              <button
                className="btn chest-btn"
                disabled={wallet.coins < CHEST_PRICE}
                onClick={openOneChest}
              >
                <Coins size={16} /> {t('shop.chestOpen', { price: CHEST_PRICE })}
              </button>
              <div className="chest-count">{t('shop.chestOpened', { count: wallet.chestsOpened ?? 0 })}</div>
            </div>
            {wallet.coins < CHEST_PRICE && (
              <p className="shop-hint">{t('shop.chestNeed', { price: CHEST_PRICE })}</p>
            )}
          </>
        )}
      </div>

      {chestResult && (
        <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) setChestResult(null) }}>
          <div className="dialog chest-result" role="dialog" aria-modal="true">
            <div className="chest-result-box">🎁</div>
            <h2>{t('shop.chestResultTitle')}</h2>
            {chestResult.kind === 'coins' && (
              <div className="chest-result-item"><Coins size={22} /> {t('shop.chestGotCoins', { amount: chestResult.amount })}</div>
            )}
            {chestResult.kind === 'buff' && (
              <div className="chest-result-item"><Sparkles size={22} /> {t('shop.chestGotBuff', { name: t(`shop.items.${chestResult.id}.name`), count: chestResult.amount })}</div>
            )}
            {chestResult.kind === 'cosmetic' && (
              <div className="chest-result-item chest-epic"><Sparkles size={22} /> {t('shop.chestGotCosmetic', { name: t(`accessories.${chestResult.id}.name`) })}</div>
            )}
            <button className="btn" onClick={() => setChestResult(null)}>{t('shop.chestNice')}</button>
          </div>
        </div>
      )}
    </>
  )
}

function ShopRow({
  icon,
  cls,
  name,
  desc,
  price,
  owned,
  canBuy,
  onBuy,
  toggle,
  action,
}: {
  icon: React.ReactNode
  cls: string
  name: string
  desc: string
  price?: number
  owned: string
  canBuy?: boolean
  onBuy?: () => void
  toggle?: React.ReactNode
  /** Satın alma yerine gösterilecek eylem (ör. çevre sesi "Seç"). */
  action?: React.ReactNode
}) {
  return (
    <div className="card shop-row">
      <div className={`badge-ico ${cls}`} style={{ margin: 0 }}>
        {icon}
      </div>
      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <b style={{ color: 'var(--on-bg)', display: 'block' }}>
          {name} <span className="owned-pill">{owned}</span>
        </b>
        <span style={{ fontSize: 13 }}>{desc}</span>
        {toggle}
      </div>
      {action}
      {price !== undefined && (
        <button className="buy-btn" disabled={!canBuy} onClick={onBuy}>
          <Coins size={14} /> {price}
        </button>
      )}
    </div>
  )
}

function ToggleMini({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <button className="toggle-mini" onClick={onChange} aria-pressed={checked}>
      <span className={checked ? 'switch on sm' : 'switch sm'} />
      {label}
    </button>
  )
}
