import { useMemo, useState } from 'react'
import { IconBack, IconCheck } from '../icons'
import { SOURCES } from '../lib/feeds'
import { GeminiError, translate } from '../lib/gemini'
import { isMastered } from '../lib/srs'
import { phraseCandidates, sentenceAt, tokenize } from '../lib/text'
import { vocabId } from '../lib/vocab'
import { useAi } from '../store/ai'
import { logActivity, useStudyTimer } from '../store/days'
import { markRead, toggleSaved } from '../store/news'
import { useVocab } from '../store/vocab'
import type { News } from '../types'
import { btnGhost, btnPrimary } from '../ui'
import { openWord } from './WordSheet'

// 读一篇新闻：每个英文字都可以点来查（存的时候连同那一句和文章连结）；正在学的字下面有淡紫底线；
// 有 Gemini 钥匙时每段可以翻译
export default function Article({ n, onBack }: { n: News; onBack: () => void }) {
  const vocab = useVocab()
  const ai = useAi()
  const [tr, setTr] = useState<Record<number, { busy?: boolean; text?: string; err?: string }>>({})
  const [done, setDone] = useState(!!n.readAt)
  useStudyTimer(true)

  // 单词库里还没掌握的字（文章里遇到时标出来，复习的词在真的句子里再看一次）
  const learning = useMemo(() => new Set((vocab ?? []).filter((e) => !isMastered(e.srs)).map((e) => e.id)), [vocab])
  const paras = useMemo(() => n.paragraphs.map((p) => tokenize(p)), [n.paragraphs])

  async function translateParagraph(i: number) {
    if (!ai?.key || !ai.model || tr[i]?.busy || tr[i]?.text) return
    setTr((t) => ({ ...t, [i]: { busy: true } }))
    try {
      const text = await translate(n.paragraphs[i], ai.key, ai.model)
      setTr((t) => ({ ...t, [i]: { text } }))
    } catch (e) {
      setTr((t) => ({ ...t, [i]: { err: e instanceof GeminiError ? e.message : '翻译失败' } }))
    }
  }

  function finish() {
    markRead(n.id)
    logActivity('reads')
    setDone(true)
  }

  const date = new Date(n.published).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return (
    <article>
      <div className="mb-4 flex items-center gap-2">
        <button onClick={onBack} aria-label="Back" className="flex size-9 items-center justify-center rounded-xl border border-glass-edge bg-glass active:opacity-60">
          <IconBack className="size-5" />
        </button>
        <p className="flex-1 text-xs text-muted">
          <span className="font-semibold text-lav-deep">{SOURCES[n.source].name}</span> · {date} · {n.level} · {n.minutes} min
        </p>
        <button onClick={() => toggleSaved(n)} aria-label={n.saved ? 'Unsave' : 'Save article'} aria-pressed={!!n.saved} className="flex size-9 items-center justify-center rounded-xl border border-glass-edge bg-glass active:opacity-60">
          <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
            <path d="M12 3.6l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z" fill={n.saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      <h2 className="mb-5 text-[25px] leading-tight font-semibold tracking-tight">{n.title}</h2>

      <div className="space-y-5 text-[17px] leading-[1.7]">
        {paras.map((tokens, pi) => {
          const words = tokens.filter((t) => t.word).map((t) => t.t)
          let offset = 0
          let wi = 0
          return (
            <div key={pi}>
              <p>
                {tokens.map((t, ti) => {
                  const at = offset
                  offset += t.t.length
                  if (!t.word) return <span key={ti}>{t.t}</span>
                  const i = wi++
                  const mark = learning.has(vocabId(t.t))
                  return (
                    <span
                      key={ti}
                      role="button"
                      tabIndex={0}
                      onClick={() => openWord(t.t, { type: 'read', url: n.url, title: n.title, sentence: sentenceAt(n.paragraphs[pi], at) }, undefined, phraseCandidates(words, i))}
                      className={`cursor-pointer rounded-[4px] active:opacity-60 ${mark ? 'underline decoration-lav decoration-2 underline-offset-4' : ''}`}
                    >
                      {t.t}
                    </span>
                  )
                })}
                {ai?.key && !tr[pi]?.text && (
                  <button onClick={() => translateParagraph(pi)} aria-label="Translate this paragraph" className="ml-1.5 inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-lav-soft px-2 align-[1px] text-sm font-semibold text-lav-deep active:opacity-60">
                    {tr[pi]?.busy ? '…' : '译'}
                  </button>
                )}
              </p>
              {tr[pi]?.text && <p className="mt-2 rounded-2xl bg-glass px-4 py-3 text-[15px] leading-relaxed text-muted">{tr[pi].text}</p>}
              {tr[pi]?.err && <p className="mt-2 text-sm text-bad">{tr[pi].err}</p>}
            </div>
          )
        })}
      </div>

      <div className="mt-8 flex gap-2">
        <a href={n.url} target="_blank" rel="noreferrer" className={btnGhost + ' flex-1 text-center'}>
          Open original
        </a>
        <button className={btnPrimary + ' flex flex-1 items-center justify-center gap-1.5'} onClick={finish} disabled={done}>
          {done ? (
            <>
              <IconCheck className="size-5" /> Read
            </>
          ) : (
            'Finished'
          )}
        </button>
      </div>
      <p className="mt-3 text-center text-xs text-muted">
        内容来自 {SOURCES[n.source].name}，只给自己学英文用。点任何一个字都可以查。
      </p>
    </article>
  )
}
