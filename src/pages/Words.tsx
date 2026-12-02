import { useState, type ReactNode } from 'react'
import { IconBack, IconPlus, IconRead, IconSearch, IconWords } from '../icons'
import { bookBudget, deckFresh, toIntroduce } from '../lib/queue'
import { startOfDay } from '../lib/srs'
import { dashboard } from '../lib/vocab'
import { useSettings } from '../store/settings'
import { useKnown, useVocab } from '../store/vocab'
import type { BookId } from '../types'
import { glass, Loading, useBack } from '../ui'
import Books from './Books'
import Capture from './Capture'
import Library from './Library'
import Review from './Review'
import Triage from './Triage'

type View = { v: 'home' } | { v: 'review' } | { v: 'books' } | { v: 'triage'; book: BookId } | { v: 'library' } | { v: 'capture' }

// Words 页里面的小页（复习、词书、过筛、单词库、随手记）：按返回回到上一层
export default function Words({ start = 'home' }: { start?: 'home' | 'review' }) {
  const [view, setView] = useState<View>({ v: start })
  const back = () => setView(view.v === 'triage' ? { v: 'books' } : { v: 'home' })
  useBack(back, view.v !== 'home')
  const go = (v: View) => {
    setView(v)
    scrollTo(0, 0)
  }

  if (view.v === 'review') return <Review onExit={back} onBooks={() => go({ v: 'books' })} />
  if (view.v === 'books') return <Sub title="Books" onBack={back}><Books onTriage={(book) => go({ v: 'triage', book })} /></Sub>
  if (view.v === 'triage') return <Sub title="Sort out" onBack={back}><Triage book={view.book} onDone={back} /></Sub>
  if (view.v === 'library') return <Sub title="Library" onBack={back}><Library /></Sub>
  if (view.v === 'capture') return <Sub title="Capture" onBack={back}><Capture /></Sub>
  return <WordsHome go={go} />
}

function Sub({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <button onClick={onBack} aria-label="Back" className="flex size-9 items-center justify-center rounded-xl border border-glass-edge bg-glass active:opacity-60">
          <IconBack className="size-5" />
        </button>
        <p className="text-lg font-semibold">{title}</p>
      </div>
      {children}
    </div>
  )
}

function WordsHome({ go }: { go: (v: View) => void }) {
  const vocab = useVocab()
  const known = useKnown()
  const settings = useSettings()
  if (!vocab || !known) return <Loading />
  const now = Date.now()
  const d = dashboard(vocab, known, now)
  const budget = bookBudget(settings.newPerDay, vocab, startOfDay(now))
  const stats: [string, number][] = [
    ['Total', d.total],
    ['Due', d.due],
    ['Learning', d.learning],
    ['Mastered', d.mastered],
    ['Known', d.known],
  ]
  const tiles: { v: View; label: string; hint: string; icon: ReactNode }[] = [
    { v: { v: 'books' }, label: 'Books', hint: '词书、过筛', icon: <IconRead className="size-5" /> },
    { v: { v: 'library' }, label: 'Library', hint: '全部的词', icon: <IconSearch className="size-5" /> },
    { v: { v: 'capture' }, label: 'Capture', hint: '随手记', icon: <IconPlus className="size-5" /> },
  ]
  return (
    <div className="space-y-4">
      <div className={glass + ' grid grid-cols-5 px-2 py-4 text-center'}>
        {stats.map(([k, n]) => (
          <div key={k}>
            <p className="text-xl font-semibold tabular-nums">{n}</p>
            <p className="text-[11px] text-muted">{k}</p>
          </div>
        ))}
      </div>

      <button onClick={() => go({ v: 'review' })} className="flex w-full items-center gap-3 rounded-card bg-blk px-5 py-4 text-left text-on-blk shadow-float active:opacity-60">
        <span className="flex size-10 items-center justify-center rounded-xl bg-on-blk text-blk">
          <IconWords className="size-5" />
        </span>
        <span className="flex-1">
          <span className="block text-lg font-semibold">Review</span>
          <span className="block text-sm text-on-blk/70">
            {d.due} 个到期 · {deckFresh(vocab, budget).length + (settings.books.length ? toIntroduce(budget, vocab) : 0)} 个新词
          </span>
        </span>
      </button>

      <div className="grid grid-cols-3 gap-3">
        {tiles.map((t) => (
          <button key={t.label} onClick={() => go(t.v)} className={glass + ' flex flex-col items-start gap-2 p-4 text-left active:opacity-60'}>
            <span className="flex size-9 items-center justify-center rounded-xl bg-lav-soft text-lav-deep">{t.icon}</span>
            <span>
              <span className="block font-semibold">{t.label}</span>
              <span className="block text-xs text-muted">{t.hint}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
