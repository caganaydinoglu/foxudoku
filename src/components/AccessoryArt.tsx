// Tilki aksesuarlarının SVG katmanları (100x100 viewBox, FoxLogo ile aynı uzay).
//
// ÖNEMLİ: Buradaki çizimler FoxLogo'nun mevcut tilkisinin ÜZERİNE eklenir
// (aura hariç: o tilkinin ARKASINA çizilir); tilkinin kendi yolları hiç
// değiştirilmez. Koordinatlar tilkinin mevcut yüz hatlarına göre hizalanmıştır:
//   gözler ~ (37,54) ve (63,54) • burun (50,79) • alın çentiği (50,40)
//   kulak uçları ~ (16,30) ve (84,30)
//
// Not: <defs>/gradient id kullanılmaz — aynı bileşen sayfada birden çok kez
// çizildiğinde id çakışması olmaması için düz renk + opacity tercih edilir.
export function AccessoryArt({ id }: { id: string }) {
  switch (id) {
    // ── Haleler (tilkinin arkası) ──────────────────────────────────────────
    case 'auraStars':
      return (
        <g>
          <circle cx="50" cy="52" r="46" fill="#FFD54A" opacity="0.14" />
          <circle
            cx="50"
            cy="52"
            r="45"
            fill="none"
            stroke="#FFD54A"
            strokeWidth="1.4"
            opacity="0.75"
            strokeDasharray="2 6"
          />
          <Sparkle cx={14} cy={24} s={5} fill="#FFD54A" />
          <Sparkle cx={86} cy={32} s={4} fill="#FFE9A3" />
          <Sparkle cx={20} cy={82} s={4.5} fill="#FFE9A3" />
          <Sparkle cx={80} cy={78} s={5} fill="#FFD54A" />
          <Sparkle cx={50} cy={6} s={3.5} fill="#FFF3C4" />
        </g>
      )
    case 'auraBubbles':
      return (
        <g>
          <circle cx="50" cy="52" r="46" fill="#7FD1FF" opacity="0.12" />
          <circle
            cx="50"
            cy="52"
            r="45"
            fill="none"
            stroke="#7FD1FF"
            strokeWidth="1.2"
            opacity="0.6"
            strokeDasharray="5 7"
          />
          <circle cx="17" cy="30" r="5" fill="#BCE9FF" opacity="0.85" />
          <circle cx="84" cy="40" r="3.6" fill="#BCE9FF" opacity="0.8" />
          <circle cx="24" cy="80" r="4.2" fill="#BCE9FF" opacity="0.75" />
          <circle cx="77" cy="74" r="5.6" fill="#BCE9FF" opacity="0.7" />
          <circle cx="50" cy="5" r="3" fill="#DCEEFB" opacity="0.9" />
        </g>
      )
    case 'auraFlame':
      return (
        <g>
          <circle cx="50" cy="52" r="46" fill="#FF7A18" opacity="0.16" />
          <circle cx="50" cy="52" r="39" fill="#FF3D00" opacity="0.10" />
          <path
            d="M 50,4 C 58,16 66,20 63,31 C 61,38 55,40 55,47 C 55,52 60,54 60,58 C 60,64 54,66 50,66 C 46,66 40,64 40,58 C 40,54 45,52 45,47 C 45,40 39,38 37,31 C 34,20 42,16 50,4 Z"
            fill="#FF8A2B"
            opacity="0.75"
          />
          <path
            d="M 50,22 C 54,30 57,33 55,40 C 53,45 48,47 50,53 C 52,50 55,49 56,44 C 59,49 58,58 50,60 C 42,58 41,49 44,44 C 45,49 48,50 50,53 C 51,47 46,45 44,40 C 42,33 46,30 50,22 Z"
            fill="#FFD54A"
            opacity="0.9"
          />
          <path d="M 16,64 C 20,58 26,60 26,67 C 26,73 19,76 15,72 C 18,71 19,68 16,64 Z" fill="#FF8A2B" opacity="0.55" />
          <path d="M 84,66 C 80,60 74,62 74,69 C 74,75 81,78 85,74 C 82,73 81,70 84,66 Z" fill="#FF8A2B" opacity="0.55" />
        </g>
      )
    case 'auraLeaf':
      return (
        <g>
          <circle cx="50" cy="52" r="46" fill="#4CAF50" opacity="0.13" />
          <circle cx="50" cy="52" r="45" fill="none" stroke="#7ED957" strokeWidth="1.3" opacity="0.65" strokeDasharray="4 6" />
          <Leaf cx={18} cy={32} rotate={-35} />
          <Leaf cx={84} cy={36} rotate={35} />
          <Leaf cx={22} cy={78} rotate={30} />
          <Leaf cx={80} cy={74} rotate={-30} />
          <Leaf cx={50} cy={5} rotate={0} />
        </g>
      )

    // ── Şapkalar (kafanın üstü) ────────────────────────────────────────────
    case 'hatParty':
      return (
        <g>
          <path d="M 50,5 L 34,44 L 66,44 Z" fill="#8E44AD" />
          <path d="M 50,5 L 42,44 L 50,44 Z" fill="#A569D6" />
          <rect x="33" y="38" width="34" height="7" rx="3.5" fill="#F4C542" />
          <circle cx="50" cy="5" r="4.5" fill="#F4C542" />
        </g>
      )
    case 'hatCrown':
      return (
        <g>
          <path
            d="M 32,41 L 32,22 L 41,33 L 50,17 L 59,33 L 68,22 L 68,41 Z"
            fill="#F4C542"
            stroke="#D9A32B"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="50" cy="24" r="2.6" fill="#E74C3C" />
          <circle cx="37" cy="29" r="2" fill="#3498DB" />
          <circle cx="63" cy="29" r="2" fill="#3498DB" />
        </g>
      )
    case 'hatCap':
      return (
        <g>
          <path d="M 28,42 Q 29,19 50,19 Q 71,19 72,42 Z" fill="#2E7DD1" />
          <path d="M 50,19 Q 62,19 68,30 Q 56,26 50,26 Z" fill="#5AA0E8" opacity="0.8" />
          <path d="M 70,39 Q 86,37 90,44 Q 78,48 66,44 Z" fill="#1F5C9E" />
          <circle cx="50" cy="19" r="2.6" fill="#1F5C9E" />
        </g>
      )
    case 'hatBeanie':
      return (
        <g>
          <path d="M 27,40 Q 50,12 73,40 Z" fill="#4A90D9" />
          <path d="M 32,36 Q 50,18 68,36" fill="none" stroke="#7FB6EA" strokeWidth="2.2" opacity="0.7" />
          <path d="M 37,30 Q 50,17 63,30" fill="none" stroke="#7FB6EA" strokeWidth="2.2" opacity="0.55" />
          <rect x="24" y="37" width="52" height="9" rx="4.5" fill="#2F6FB0" />
          <circle cx="50" cy="11" r="5.2" fill="#EAF4FF" stroke="#2F6FB0" strokeWidth="1.4" />
        </g>
      )
    case 'hatWizard':
      return (
        <g>
          <ellipse cx="50" cy="43" rx="25" ry="5.5" fill="#3B2A6B" />
          <path d="M 50,2 L 51.5,10 L 66,42 L 34,42 L 48.5,10 Z" fill="#4B3A85" />
          <path d="M 50,2 L 48.5,10 L 34,42 L 42,42 Z" fill="#6A55B5" />
          <Sparkle cx={56} cy={28} s={3.2} fill="#F4C542" />
          <Sparkle cx={44} cy={34} s={2.4} fill="#F4C542" />
        </g>
      )

    // ── Gözlükler (gözlerin üstü) ──────────────────────────────────────────
    case 'glassesSun':
      return (
        <g>
          <path d="M 47,53 Q 50,50 53,53" fill="none" stroke="#141414" strokeWidth="2.5" />
          <rect x="27" y="47" width="20" height="14" rx="5" fill="#141414" />
          <rect x="53" y="47" width="20" height="14" rx="5" fill="#141414" />
          <path d="M 30,50.5 L 35,50.5" stroke="#FFFFFF" strokeWidth="1.6" opacity="0.5" strokeLinecap="round" />
          <path d="M 56,50.5 L 61,50.5" stroke="#FFFFFF" strokeWidth="1.6" opacity="0.5" strokeLinecap="round" />
        </g>
      )
    case 'glassesRound':
      return (
        <g fill="none" stroke="#3B2A1A" strokeWidth="2.4" strokeLinecap="round">
          <circle cx="37" cy="54" r="8.5" />
          <circle cx="63" cy="54" r="8.5" />
          <path d="M 45.5,54 L 54.5,54" />
          <path d="M 28.5,52 L 23,49" />
          <path d="M 71.5,52 L 77,49" />
        </g>
      )
    case 'glassesHeart':
      return (
        <g>
          <path
            d="M 37,60 C 29,53 28,46.5 32.5,44.8 C 35.5,43.7 37,46.2 37,46.2 C 37,46.2 38.5,43.7 41.5,44.8 C 46,46.5 45,53 37,60 Z"
            fill="#FF5C8A"
            stroke="#D93F6C"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M 63,60 C 55,53 54,46.5 58.5,44.8 C 61.5,43.7 63,46.2 63,46.2 C 63,46.2 64.5,43.7 67.5,44.8 C 72,46.5 71,53 63,60 Z"
            fill="#FF5C8A"
            stroke="#D93F6C"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M 43.5,49 Q 50,45.5 56.5,49" fill="none" stroke="#D93F6C" strokeWidth="2" strokeLinecap="round" />
          <path d="M 47,48 L 45.5,48" stroke="#FFFFFF" strokeWidth="1.8" opacity="0.8" strokeLinecap="round" />
        </g>
      )
    case 'glassesMonocle':
      return (
        <g>
          <circle cx="63" cy="54" r="9.5" fill="#FFFFFF" fillOpacity="0.18" stroke="#C9A227" strokeWidth="2.2" />
          <path d="M 72,58 Q 80,64 82,74" fill="none" stroke="#C9A227" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M 47,52 Q 52,50 55,52" fill="none" stroke="#C9A227" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="82" cy="75" r="2" fill="#C9A227" />
        </g>
      )

    // ── Atkılar (boyun / çene altı) ────────────────────────────────────────
    case 'scarfRed':
      return (
        <g>
          <path d="M 31,90 L 22,100 L 37,98 Z" fill="#C0392B" />
          <path d="M 39,82 L 61,82 L 73,94 Q 50,99.5 27,94 Z" fill="#E74C3C" />
          <path d="M 39,82 L 61,82 L 64.5,88 Q 50,91.5 35.5,88 Z" fill="#C0392B" />
        </g>
      )
    case 'scarfTeal':
      return (
        <g>
          <path d="M 31,90 L 22,100 L 37,98 Z" fill="#12866E" />
          <path d="M 39,82 L 61,82 L 73,94 Q 50,99.5 27,94 Z" fill="#1ABC9C" />
          <path d="M 39,82 L 61,82 L 64.5,88 Q 50,91.5 35.5,88 Z" fill="#12866E" />
        </g>
      )
    case 'scarfStriped':
      return (
        <g>
          <path d="M 31,90 L 22,100 L 37,98 Z" fill="#2E86DE" />
          <path d="M 39,82 L 61,82 L 73,94 Q 50,99.5 27,94 Z" fill="#F4D03F" />
          <path d="M 39,82 L 61,82 L 64.5,88 Q 50,91.5 35.5,88 Z" fill="#2E86DE" />
          <path d="M 34,90 L 66,90" stroke="#E74C3C" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M 29.5,95 L 70.5,95" stroke="#E74C3C" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M 25,97 L 29,93" stroke="#FFFFFF" strokeWidth="1.6" />
        </g>
      )
    case 'scarfGold':
      return (
        <g>
          <path d="M 31,90 L 22,100 L 37,98 Z" fill="#C9A227" />
          <path d="M 39,82 L 61,82 L 73,94 Q 50,99.5 27,94 Z" fill="#F4C542" />
          <path d="M 39,82 L 61,82 L 64.5,88 Q 50,91.5 35.5,88 Z" fill="#D9A32B" />
          <path d="M 36,86 Q 50,90 64,86" fill="none" stroke="#FFF3C4" strokeWidth="1.4" opacity="0.8" />
        </g>
      )

    // ── Efsane Sandığı kozmetikleri (mağazada satılmaz) ───────────────────
    case 'hatStar':
      return (
        <g>
          <path d="M 38,42 Q 42,26 50,18 Q 58,26 62,42 Z" fill="#3B2F6B" opacity="0" />
          <Sparkle cx={50} cy={16} s={9} fill="#FFE066" />
          <Sparkle cx={36} cy={26} s={5} fill="#FFE9A3" />
          <Sparkle cx={64} cy={26} s={5} fill="#FFE9A3" />
          <circle cx="50" cy="16" r="2.4" fill="#FFF6CC" />
        </g>
      )
    case 'hatGoldenFox':
      return (
        <g>
          <path d="M 34,40 L 30,20 L 42,32 L 50,14 L 58,32 L 70,20 L 66,40 Z" fill="#FFD54A" stroke="#D9A32B" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M 36,37 L 34,25 L 43,33 Z" fill="#FFF1B8" opacity="0.9" />
          <path d="M 64,37 L 66,25 L 57,33 Z" fill="#FFF1B8" opacity="0.9" />
          <circle cx="50" cy="24" r="3" fill="#FF8C00" stroke="#FFF1B8" strokeWidth="1" />
          <path d="M 33,40 Q 50,47 67,40 L 66,45 Q 50,52 34,45 Z" fill="#F4C542" stroke="#D9A32B" strokeWidth="1.2" />
        </g>
      )
    case 'auraStardust':
      return (
        <g>
          <circle cx="50" cy="52" r="46" fill="#C9B8FF" opacity="0.14" />
          <circle cx="50" cy="52" r="45" fill="none" stroke="#C9B8FF" strokeWidth="1.2" opacity="0.6" strokeDasharray="1 5" />
          <Sparkle cx={12} cy={28} s={4.5} fill="#E6DCFF" />
          <Sparkle cx={88} cy={22} s={3.6} fill="#FFFFFF" />
          <Sparkle cx={18} cy={78} s={3.2} fill="#FFFFFF" />
          <Sparkle cx={82} cy={80} s={4.2} fill="#E6DCFF" />
          <Sparkle cx={50} cy={4} s={4} fill="#FFFFFF" />
          <circle cx="30" cy="18" r="1.6" fill="#FFFFFF" opacity="0.9" />
          <circle cx="70" cy="12" r="1.4" fill="#FFFFFF" opacity="0.85" />
        </g>
      )
    case 'auraGalaxy':
      return (
        <g>
          <circle cx="50" cy="52" r="46" fill="#5B3FD1" opacity="0.18" />
          <circle cx="50" cy="52" r="36" fill="#2A1B6B" opacity="0.22" />
          <circle cx="50" cy="52" r="45" fill="none" stroke="#9C86FF" strokeWidth="1.4" opacity="0.65" />
          <Sparkle cx={16} cy={30} s={4} fill="#FFE066" />
          <Sparkle cx={84} cy={34} s={3.2} fill="#FFFFFF" />
          <Sparkle cx={22} cy={76} s={3.6} fill="#9C86FF" />
          <Sparkle cx={78} cy={74} s={4.4} fill="#FFE066" />
          <Sparkle cx={50} cy={5} s={3} fill="#FFFFFF" />
          <circle cx="38" cy="14" r="1.8" fill="#FFFFFF" />
          <circle cx="66" cy="86" r="1.6" fill="#FFFFFF" />
        </g>
      )
    case 'auraGolden':
      return (
        <g>
          <circle cx="50" cy="52" r="47" fill="#FFC83D" opacity="0.2" />
          <circle cx="50" cy="52" r="46" fill="none" stroke="#FFD54A" strokeWidth="2.2" opacity="0.9" />
          <circle cx="50" cy="52" r="40" fill="none" stroke="#FFF1B8" strokeWidth="1" opacity="0.7" />
          <Sparkle cx={14} cy={26} s={5} fill="#FFF1B8" />
          <Sparkle cx={86} cy={28} s={4.4} fill="#FFE066" />
          <Sparkle cx={20} cy={80} s={4} fill="#FFE066" />
          <Sparkle cx={80} cy={78} s={5} fill="#FFF1B8" />
          <Sparkle cx={50} cy={4} s={4} fill="#FFFFFF" />
        </g>
      )

    // ── Öğretmen kıyafetleri (yalnızca eğitmen derslerinde kullanılır;
    //    mağaza kataloğunda YOK, satın alınamaz) ────────────────────────────
    case 'hatMortarboard':
      return (
        <g>
          {/* Kep: eğik kare tabla + püskül */}
          <path d="M 50,10 L 84,26 L 50,42 L 16,26 Z" fill="#2B2F3A" />
          <path d="M 50,10 L 84,26 L 50,42 Z" fill="#3A4050" />
          <path d="M 32,33 L 32,41 Q 50,49 68,41 L 68,33 L 50,42 Z" fill="#22262F" />
          <path d="M 78,30 L 78,46" stroke="#F4C542" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="78" cy="48" r="2.4" fill="#F4C542" />
          <path d="M 50,10 L 84,26" stroke="#4A5163" strokeWidth="1" />
        </g>
      )
    case 'scarfBowtie':
      return (
        <g>
          {/* Papyon: boyun bölgesinde */}
          <path d="M 47,86 L 33,79 L 33,93 Z" fill="#C0392B" />
          <path d="M 53,86 L 67,79 L 67,93 Z" fill="#C0392B" />
          <path d="M 47,86 L 34,80 L 34,86 Z" fill="#A5281B" />
          <path d="M 53,86 L 66,80 L 66,86 Z" fill="#A5281B" />
          <rect x="46" y="82.5" width="8" height="7" rx="2.4" fill="#E74C3C" />
        </g>
      )

    // ── Küpeler (kulak uçları) ─────────────────────────────────────────────
    case 'earringHoop':
      return (
        <g stroke="#F4C542" strokeWidth="2.4" fill="none">
          <circle cx="20" cy="52" r="5.4" />
          <circle cx="80" cy="52" r="5.4" />
          <circle cx="20" cy="45" r="1.6" fill="#F4C542" stroke="none" />
          <circle cx="80" cy="45" r="1.6" fill="#F4C542" stroke="none" />
        </g>
      )
    case 'earringStar':
      return (
        <g>
          <Sparkle cx={20} cy={51} s={5} fill="#F4C542" />
          <Sparkle cx={80} cy={51} s={5} fill="#F4C542" />
          <circle cx="20" cy="44.5" r="1.4" fill="#FFF3C4" />
          <circle cx="80" cy="44.5" r="1.4" fill="#FFF3C4" />
        </g>
      )
    case 'earringDiamond':
      return (
        <g>
          <path d="M 20,45 L 24,50 L 20,57 L 16,50 Z" fill="#9BE7FF" stroke="#4FB3D9" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M 80,45 L 84,50 L 80,57 L 76,50 Z" fill="#9BE7FF" stroke="#4FB3D9" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M 18,48 L 22,48" stroke="#FFFFFF" strokeWidth="1" opacity="0.8" />
          <path d="M 78,48 L 82,48" stroke="#FFFFFF" strokeWidth="1" opacity="0.8" />
        </g>
      )

    default:
      return null
  }
}

/** Dört köşeli ışıltı (yıldız) — dekoratif tekrar için küçük yardımcı. */
function Sparkle({ cx, cy, s, fill }: { cx: number; cy: number; s: number; fill: string }) {
  const k = s * 0.3
  return (
    <path
      d={`M ${cx},${cy - s} L ${cx + k},${cy - k} L ${cx + s},${cy} L ${cx + k},${cy + k} L ${cx},${cy + s} L ${cx - k},${cy + k} L ${cx - s},${cy} L ${cx - k},${cy - k} Z`}
      fill={fill}
    />
  )
}

/** Yaprak — aura için. */
function Leaf({ cx, cy, rotate }: { cx: number; cy: number; rotate: number }) {
  return (
    <ellipse
      cx={cx}
      cy={cy}
      rx="3.4"
      ry="6.2"
      fill="#7ED957"
      opacity="0.85"
      transform={`rotate(${rotate} ${cx} ${cy})`}
    />
  )
}
