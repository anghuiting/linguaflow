import { Component, useEffect, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createBackStack } from './lib/back'

// 外观见 docs/mockups/2026-12-02-nav-icons.html。按下去一律只变淡（active:opacity-60），不出现灰色方块
export const glass = 'rounded-card border border-glass-edge bg-glass shadow-glass backdrop-blur-md'
export const btnPrimary = 'rounded-2xl bg-blk px-5 py-3 font-semibold text-on-blk active:opacity-60 disabled:opacity-40'
export const btnGhost = 'rounded-2xl border border-glass-edge bg-glass px-5 py-3 font-semibold text-ink active:opacity-60 disabled:opacity-40'
export const chip = (on: boolean) =>
  `shrink-0 rounded-full px-4 py-1.5 text-sm active:opacity-60 ${on ? 'bg-blk text-on-blk' : 'border border-glass-edge bg-glass text-muted'}`
// 输入框字号至少 16px，否则 iPhone 会自动放大页面
export const field = 'w-full rounded-2xl border border-glass-edge bg-glass px-4 py-3 text-base outline-none placeholder:text-muted focus:border-lav'
export const pageTitle = 'text-2xl font-semibold tracking-tight'
// 英文输入框：不要自动大写、自动改字、拼字检查（会把要查的字改掉）
export const englishInput = { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } as const

// 按 Esc 关面板；打中文时用 Esc 取消候选字不算
export const closesOnKey = (e: { key: string; isComposing: boolean; keyCode: number }) => e.key === 'Escape' && !e.isComposing && e.keyCode !== 229
// 按 Enter 送出；打中文时按 Enter 确认候选字不算（Safari 那次 isComposing 是 false，keyCode 是 229）
export const submitsOnEnter = (e: { key: string; nativeEvent: { isComposing: boolean }; keyCode: number }) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229

// 手机返回键：打开面板、进入别的页时加一层浏览器历史，按返回关掉最上面那层（见 lib/back）
const backStack = createBackStack({
  get state() {
    return history.state
  },
  pushState: (s, u) => history.pushState(s, u),
  replaceState: (s, u) => history.replaceState(s, u),
  go: (n) => history.go(n),
})
if (typeof window !== 'undefined') {
  history.scrollRestoration = 'manual'
  backStack.start()
  addEventListener('popstate', () => backStack.pop())
}
// onBack 里的画面更新马上做完（面板马上卸载并 release），返回堆栈才知道它关了没有
export const pushBack = (onBack: () => void) => backStack.push(() => flushSync(onBack))

// 打开时（active）加一层，按返回调用 onBack；用别的方法关掉时拿掉那层
let overlays = 0
export function useBack(onBack: () => void, active = true) {
  const latest = useRef(onBack)
  useEffect(() => {
    latest.current = onBack
  })
  useEffect(() => {
    if (!active) return
    overlays++
    const release = pushBack(() => latest.current())
    return () => {
      overlays--
      release()
    }
  }, [active])
}

// 按 Esc = 按返回：只关最上面那层
if (typeof window !== 'undefined')
  addEventListener('keydown', (e) => {
    if (closesOnKey(e) && overlays > 0) history.back()
  })

// 从底部弹出的面板（电脑上居中）
export function Sheet({ title, onClose, children }: { title?: string; onClose: () => void; children: ReactNode }) {
  useBack(onClose)
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-scrim sm:items-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xl overflow-hidden rounded-t-[28px] bg-paper pt-3 pb-3 sm:rounded-[28px]">
        <div className="mr-1.5 max-h-[calc(85dvh-1.5rem)] overflow-y-auto pt-2 pr-3.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pl-5">
          {title && <h2 className="mb-4 text-xl font-semibold">{title}</h2>}
          {children}
        </div>
      </div>
    </div>
  )
}

// 没有内容时：图标 + 英文标题 + 中文说明，可以有一个按钮
export function EmptyState({ icon, title, hint, action }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className={glass + ' flex flex-col items-center px-6 py-10 text-center'}>
      {icon && <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-lav-soft text-lav-deep">{icon}</div>}
      <p className="text-lg font-semibold">{title}</p>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Loading() {
  return (
    <div className="flex justify-center py-16" role="status" aria-label="Loading">
      <div className="size-7 animate-spin rounded-full border-[3px] border-lav-soft border-t-lav-deep" />
    </div>
  )
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className={glass + ' px-6 py-8 text-center'}>
      <p className="font-semibold">出了点问题</p>
      <p className="mt-1 text-sm text-muted">{message}</p>
      {retry && (
        <button className={btnGhost + ' mt-4'} onClick={retry}>
          Try again
        </button>
      )}
    </div>
  )
}

// 页面出错时不白屏：显示一句话和重新载入按钮（资料都在 Firestore 里，重新载入不会丢）
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="px-4 pt-24">
        <ErrorState message="已经记下的内容不会丢" retry={() => location.reload()} />
      </div>
    )
  }
}
