import { useEffect, useMemo, useState } from 'react'
import { formsOf, loadShard, normalize, shardKey } from '../lib/dict'
import { isMastered } from '../lib/srs'
import { tokenize } from '../lib/text'
import { vocabId } from '../lib/vocab'
import { useVocab } from '../store/vocab'

// 单词库里还没掌握的字（文章、字幕里遇到时标出来，复习的词在真的句子里再看一次），连变形一起（arrive → arrived）
export function useLearning(): Set<string> {
  const vocab = useVocab()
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
  return learning
}

// 一段英文，每个字都可以点（Read 的文章、Watch 的字幕共用）；正在学的字下面有淡紫底线。
// onWord：at 是字在 text 里的位置，i 是第几个字，words 是这段全部的字（拿来找短语）
export function Tappable({ text, learning, onWord }: { text: string; learning: Set<string>; onWord: (word: string, at: number, i: number, words: string[]) => void }) {
  const tokens = useMemo(() => tokenize(text), [text])
  const words = useMemo(() => tokens.filter((t) => t.word).map((t) => t.t), [tokens])
  let offset = 0
  let wi = 0
  return (
    <>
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
            onClick={() => onWord(t.t, at, i, words)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), e.currentTarget.click())}
            className={`cursor-pointer rounded-[4px] active:opacity-60 ${mark ? 'underline decoration-lav decoration-2 underline-offset-4' : ''}`}
          >
            {t.t}
          </span>
        )
      })}
    </>
  )
}
