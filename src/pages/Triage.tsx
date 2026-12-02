import { useEffect, useMemo, useState } from 'react'
import { IconSpeaker } from '../icons'
import { BOOK_NAMES, loadBook, type Book } from '../lib/books'
import { lookup, type Found } from '../lib/dict'
import { REGISTER_ZH } from '../lib/expressions'
import { speak } from '../lib/speech'
import { fromExpression, vocabId } from '../lib/vocab'
import { useStudyTimer } from '../store/days'
import { useSettings } from '../store/settings'
import { addFromSource, markKnown, removeEntry, saveEntry, unmarkKnown, useKnown, useVocab } from '../store/vocab'
import type { BookId } from '../types'
import { btnGhost, btnPrimary, EmptyState, ErrorState, glass, Loading } from '../ui'

const BATCH = 20

// 过筛：一个一个看还没碰过的词，认识的划掉（以后不出现），要学的放进单词库
export default function Triage({ book, onDone }: { book: BookId; onDone: () => void }) {
  const vocab = useVocab()
  const known = useKnown()
  const { accent } = useSettings()
  const [data, setData] = useState<Book | null>(null)
  const [err, setErr] = useState('')
  // 这一批做过的（可以 Undo）
  const [done, setDone] = useState<{ id: string; action: 'known' | 'learn' }[]>([])
  const [batchStart, setBatchStart] = useState(0)
  useStudyTimer(true)
  useEffect(() => {
    loadBook(book).then(setData, () => setErr('词书下载不了，连网后再试'))
  }, [book])

  // 开始时的清单定下来（做的时候不会因为单词库更新而跳动）
  const [list, setList] = useState<string[] | null>(null)
  useEffect(() => {
    if (!data || !vocab || !known || list) return
    const has = new Set(vocab.map((e) => e.id))
    setList(data.words.filter((w) => !has.has(vocabId(w)) && !known.has(vocabId(w))))
  }, [data, vocab, known, list])

  const i = done.length
  const word = list?.[i]
  if (err) return <ErrorState message={err} retry={() => location.reload()} />
  if (!list || !data) return <Loading />
  if (!list.length) return <EmptyState title="Nothing left" hint="这本书的词都分好了。" action={<button className={btnPrimary} onClick={onDone}>Done</button>} />

  const inBatch = done.slice(batchStart)
  if (!word || inBatch.length >= BATCH) {
    const k = inBatch.filter((d) => d.action === 'known').length
    return (
      <div className={glass + ' px-6 py-10 text-center'}>
        <p className="text-2xl font-semibold">Batch done</p>
        <p className="mt-2 text-muted">
          认识 {k} 个、要学 {inBatch.length - k} 个
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <button className={btnGhost} onClick={onDone}>
            Done
          </button>
          {word && (
            <button className={btnPrimary} onClick={() => setBatchStart(done.length)}>
              Next {BATCH}
            </button>
          )}
        </div>
      </div>
    )
  }

  function act(action: 'known' | 'learn', found?: Found) {
    const id = vocabId(word!)
    if (action === 'known') markKnown([id])
    else {
      const x = data!.expressions?.[word!]
      if (x) saveEntry(fromExpression(x, Date.now()))
      else addFromSource(word!, { type: 'book', at: Date.now(), book }, found, data!.examples[word!] ?? [])
    }
    setDone([...done, { id, action }])
  }
  function undo() {
    const last = done.at(-1)
    if (!last || done.length <= batchStart) return
    if (last.action === 'known') unmarkKnown(last.id)
    else removeEntry(last.id)
    setDone(done.slice(0, -1))
  }

  return (
    <div className="space-y-3">
      <p className="px-1 text-sm text-muted">
        {BOOK_NAMES[book]} · 这一批 {inBatch.length + 1} / {Math.min(BATCH, list.length - batchStart)} · 还剩 {list.length - i} 个
      </p>
      <TriageCard key={word} word={word} book={data} accent={accent} canAct={!!vocab} onAct={act} />
      <button className="w-full py-2 text-sm text-muted active:opacity-60 disabled:opacity-40" onClick={undo} disabled={done.length <= batchStart}>
        Undo
      </button>
    </div>
  )
}

function TriageCard({ word, book, accent, canAct, onAct }: { word: string; book: Book; accent: 'us' | 'uk'; canAct: boolean; onAct: (a: 'known' | 'learn', found?: Found) => void }) {
  const [show, setShow] = useState(false)
  const [found, setFound] = useState<Found | undefined>()
  const x = book.expressions?.[word]
  useEffect(() => {
    speak(word, accent)
    if (!x) lookup(word).then((r) => r.status === 'found' && setFound(r))
  }, [word]) // eslint-disable-line react-hooks/exhaustive-deps
  const zh = useMemo(() => (x ? [x.zh] : (found?.entry.zh ?? [])), [x, found])
  return (
    <div className={glass + ' p-6'}>
      <div className="flex items-center gap-3">
        <p className="flex-1 text-3xl font-semibold tracking-tight break-words">{word}</p>
        <button onClick={() => speak(word, accent)} aria-label="Listen" className="flex size-10 items-center justify-center rounded-xl bg-lav-soft text-lav-deep active:opacity-60">
          <IconSpeaker className="size-5" />
        </button>
      </div>
      {found?.entry.ipa && <p className="mt-1 text-sm text-muted">/{found.entry.ipa}/</p>}
      {!show ? (
        <button className="mt-4 text-sm text-lav-deep active:opacity-60" onClick={() => setShow(true)}>
          Show meaning
        </button>
      ) : (
        <div className="mt-4 space-y-1">
          {zh.map((z) => (
            <p key={z}>{z}</p>
          ))}
          {x && <p className="pt-1 text-sm"><span className="rounded-lg bg-pink-soft px-2 py-0.5">{REGISTER_ZH[x.register]}</span></p>}
        </div>
      )}
      <div className="mt-6 grid grid-cols-2 gap-2">
        <button className={btnGhost} onClick={() => onAct('known')} disabled={!canAct}>
          I know it
        </button>
        <button className={btnPrimary} onClick={() => onAct('learn', found)} disabled={!canAct}>
          Learn it
        </button>
      </div>
    </div>
  )
}
