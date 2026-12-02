import { useEffect, useState } from 'react'
import { BOOK_NAMES, loadBook, type Book } from '../lib/books'
import { bookProgress } from '../lib/library'
import { saveSettings, useSettings, useSettingsReady } from '../store/settings'
import { useKnown, useVocab } from '../store/vocab'
import type { BookId } from '../types'
import { btnGhost, chip, ErrorState, glass, Loading } from '../ui'

const ORDER: BookId[] = ['expressions', 'ielts', 'toefl']
const HINTS: Record<BookId, string> = {
  expressions: '美国人日常口语：习语、俚语、口头禅',
  ielts: '雅思词汇（已拿掉中考基础词）',
  toefl: '托福词汇（已拿掉中考基础词）',
}

export default function Books({ onTriage }: { onTriage: (book: BookId) => void }) {
  const settings = useSettings()
  const ready = useSettingsReady()
  const vocab = useVocab()
  const known = useKnown()
  const [books, setBooks] = useState<Book[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    Promise.all(ORDER.map(loadBook))
      .then(setBooks)
      .catch(() => setErr('词书下载不了，连网后再试'))
  }, [])

  if (err) return <ErrorState message={err} retry={() => location.reload()} />
  if (!books || !vocab || !known || !ready) return <Loading />
  const has = new Set(vocab.map((e) => e.id))
  // 打开的书照打开的先后轮流出新词
  const toggle = (id: BookId) => saveSettings({ books: settings.books.includes(id) ? settings.books.filter((b) => b !== id) : [...settings.books, id] })

  return (
    <div className="space-y-4">
      <div className={glass + ' p-4'}>
        <p className="font-semibold">New words per day</p>
        <p className="mt-0.5 text-sm text-muted">每天从打开的词书里拿几个新词（随手记的不算在内）</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {[5, 10, 15, 20].map((n) => (
            <button key={n} className={chip(settings.newPerDay === n)} onClick={() => saveSettings({ newPerDay: n })}>
              {n}
            </button>
          ))}
        </div>
      </div>

      {books.map((b) => {
        const p = bookProgress(b.words, has, known)
        const on = settings.books.includes(b.id)
        return (
          <div key={b.id} className={glass + ' p-4'}>
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <p className="font-semibold">{BOOK_NAMES[b.id]}</p>
                <p className="mt-0.5 text-sm text-muted">{HINTS[b.id]}</p>
              </div>
              <button role="switch" aria-checked={on} aria-label={`Daily new words from ${BOOK_NAMES[b.id]}`} onClick={() => toggle(b.id)} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors active:opacity-60 ${on ? 'bg-blk' : 'bg-lav-soft'}`}>
                <span className={`absolute top-1 size-5 rounded-full bg-on-blk shadow transition-all ${on ? 'left-6' : 'left-1'}`} />
              </button>
            </div>
            <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-paper">
              <div className="bg-lav" style={{ width: `${(p.learning / p.total) * 100}%` }} />
              <div className="bg-pink" style={{ width: `${(p.known / p.total) * 100}%` }} />
            </div>
            <p className="mt-2 text-xs text-muted">
              共 {p.total} · 学习中 {p.learning} · 已认识 {p.known} · 还没碰 {p.left}
            </p>
            <button className={btnGhost + ' mt-3 w-full py-2.5 text-sm'} onClick={() => onTriage(b.id)} disabled={!p.left}>
              Sort out · 过筛（认识的划掉）
            </button>
          </div>
        )
      })}
      <p className="px-1 text-xs text-muted">「Daily new words」打开的书，每天复习时会自动拿新词。</p>
    </div>
  )
}
