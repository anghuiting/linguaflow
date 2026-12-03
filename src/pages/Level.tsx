import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { IconBack, IconCheck, IconSpeaker } from '../icons'
import { lookup, normalize } from '../lib/dict'
import type { Level as LevelData, LevelWord } from '../lib/levels'
import { checkTyped } from '../lib/practice'
import { buildQuiz, nextLevel, nextQueue, recordPlay, starsFor, starText, type QuizItem, type Resume } from '../lib/speak'
import { speak } from '../lib/speech'
import type { Mode, QResult } from '../lib/talk'
import { useAi } from '../store/ai'
import { useStudyTimer } from '../store/days'
import { useSettings } from '../store/settings'
import { addLevelWords, clearResume, finishLevel, loadResume, saveResume, saveTurn, useSpeak } from '../store/speak'
import { useVocab } from '../store/vocab'
import { btnGhost, btnPrimary, englishInput, field, glass } from '../ui'
import Talk from './Talk'

const fresh = (level: LevelData): Resume => {
  const queue = buildQuiz(level)
  return { v: 1, level: level.id, stage: level.boss ? 'quiz' : 'preview', queue, missed: [], total: queue.length, q: 0, mode: 'plain', results: [], at: Date.now() }
}
type Done = { stars: number; results: QResult[]; next?: string }

// 一关：预习 → 小考（全对才往下）→ 对话 → 结果。做到一半的进度记在这台设备，回来接着做
export default function Level({ level, onBack, onNext, onWords }: { level: LevelData; onBack: () => void; onNext: (id?: string) => void; onWords: () => void }) {
  const ai = useAi()
  const progress = useSpeak()
  const vocab = useVocab()
  const { accent } = useSettings()
  useStudyTimer(true)
  const [s, setS] = useState<Resume>(() => {
    const r = loadResume()
    return r?.level === level.id ? r : fresh(level)
  })
  const [done, setDone] = useState<Done | null>(null)
  // 每答一题小考 +1：同一个词再考时，题目重新开始
  const [turn, setTurn] = useState(0)
  // 到了对话阶段（小考全对了，或接着上次的对话）就把新词加进单词库：单词库还没读到就等它读到。
  // 已经有的词只会加来源（同一个来源不会重复），所以接着做时再加一次也没关系
  const wordsAdded = useRef(false)
  const finished = useRef(false)
  useEffect(() => {
    if (s.stage !== 'talk' || !vocab || wordsAdded.current || !level.words.length) return
    wordsAdded.current = true
    addLevelWords(level).catch(() => (wordsAdded.current = false))
  }, [s.stage, vocab, level])

  const update = (next: Resume) => {
    setS(next)
    saveResume({ ...next, at: Date.now() })
  }
  const restart = () => {
    finished.current = false
    wordsAdded.current = false
    setDone(null)
    setS(fresh(level))
    scrollTo(0, 0)
  }

  function quizAnswer(right: boolean, hinted: boolean) {
    const missed = !right || hinted ? [...new Set([...s.missed, s.queue[0].word])] : s.missed
    const queue = nextQueue(s.queue, right)
    setTurn(turn + 1)
    if (queue.length) return update({ ...s, queue, missed })
    // 全对了：开始对话（有 Gemini 钥匙就由 AI 检查）；新词由上面的 effect 加进单词库
    update({ ...s, queue, missed, stage: 'talk', mode: ai?.key ? 'ai' : 'plain' })
    scrollTo(0, 0)
  }

  function talkNext(r: QResult, mode: Mode, note?: string) {
    // 最后一题按了两下：不要存两次
    if (finished.current) return
    saveTurn(level, r)
    const results = [...s.results, r]
    const q = s.q + 1
    if (q < level.questions.length) {
      update({ ...s, results, q, mode, ...(note ? { note } : {}) })
      scrollTo(0, 0)
      return
    }
    // 最后一题：算星星、记进度（只做一次）
    finished.current = true
    const first = s.total - s.missed.length + results.filter((x) => x.firstTry).length
    const stars = starsFor(first, s.total + level.questions.length)
    const prev = progress?.[level.id]
    finishLevel(level, stars, prev)
    clearResume()
    setDone({ stars, results, next: nextLevel({ ...progress, [level.id]: recordPlay(prev, stars, Date.now()) })?.id })
    scrollTo(0, 0)
  }

  const label = done ? 'Result' : s.stage === 'preview' ? 'Preview' : s.stage === 'quiz' ? `Quiz · ${s.total - s.queue.length + 1} / ${s.total}` : `Talk · ${s.q + 1} / ${level.questions.length}`
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label="Back" className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-glass-edge bg-glass active:opacity-60">
          <IconBack className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {level.boss ? 'Boss' : `Level ${level.n}`} · {level.title}
          </p>
          <p className="text-xs text-muted">{label}</p>
        </div>
      </div>

      {done ? (
        <Result level={level} done={done} accent={accent} onNext={() => onNext(done.next)} onRetry={restart} onWords={onWords} />
      ) : s.stage === 'preview' ? (
        <Preview level={level} accent={accent} onStart={() => update({ ...s, stage: 'quiz' })} />
      ) : s.stage === 'quiz' ? (
        <QuizCard key={turn} item={s.queue[0]} accent={accent} onAnswer={quizAnswer} />
      ) : (
        <Talk key={s.q} level={level} q={s.q} mode={s.mode} note={s.note} onNext={talkNext} />
      )}
    </div>
  )
}

function SpeakButton({ text, accent }: { text: string; accent: 'us' | 'uk' }) {
  return (
    <button onClick={() => speak(text, accent)} aria-label="Listen" className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-lav-soft text-lav-deep active:opacity-60">
      <IconSpeaker className="size-5" />
    </button>
  )
}

// ---------- 预习：一个词一张卡 ----------

function Preview({ level, accent, onStart }: { level: LevelData; accent: 'us' | 'uk'; onStart: () => void }) {
  const [i, setI] = useState(0)
  const w = level.words[i]
  const last = i === level.words.length - 1
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2 px-1">
        <p className="flex-1 text-sm text-muted">{level.scene}</p>
        <button className="shrink-0 text-sm font-semibold text-lav-deep active:opacity-60" onClick={onStart}>
          Skip to quiz
        </button>
      </div>
      <WordCard key={w.text} w={w} accent={accent} />
      <p className="text-center text-xs text-muted">
        {i + 1} / {level.words.length}
      </p>
      <div className="flex gap-2">
        <button className={btnGhost + ' flex-1'} disabled={i === 0} onClick={() => setI(i - 1)}>
          Back
        </button>
        <button className={btnPrimary + ' flex-1'} onClick={() => (last ? onStart() : setI(i + 1))}>
          {last ? 'Start quiz' : 'Next'}
        </button>
      </div>
    </div>
  )
}

function WordCard({ w, accent }: { w: LevelWord; accent: 'us' | 'uk' }) {
  // 音标只用词典里同一个词的（没有就不显示，不编）
  const [ipa, setIpa] = useState<string | undefined>()
  useEffect(() => {
    let alive = true
    lookup(w.text).then((r) => alive && setIpa(r.status === 'found' && normalize(r.entry.w) === normalize(w.text) ? r.entry.ipa : undefined))
    speak(w.text, accent)
    return () => {
      alive = false
    }
  }, [w.text]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={glass + ' p-5'}>
      <div className="mb-3 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-3xl font-semibold tracking-tight break-words">{w.text}</p>
          {ipa && <p className="mt-1 text-sm text-muted">/{ipa}/</p>}
          <p className="mt-1.5">{w.zh}</p>
        </div>
        <SpeakButton text={w.text} accent={accent} />
      </div>
      <div className="space-y-3">
        {w.examples.map((x) => (
          <div key={x.en} className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm">{x.en}</p>
              <p className="text-xs text-muted">{x.zh}</p>
            </div>
            <SpeakButton text={x.en} accent={accent} />
          </div>
        ))}
      </div>
    </div>
  )
}

// ---------- 小考：选择题、例句挖空 ----------

function QuizCard({ item, accent, onAnswer }: { item: QuizItem; accent: 'us' | 'uk'; onAnswer: (right: boolean, hinted: boolean) => void }) {
  return (
    <div className="space-y-3">
      <p className="px-1 text-xs text-muted">全部答对才进对话</p>
      <div className={glass + ' p-5'}>{item.kind === 'blank' ? <Blank item={item} accent={accent} onAnswer={onAnswer} /> : <Choice item={item} accent={accent} onAnswer={onAnswer} />}</div>
    </div>
  )
}

function Choice({ item, accent, onAnswer }: { item: Extract<QuizItem, { kind: 'en-zh' | 'zh-en' }>; accent: 'us' | 'uk'; onAnswer: (right: boolean, hinted: boolean) => void }) {
  const [picked, setPicked] = useState<string | null>(null)
  const answer = item.kind === 'en-zh' ? item.zh : item.word
  useEffect(() => {
    if (item.kind === 'en-zh') speak(item.word, accent)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  function pick(o: string) {
    if (picked) return
    setPicked(o)
    if (o === answer) setTimeout(() => onAnswer(true, false), 650)
  }
  return (
    <>
      <p className="mb-1 text-[11px] font-semibold text-muted">{item.kind === 'en-zh' ? 'What does it mean?' : 'Which one is it?'}</p>
      <div className="mb-5 flex items-center gap-3">
        <p className="flex-1 text-2xl font-semibold tracking-tight break-words">{item.kind === 'en-zh' ? item.word : item.zh}</p>
        {item.kind === 'en-zh' && <SpeakButton text={item.word} accent={accent} />}
      </div>
      <div className="grid gap-2">
        {item.options.map((o) => {
          const state = picked && (o === answer ? 'right' : o === picked ? 'wrong' : '')
          return (
            <button key={o} onClick={() => pick(o)} className={`rounded-2xl px-4 py-3 text-left active:opacity-60 ${state === 'right' ? 'bg-lav-soft font-semibold text-lav-deep' : state === 'wrong' ? 'bg-pink-soft' : 'bg-paper'}`}>
              {o}
            </button>
          )
        })}
      </div>
      {picked && picked !== answer && <WrongNext text={`正确答案：${answer}（${item.kind === 'en-zh' ? item.word : item.zh}）`} onNext={() => onAnswer(false, false)} />}
    </>
  )
}

function Blank({ item, accent, onAnswer }: { item: Extract<QuizItem, { kind: 'blank' }>; accent: 'us' | 'uk'; onAnswer: (right: boolean, hinted: boolean) => void }) {
  const [input, setInput] = useState('')
  const [hint, setHint] = useState('')
  const [hinted, setHinted] = useState(false)
  const [result, setResult] = useState<'right' | 'wrong' | 'shown' | null>(null)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (result || !input.trim()) return
    const right = checkTyped(input, item.answer) === 'right'
    setResult(right ? 'right' : 'wrong')
    if (right) setTimeout(() => onAnswer(true, hinted), 650)
  }
  const use = (f: () => void) => {
    setHinted(true)
    f()
  }
  return (
    <>
      <p className="mb-1 text-[11px] font-semibold text-muted">Fill in the blank · {item.zh}</p>
      <p className="mb-4 text-lg leading-relaxed">{item.text}</p>
      {!result && (
        <div className="mb-3 flex flex-wrap gap-2">
          <Hint onClick={() => use(() => setHint(`首字母：${item.answer[0]}`))}>First letter</Hint>
          <Hint onClick={() => use(() => speak(item.sentence, accent))}>Listen</Hint>
          <Hint onClick={() => setResult('shown')}>Answer</Hint>
        </div>
      )}
      {hint && <p className="mb-3 text-sm text-lav-deep">{hint}</p>}
      <form onSubmit={submit} className="space-y-2">
        <input className={field} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type the missing word" aria-label="Missing word" disabled={!!result} enterKeyHint="done" {...englishInput} />
        {!result && (
          <button className={btnPrimary + ' w-full'} disabled={!input.trim()}>
            Check
          </button>
        )}
      </form>
      {result === 'right' && (
        <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-lav-deep">
          <IconCheck className="size-4" /> {item.answer}
        </p>
      )}
      {(result === 'wrong' || result === 'shown') && <WrongNext text={`${result === 'shown' ? '看了答案，稍后会再考一次。' : ''}正确答案：${item.answer}`} onNext={() => onAnswer(false, false)} />}
    </>
  )
}

function Hint({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="rounded-full bg-paper px-3 py-1.5 text-sm active:opacity-60" onClick={onClick}>
      {children}
    </button>
  )
}

function WrongNext({ text, onNext }: { text: string; onNext: () => void }) {
  return (
    <div className="mt-4 space-y-3">
      <p className="text-sm text-muted">{text}</p>
      <button className={btnPrimary + ' w-full'} onClick={onNext}>
        Next
      </button>
    </div>
  )
}

// ---------- 结果 ----------

function Result({ level, done, accent, onNext, onRetry, onWords }: { level: LevelData; done: Done; accent: 'us' | 'uk'; onNext: () => void; onRetry: () => void; onWords: () => void }) {
  const passed = done.stars >= 2
  const fixed = done.results.filter((r) => r.found.length || r.natural)
  return (
    <div className="space-y-4">
      <div className={glass + ' px-5 py-6 text-center'}>
        <p className="text-4xl tracking-widest text-lav-deep">{starText(done.stars)}</p>
        <p className="mt-2 font-semibold">{done.stars === 3 ? '全部第一次就答对！' : passed ? '过关了' : '还差一点，两星以上才算过关'}</p>
      </div>

      {level.words.length > 0 && (
        <div>
          <p className="mb-2 px-1 text-xs font-semibold text-muted">New words · 已经加进单词库</p>
          <div className={glass + ' divide-y divide-white/70'}>
            {level.words.map((w) => (
              <div key={w.text} className="flex items-center gap-2 px-4 py-2">
                <p className="min-w-0 flex-1">
                  <span className="font-semibold">{w.text}</span> <span className="text-sm text-muted">{w.zh}</span>
                </p>
                <SpeakButton text={w.text} accent={accent} />
              </div>
            ))}
          </div>
        </div>
      )}

      {fixed.length > 0 && (
        <div>
          <p className="mb-2 px-1 text-xs font-semibold text-muted">改过的句子</p>
          <div className="space-y-2">
            {fixed.map((r) => (
              <div key={r.q} className={glass + ' space-y-1 px-4 py-3 text-sm'}>
                {r.found.length > 0 && <p className="text-muted line-through decoration-pink">{r.first}</p>}
                <p className="font-semibold">{r.final}</p>
                {r.natural && <p className="text-lav-deep">More natural: {r.natural}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {level.boss && passed && (
        <button className="w-full rounded-2xl bg-lav-soft px-4 py-3 font-semibold text-lav-deep active:opacity-60" onClick={onWords}>
          Unit {level.unit} words 解锁了
        </button>
      )}
      {passed ? (
        <button className={btnPrimary + ' w-full'} onClick={onNext}>
          {done.next ? 'Next level' : 'Back to Speak'}
        </button>
      ) : (
        <button className={btnPrimary + ' w-full'} onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}
