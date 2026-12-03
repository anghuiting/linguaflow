import { onAuthStateChanged, type User } from 'firebase/auth'
import { useEffect, useState, type ReactNode } from 'react'
import { auth } from './firebase'
import { authChanged } from './store/core'
import { useSettings } from './store/settings'
import { Logo, NAV_ICONS } from './icons'
import Home from './pages/Home'
import Login from './pages/Login'
import Me from './pages/Me'
import Read from './pages/Read'
import Speak from './pages/Speak'
import Watch, { type WatchOpen } from './pages/Watch'
import Words from './pages/Words'
import { WordSheetHost } from './pages/WordSheet'
import type { NavPage, Page } from './types'
import { ErrorBoundary, pageTitle, useBack } from './ui'

const NAV: { id: NavPage; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'watch', label: 'Watch' },
  { id: 'read', label: 'Read' },
  { id: 'speak', label: 'Speak' },
  { id: 'words', label: 'Words' },
]
// 称呼：邮箱 @ 前面那段，第一个字母大写（Me 里可以改，见 Task 14）
const nameOf = (email: string) => {
  const n = email.split('@')[0].split(/[._-]/)[0]
  return n ? n[0].toUpperCase() + n.slice(1) : 'there'
}
const TITLES: Record<Page, string> = { home: 'Home', watch: 'Watch', read: 'Read', speak: 'Speak', words: 'Words', me: 'Me' }

export default function App() {
  // undefined：还不知道有没有登入（不先闪一下登入画面）
  const [user, setUser] = useState<User | null | undefined>(undefined)
  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        authChanged(!!u)
        setUser(u)
      }),
    [],
  )
  if (user === undefined) return null
  if (!user) return <Login />
  return <Shell email={user.email ?? ''} />
}

function Shell({ email }: { email: string }) {
  const [page, setPage] = useState<Page>('home')
  const settings = useSettings()
  const name = settings.name ?? nameOf(email)
  // 从 Home 点 Review：进 Words 直接打开复习
  const [wordsStart, setWordsStart] = useState<'home' | 'review'>('home')
  // 从 Home 点「今天比较容易的一篇」：进 Read 直接打开那篇
  const [readOpen, setReadOpen] = useState<string | undefined>()
  // 从 Home 点「继续看」：进 Watch 直接打开那一支
  const [watchOpen, setWatchOpen] = useState<WatchOpen | undefined>()
  // 从 Home 点 Speak：进 Speak 直接打开下一关
  const [speakOpen, setSpeakOpen] = useState<string | undefined>()
  // 不在 Home 时按手机返回键回 Home
  useBack(() => setPage('home'), page !== 'home')
  const go = (p: Page) => {
    setWordsStart('home')
    setReadOpen(undefined)
    setWatchOpen(undefined)
    setSpeakOpen(undefined)
    setPage(p)
    scrollTo(0, 0)
  }

  const body: Record<Page, ReactNode> = {
    home: (
      <Home
        name={name}
        onReview={() => {
          go('words')
          setWordsStart('review')
        }}
        onWatch={(open) => {
          go('watch')
          setWatchOpen(open)
        }}
        onRead={(id) => {
          go('read')
          setReadOpen(id)
        }}
        onSpeak={(id) => {
          go('speak')
          setSpeakOpen(id)
        }}
      />
    ),
    watch: <Watch open={watchOpen} />,
    read: <Read open={readOpen} />,
    speak: <Speak open={speakOpen} />,
    words: <Words start={wordsStart} />,
    me: <Me email={email} defaultName={nameOf(email)} />,
  }

  return (
    <div className="md:flex">
      {/* 电脑：左边一列图标 */}
      <nav className="sticky top-0 hidden h-dvh w-20 shrink-0 flex-col items-center gap-3 py-6 md:flex" aria-label="Main">
        <Logo size={40} />
        <div className="mt-6 flex flex-col gap-2">
          {NAV.map((n) => (
            <NavButton key={n.id} id={n.id} label={n.label} on={page === n.id} go={go} />
          ))}
        </div>
      </nav>

      <main className="mx-auto w-full max-w-2xl px-4 pt-[calc(env(safe-area-inset-top)+20px)] pb-[calc(env(safe-area-inset-bottom)+100px)] md:pb-10">
        <header className="mb-5 flex items-center gap-2">
          {page === 'home' ? <Logo /> : <h1 className={pageTitle}>{TITLES[page]}</h1>}
          <div className="flex-1" />
          <button
            onClick={() => go('me')}
            aria-label="Me"
            className="flex size-9 items-center justify-center rounded-xl border border-glass-edge bg-glass text-sm font-semibold text-lav-deep uppercase active:opacity-60"
          >
            {name.slice(0, 1) || '·'}
          </button>
        </header>
        <ErrorBoundary key={page}>{body[page]}</ErrorBoundary>
      </main>

      <WordSheetHost />

      {/* 手机：底部浮起来的白色圆角栏，只有图标 */}
      <nav
        className="fixed inset-x-3.5 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-20 flex h-[58px] items-center justify-around rounded-[22px] bg-glass shadow-float backdrop-blur-md md:hidden"
        aria-label="Main"
      >
        {NAV.map((n) => (
          <NavButton key={n.id} id={n.id} label={n.label} on={page === n.id} go={go} />
        ))}
      </nav>
    </div>
  )
}

function NavButton({ id, label, on, go }: { id: NavPage; label: string; on: boolean; go: (p: Page) => void }) {
  const Icon = NAV_ICONS[id]
  return (
    <button
      onClick={() => go(id)}
      aria-label={label}
      aria-current={on ? 'page' : undefined}
      className={`flex size-[42px] items-center justify-center rounded-[15px] active:opacity-60 ${on ? 'bg-blk text-on-blk' : 'text-muted'}`}
    >
      <Icon className="size-[22px]" />
    </button>
  )
}
