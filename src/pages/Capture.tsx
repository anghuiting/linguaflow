import { useState, type FormEvent } from 'react'
import { IconSearch } from '../icons'
import { validCapture } from '../lib/vocab'
import { useVocab } from '../store/vocab'
import { btnPrimary, englishInput, field, glass } from '../ui'
import { openWord } from './WordSheet'

// 随手记：在爱壹帆、B 站看剧时听到不会的，打进来查、存进单词库（可以写剧名和那句话）
const REASON = { 'not-english': '请输入英文', 'too-long': '太长了，最多 120 个字' } as const

export default function Capture() {
  const [text, setText] = useState('')
  const [title, setTitle] = useState('')
  const [sentence, setSentence] = useState('')
  const vocab = useVocab()
  const v = validCapture(text)
  const recent = (vocab ?? []).filter((e) => e.sources.some((s) => s.type === 'capture')).slice(0, 10)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (v !== 'ok') return
    openWord(text.trim(), { type: 'capture', ...(title.trim() ? { title: title.trim() } : {}), ...(sentence.trim() ? { sentence: sentence.trim() } : {}) })
  }

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className={glass + ' space-y-3 p-4'}>
        <p className="text-sm text-muted">看剧时听到不会的？打出来查一查（拼不准也没关系，会给你建议）。</p>
        <input className={field} placeholder="Word or phrase" value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="search" aria-label="Word or phrase" {...englishInput} />
        {v !== 'ok' && v !== 'empty' && <p className="text-sm text-bad">{REASON[v]}</p>}
        <input className={field} placeholder="在哪里看到的（选填，例如剧名）" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Where you heard it" />
        <input className={field} placeholder="那句话（选填）" value={sentence} onChange={(e) => setSentence(e.target.value)} aria-label="The sentence" {...englishInput} />
        <button className={btnPrimary + ' flex w-full items-center justify-center gap-2'} disabled={v !== 'ok'}>
          <IconSearch className="size-5" /> Look up
        </button>
      </form>

      {recent.length > 0 && (
        <div>
          <p className="mb-2 px-1 text-xs font-semibold tracking-wide text-muted uppercase">Recently captured</p>
          <div className={glass + ' divide-y divide-white/70'}>
            {recent.map((e) => (
              <button key={e.id} onClick={() => openWord(e.text)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:opacity-60">
                <span className="font-semibold">{e.text}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-muted">{e.zh[0] ?? ''}</span>
                <span className="shrink-0 text-xs text-muted">{e.sources.find((s) => s.type === 'capture')?.title ?? ''}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
