import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, BookOpen, CloudLightning, CloudRain, Coffee, Coins, Eye, Flame, Gift, Lightbulb, Palette, Shield, Snowflake, Trees, Waves, Zap } from 'lucide-react'
import {
  FREEHINT_PRICE,
  FREEZE_PRICE,
  GOLD_PRICE,
  HINT_PRICE,
  MAX_BUFFS,
  MAX_FREEZES,
  MULT_PRICE,
  OPENER_PRICE,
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
import { ACCESSORY_SLOTS, accessoriesBySlot, type Accessory } from '../domain/accessories'
import { FoxLogo } from '../components/FoxLogo'

type Nav = 'game' | 'streak' | 'stats' | 'settings' | 'badges' | 'shop'

export function ShopScreen({ wallet, onWallet, onNav }: { wallet: Wallet; onWallet: (w: Wallet) => void; onNav: (n: Nav) => void }) {
  const [msg, setMsg] = useState<string | null>(null)
  const { t } = useTranslation()

  // Stok üst sınırda mı? (satın alma sessizce yutulduğunda doğru mesajı seçmek için)
  const isMaxed = (item: ShopItem): boolean => {
    if (item === 'freeze') return wallet.freezes >= MAX_FREEZES
    if (item === 'shield') return wallet.shields >= MAX_BUFFS
    if (item === 'hint') return wallet.hints >= MAX_BUFFS
    if (item === 'mult') return wallet.mults >= MAX_BUFFS
    if (item === 'freehint') return wallet.freeHints >= MAX_BUFFS
    if (item === 'opener') return wallet.openers >= MAX_BUFFS
    if (item === 'gold') return wallet.goldUnlocked
    if (item === 'rose') return wallet.roseUnlocked
    return false
  }

  const buy = (item: ShopItem, name: string) => {
    const after = buyItem(item)
    onWallet(after)
    // Tek güvenilir işaret: para gerçekten düştü mü? (kalıcı kilitler ve sesler dahil)
    if (after.coins < wallet.coins) setMsg(t('shop.bought', { name }))
    else if (isMaxed(item)) setMsg(t('shop.maxed'))
    else setMsg(t('shop.insufficient'))
  }

  const chooseAmbient = (kind: AmbientKind) => {
    onWallet(selectAmbient(kind))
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
    const key = { shield: wallet.useShieldNext, hint: wallet.useHintNext, mult: wallet.useMultNext, freehint: wallet.useFreeHintNext, opener: wallet.useOpenerNext }[kind]
    onWallet(setNextUse(kind, !key))
  }

  const buyAcc = (acc: Accessory) => {
    const wasOwned = ownsAccessory(wallet, acc.id)
    const after = buyAccessory(acc.id)
    onWallet(after)
    setMsg(!wasOwned && ownsAccessory(after, acc.id) ? t('shop.bought', { name: t(`accessories.${acc.id}.name`) }) : t('shop.insufficient'))
  }

  const wearAcc = (acc: Accessory) => {
    const worn = wallet.equipped[acc.slot] === acc.id
    onWallet(setEquipped(acc.slot, worn ? null : acc.id))
  }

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
        <div className="card" style={{ textAlign: 'left' }}>
          {t('shop.intro1Prefix')}{t('shop.intro1Suffix')}
          {t('shop.intro2')}
          {msg && <div className="sync-msg">{msg}</div>}
        </div>

        {/* Tilki giydirme — tilkinin kendi çizimi değişmez, üstüne katman eklenir */}
        <div className="center" style={{ marginTop: 8 }}>
          <h3>{t('shop.accessoryTitle')}</h3>
        </div>
        <div className="card" style={{ textAlign: 'center' }}>
          <div className="accessory-stage">
            <FoxLogo size={132} equipped={wallet.equipped} />
          </div>
          <div style={{ fontSize: 13, color: 'var(--on-surface-variant)' }}>{t('shop.accessorySub')}</div>
        </div>

        {ACCESSORY_SLOTS.map((slot) => (
          <div key={slot}>
            <div className="slot-head">{t(`shop.slot.${slot}`)}</div>
            {accessoriesBySlot(slot).map((acc) => {
              const owned = ownsAccessory(wallet, acc.id)
              const worn = wallet.equipped[acc.slot] === acc.id
              return (
                <div className="card shop-row accessory-row" key={acc.id}>
                  <div className="accessory-thumb">
                    <FoxLogo size={40} equipped={{ [acc.slot]: acc.id }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                    <b style={{ color: 'var(--on-bg)', display: 'block' }}>
                      {t(`accessories.${acc.id}.name`)}
                      {(!owned || worn) && (
                        <span className="owned-pill">{worn ? t('shop.equippedTag') : t('shop.locked')}</span>
                      )}
                    </b>
                    <span style={{ fontSize: 13 }}>{t(`accessories.${acc.id}.desc`)}</span>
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
          </div>
        ))}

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
              action={
                owned ? (
                  <button
                    className={selected ? 'buy-btn worn' : 'buy-btn'}
                    disabled={selected}
                    onClick={() => chooseAmbient(kind)}
                  >
                    {selected ? t('shop.selected') : t('shop.select')}
                  </button>
                ) : undefined
              }
            />
          )
        })}
      </div>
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
