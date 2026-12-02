import type { NavPage } from './types'

// 图标照 docs/mockups/2026-12-02-nav-icons.html 的 A：圆润线条、2px、圆头圆角、不加底色。颜色跟着文字（currentColor）
type P = { className?: string }
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function Svg({ className = 'size-6', children }: P & { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {children}
    </svg>
  )
}

export const IconHome = (p: P) => (
  <Svg {...p}>
    <path {...line} d="M4.2 10.3 10.9 4.9a1.8 1.8 0 0 1 2.2 0l6.7 5.4c.4.3.7.8.7 1.4v7.1a2.2 2.2 0 0 1-2.2 2.2h-3.1v-4.6a1.4 1.4 0 0 0-1.4-1.4h-3.6a1.4 1.4 0 0 0-1.4 1.4V21H5.7a2.2 2.2 0 0 1-2.2-2.2v-7.1c0-.6.3-1.1.7-1.4z" />
  </Svg>
)
export const IconWatch = (p: P) => (
  <Svg {...p}>
    <rect {...line} x="2.8" y="4.8" width="18.4" height="14.4" rx="4.6" />
    <path fill="currentColor" d="M10.4 9.6v4.8c0 .5.5.8.9.5l3.7-2.4a.6.6 0 0 0 0-1l-3.7-2.4c-.4-.3-.9 0-.9.5z" />
  </Svg>
)
export const IconRead = (p: P) => (
  <Svg {...p}>
    <path {...line} d="M12 7c-1.6-1.3-3.7-1.8-7-1.6-.8 0-1.4.7-1.4 1.5v10c0 .8.7 1.5 1.5 1.4 3-.1 5 .4 6.9 1.9 1.9-1.5 3.9-2 6.9-1.9.8.1 1.5-.6 1.5-1.4v-10c0-.8-.6-1.5-1.4-1.5-3.3-.2-5.4.3-7 1.6zM12 7v12.2" />
  </Svg>
)
export const IconSpeak = (p: P) => (
  <Svg {...p}>
    <rect {...line} x="8.4" y="2.8" width="7.2" height="11.4" rx="3.6" />
    <path {...line} d="M5.4 11.2a6.6 6.6 0 0 0 13.2 0M12 17.8v3" />
  </Svg>
)
export const IconWords = (p: P) => (
  <Svg {...p}>
    <rect {...line} x="3.4" y="7.6" width="13" height="13" rx="3.4" />
    <path {...line} d="M7.6 4.2h8.8a4 4 0 0 1 4 4V17" />
  </Svg>
)
export const IconSearch = (p: P) => (
  <Svg {...p}>
    <circle {...line} cx="11" cy="11" r="6.5" />
    <path {...line} d="m20 20-4.2-4.2" />
  </Svg>
)
export const IconCheck = (p: P) => (
  <Svg {...p}>
    <path {...line} strokeWidth={2.4} d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
)
export const IconSpeaker = (p: P) => (
  <Svg {...p}>
    <path {...line} d="M11 5.5 6.5 9H4a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h2.5l4.5 3.5z" />
    <path {...line} d="M15.5 9a4.2 4.2 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
  </Svg>
)
export const IconBack = (p: P) => (
  <Svg {...p}>
    <path {...line} d="m15 18-6-6 6-6" />
  </Svg>
)
export const IconPlus = (p: P) => (
  <Svg {...p}>
    <path {...line} d="M12 5v14M5 12h14" />
  </Svg>
)
export const IconFlame = (p: P) => (
  <Svg {...p}>
    <path fill="currentColor" d="M12 2c1 3.5 5 6 5 11a5 5 0 0 1-10 0c0-2.2 1.2-3.8 2.4-4.8.1 1.8.9 3 2.1 3.3C11 8.5 10.6 5.4 12 2z" />
  </Svg>
)

export const NAV_ICONS: Record<NavPage, (p: P) => React.ReactNode> = { home: IconHome, watch: IconWatch, read: IconRead, speak: IconSpeak, words: IconWords }

// Logo：她选的 C，紫到粉渐变的圆角方块 + 白色圆滑波浪
export function Logo({ size = 36 }: { size?: number }) {
  return (
    <span className="inline-flex items-center justify-center rounded-[12px] bg-linear-140 from-lav to-pink text-on-blk shadow-glass" style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" style={{ width: size * 0.62, height: size * 0.62 }} aria-hidden="true">
        <path d="M3.5 12.5c1.4-3.4 3.4-3.4 4.8 0s3.4 3.4 4.8 0 3.4-3.4 4.8 0" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    </span>
  )
}
