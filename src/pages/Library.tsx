import { useState } from 'react'
import { filterEntries, type LibraryStatus } from '../lib/library'
import { isMastered } from '../lib/srs'
import { unmarkKnown, useKnown, useVocab } from '../store/vocab'
import type { SourceType, VocabEntry, VocabKind } from '../types'
import { chip, EmptyState, englishInput, field, glass, Loading } from '../ui'
import { openWord } from './WordSheet'

const STATUSES: [LibraryStatus, string][] = [
  ['all', 'All'],
  ['due', 'Due'],
  ['learning', 'Learning'],
  ['mastered', 'Mastered'],
  ['new', 'New'],
]
const KINDS: [VocabKind | 'all', string][] = [
  ['all', 'All kinds'],
  ['word', 'Words'],
  ['phrase', 'Phrases'],
  ['idiom', 'Idioms'],
  ['slang', 'Slang'],
]
const SOURCES: [SourceType | 'all', string][] = [
  ['all', 'All sources'],
  ['book', 'Books'],
  ['capture', 'Captured'],
  ['read', 'Read'],
  ['watch', 'Watch'],
  ['speak', 'Speak'],
]

const badge = (e: VocabEntry, now: number) =>
  e.srs.state === 'new' ? ['New', 'bg-paper text-muted'] : isMastered(e.srs) ? ['Mastered', 'bg-lav-soft text-lav-deep'] : e.srs.due <= now ? ['Due', 'bg-pink-soft'] : ['Learning', 'bg-paper text-muted']

export default function Library() {
  const vocab = useVocab()
  const known = useKnown()
  const [tab, setTab] = useState<'mine' | 'known'>('mine')
  const [text, setText] = useState('')
  const [status, setStatus] = useState<LibraryStatus>('all')
  const [kind, setKind] = useState<VocabKind | 'all'>('all')
  const [source, setSource] = useState<SourceType | 'all'>('all')
  if (!vocab || !known) return <Loading />
  const now = Date.now()
  const list = filterEntries(vocab, { text, status, kind, source }, now)
  const knownList = [...known].map((id) => decodeURIComponent(id)).filter((w) => !text || w.includes(text.toLowerCase())).sort()

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <button className={chip(tab === 'mine')} onClick={() => setTab('mine')}>
          My words · {vocab.length}
        </button>
        <button className={chip(tab === 'known')} onClick={() => setTab('known')}>
          Known · {known.size}
        </button>
      </div>
      <input className={field} placeholder="Search English or 中文" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search" {...englishInput} />

      {tab === 'mine' ? (
        <>
          {[
            [STATUSES, status, setStatus],
            [KINDS, kind, setKind],
            [SOURCES, source, setSource],
          ].map(([opts, value, set], i) => (
            <div key={i} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
              {(opts as [string, string][]).map(([k, label]) => (
                <button key={k} className={chip(value === k)} onClick={() => (set as (v: string) => void)(k)}>
                  {label}
                </button>
              ))}
            </div>
          ))}
          {list.length === 0 ? (
            <EmptyState title="No words here" hint={vocab.length ? '换个筛选看看' : '去 Books 加词，或用 Capture 随手记'} />
          ) : (
            <div className={glass + ' divide-y divide-white/70'}>
              {list.map((e) => {
                const [label, cls] = badge(e, now)
                return (
                  <button key={e.id} onClick={() => openWord(e.text)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:opacity-60">
                    <span className="shrink-0 font-semibold">{e.text}</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-muted">{e.zh[0] ?? ''}</span>
                    <span className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] ${cls}`}>{label}</span>
                  </button>
                )
              })}
            </div>
          )}
        </>
      ) : knownList.length === 0 ? (
        <EmptyState title="No known words yet" hint="过筛时按「I know it」的词会在这里" />
      ) : (
        <div className={glass + ' divide-y divide-white/70'}>
          {knownList.map((w) => (
            <div key={w} className="flex items-center gap-3 px-4 py-2.5">
              <button className="flex-1 text-left font-semibold active:opacity-60" onClick={() => openWord(w)}>
                {w}
              </button>
              <button className="rounded-full bg-paper px-3 py-1 text-xs active:opacity-60" onClick={() => unmarkKnown(encodeURIComponent(w))}>
                Move back
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
