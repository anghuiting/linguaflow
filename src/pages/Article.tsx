import { useEffect, useMemo, useState } from 'react'
import { IconBack, IconCheck } from '../icons'
import { SOURCES } from '../lib/feeds'
import { formsOf, loadShard, normalize, shardKey } from '../lib/dict'
import { GeminiError, listModels, pickModel, translate } from '../lib/gemini'
import { isMastered } from '../lib/srs'
import { phraseCandidates, sentenceAt, tokenize } from '../lib/text'
import { vocabId } from '../lib/vocab'
import { saveAi, useAi } from '../store/ai'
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
  const [tr, setTr] = useState<Record<number, { busy?: boolean; text?: string; err?: string; copied?: boolean }>>({})
  const [done, setDone] = useState(!!n.readAt)
  useStudyTimer(true)

  // 单词库里还没掌握的字（文章里遇到时标出来，复习的词在真的句子里再看一次），连变形一起（arrive → arrived）
  const learningIds = useMemo(() => (vocab ?? []).filter((e) => !isMastered(e.srs)).map((e) => e.id), [vocab])
  const [learning, setLearning] = useState<Set<string>>(new Set())
  useEffect(() => {
    let alive = true
    setLearning(new Set(learningIds))
    const words = (vocab ?? []).filter((e) => !isMastered(e.srs) && !e.text.includes(' ')).map((e) => normalize(e.text))
    Promise.all([...new Set(words.map(shardKey))].map((k) => loadShard(k).catch(() => null))).then((shards) => {
      if (!alive) return
      const all = new Set(learningIds)
      for (const w of words) for (const s of shards) if (s && s.entries[w]) for (const f of formsOf(s, w)) all.add(vocabId(f))
      setLearning(all)
    })
    return () => {
      alive = false
    }
  }, [learningIds]) // eslint-disable-line react-hooks/exhaustive-deps
  const paras = useMemo(() => n.paragraphs.map((p) => tokenize(p)), [n.paragraphs])

  async function translateParagraph(i: number) {
    if (!ai?.key || !ai.model || tr[i]?.busy || tr[i]?.text) return
    setTr((t) => ({ ...t, [i]: { busy: true } }))
    try {
      let text: string
      try {
        text = await translate(n.paragraphs[i], ai.key, ai.model)
      } catch (e) {
        // 模型被 Google 停掉了（404）：重新选一个免费的模型再试一次
        if (!(e instanceof GeminiError) || e.status !== 404) throw e
        const model = pickModel(await listModels(ai.key))
        if (!model) throw e
        saveAi({ key: ai.key, model })
        text = await translate(n.paragraphs[i], ai.key, model)
      }
      setTr((t) => ({ ...t, [i]: { text } }))
    } catch (e) {
      setTr((t) => ({ ...t, [i]: { err: e instanceof GeminiError ? e.message : '翻译失败' } }))
    }
  }

  // 翻译失败时：把这段和请求复制好，贴到自己常用的 AI
  async function copyForAi(i: number) {
    try {
      await navigator.clipboard.writeText(`把下面的英文翻成自然的简体中文：\n\n${n.paragraphs[i]}`)
      setTr((t) => ({ ...t, [i]: { ...t[i], copied: true } }))
    } catch {
      // 不能复制（权限）：什么都不做，按钮还在
    }
  }

  // 收藏超过 3 天的旧文章、取消收藏后会从列表消失、之后被清掉：先问一声
  function toggleStar() {
    if (n.saved && n.published < Date.now() - 3 * 86_400_000 && !confirm('取消收藏后，这篇会从列表消失，几天后会删掉。确定吗？')) return
    toggleSaved(n)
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
        <button onClick={toggleStar} aria-label={n.saved ? 'Unsave' : 'Save article'} aria-pressed={!!n.saved} className="flex size-9 items-center justify-center rounded-xl border border-glass-edge bg-glass active:opacity-60">
          <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
            <path d="M12 3.6l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z" fill={n.saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      <h2 className="mb-5 text-[25px] leading-tight font-semibold tracking-tight">{n.title}</h2>

      {n.partial && (
        <div className="mb-5 space-y-3">
          {n.summary && <p className="text-[17px] leading-[1.7]">{n.summary}</p>}
          <p className="rounded-2xl bg-pink-soft px-4 py-3 text-sm">这篇拿不到全文（可能要付费，或网站改了版），可以按下面的「Open original」去原网站看。</p>
        </div>
      )}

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
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), e.currentTarget.click())}
                      className={`cursor-pointer rounded-[4px] active:opacity-60 ${mark ? 'underline decoration-lav decoration-2 underline-offset-4' : ''}`}
                    >
                      {t.t}
                    </span>
                  )
                })}
              </p>
              {ai?.key && !tr[pi]?.text && (
                <div className="mt-1.5 flex justify-end">
                  <button onClick={() => translateParagraph(pi)} aria-label="Translate this paragraph" className="flex h-8 items-center rounded-xl bg-lav-soft px-3 text-sm font-semibold text-lav-deep active:opacity-60">
                    {tr[pi]?.busy ? '翻译中…' : '译'}
                  </button>
                </div>
              )}
              {tr[pi]?.text && (
                <div className="mt-2 rounded-2xl bg-glass px-4 py-3">
                  <p className="text-[15px] leading-relaxed text-muted">{tr[pi].text}</p>
                  <p className="mt-1.5 text-[11px] text-muted">AI 翻译 · Gemini</p>
                </div>
              )}
              {tr[pi]?.err && (
                <div className="mt-2 flex items-center gap-2 text-sm">
                  <p className="flex-1 text-bad">{tr[pi].err}</p>
                  <button className="rounded-lg bg-paper px-2.5 py-1 text-xs active:opacity-60" onClick={() => copyForAi(pi)}>
                    {tr[pi].copied ? '已复制，贴到你的 AI' : '复制这段去问 AI'}
                  </button>
                </div>
              )}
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
