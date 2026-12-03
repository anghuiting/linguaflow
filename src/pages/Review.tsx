import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { IconBack, IconCheck, IconSpeaker } from '../icons'
import { formsOf, loadShard, lookup, normalize, shardKey } from '../lib/dict'
import { KIND_ZH, REGISTER_ZH } from '../lib/expressions'
import { blankOut, checkTyped, chooseMode, distractors, gradeFor, type Mode } from '../lib/practice'
import { bookBudget, deckFresh, dueCards, toIntroduce } from '../lib/queue'
import { afterAnswer, afterLearn, startSession, type Card, type Session } from '../lib/session'
import { speak } from '../lib/speech'
import { addDays, grade, startOfDay, type Grade } from '../lib/srs'
import { logActivity, useStudyTimer } from '../store/days'
import { useSettings, useSettingsReady } from '../store/settings'
import { expressionFor, fillMeaning, introduceFromBooks, saveEntry, useKnown, useVocab, useVocabSynced } from '../store/vocab'
import type { VocabEntry } from '../types'
import { ClipButton } from './Clip'
import { btnGhost, btnPrimary, EmptyState, englishInput, ErrorState, field, glass, Loading, submitsOnEnter } from '../ui'

const MAX_CARDS = 60
const MIN = 60_000

// 这个词可以拿来挖空的句子：例句、口语表达的对话、她存词时记下的那句话
const sentencesOf = (e: VocabEntry) => [...e.examples.map((x) => x.en), ...(e.dialogue ?? []).map((d) => d.line), ...e.sources.flatMap((s) => (s.sentence ? [s.sentence] : []))]

// 下次复习是什么时候（按钮下面的小字）
function nextLabel(due: number, now: number) {
  if (due - now < 60 * MIN) return `${Math.max(1, Math.round((due - now) / MIN))} 分`
  return `${Math.round((startOfDay(due) - startOfDay(now)) / 86_400_000)} 天`
}

export default function Review({ onExit, onBooks }: { onExit: () => void; onBooks: () => void }) {
  const vocab = useVocab()
  const known = useKnown()
  const settings = useSettings()
  const settingsReady = useSettingsReady()
  const synced = useVocabSynced()
  const [session, setSession] = useState<Session | null>(null)
  const [total, setTotal] = useState(0)
  const [err, setErr] = useState('')
  // 这一轮刚从词书拿出来的词：监听可能还没送回来，先用这份（不然会被当成「被删掉了」跳过）
  const [made, setMade] = useState<VocabEntry[]>([])
  // 没跟服务器对过（没网）：今天先不从词书拿新词
  const [offline, setOffline] = useState(false)
  // 每答一题 +1：同一个词连着出两次时，题目也会重新开始
  const [turn, setTurn] = useState(0)
  const started = useRef(false)
  const [waited, setWaited] = useState(false)
  useStudyTimer(true)
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 3000)
    return () => clearTimeout(t)
  }, [])

  // 进来时：先从词书拿今天的新词，再把到期的和新的排成一叠（复习的在前）。
  // 从词书拿新词要等资料跟服务器对过（最多等 3 秒）；没对过就只复习、不拿新词，免得把另一台设备学过的词再拿一次
  useEffect(() => {
    if (!vocab || !known || !settingsReady || started.current || (!synced && !waited)) return
    started.current = true
    const now = Date.now()
    const budget = bookBudget(settings.newPerDay, vocab, startOfDay(now))
    setOffline(!synced)
    ;(synced ? introduceFromBooks(toIntroduce(budget, vocab), settings.books) : Promise.resolve([]))
      .then((m) => {
        const all = [...vocab, ...m]
        const pool = all.length >= 4
        const list = [...dueCards(all, now), ...deckFresh(all, budget)].slice(0, MAX_CARDS)
        const cards: Card[] = list.map((e) => ({ id: e.id, mode: chooseMode(e, pool, sentencesOf(e).length > 0) }))
        setMade(m)
        setSession(startSession(cards))
        setTotal(cards.length)
      })
      .catch((e: Error) => setErr(e.message))
  }, [vocab, known, settingsReady, synced, waited]) // eslint-disable-line react-hooks/exhaustive-deps

  const byId = useMemo(() => new Map([...made, ...(vocab ?? [])].map((e) => [e.id, e])), [vocab, made])
  const card = session?.queue[0]
  const entry = card && byId.get(card.id)

  // 卡片的词被删掉了（别的设备）：跳过
  useEffect(() => {
    if (session && card && vocab && !entry) setSession({ ...session, queue: session.queue.slice(1) })
  }, [session, card, entry, vocab])

  function answer(g: Grade) {
    if (!session || !entry) return
    const now = Date.now()
    const next = grade(entry.srs, g, now)
    saveEntry({ ...entry, srs: next, updatedAt: now }, entry)
    logActivity(entry.srs.state === 'new' ? 'learned' : 'reviews')
    const updated = { ...entry, srs: next }
    const nextMode = chooseMode(updated, byId.size >= 4, sentencesOf(entry).length > 0)
    setSession(afterAnswer(session, g, next, now, nextMode))
    setTurn((t) => t + 1)
  }

  const header = (
    <div className="mb-4 flex items-center gap-3">
      <button onClick={onExit} aria-label="Back" className="flex size-9 items-center justify-center rounded-xl border border-glass-edge bg-glass active:opacity-60">
        <IconBack className="size-5" />
      </button>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-glass">
        <div className="h-full rounded-full bg-linear-90 from-lav to-pink transition-all" style={{ width: `${total ? ((session?.done ?? 0) / total) * 100 : 0}%` }} />
      </div>
      <span className="text-xs text-muted tabular-nums">
        {session?.done ?? 0} / {total}
      </span>
    </div>
  )

  if (err) return <ErrorState message={err} retry={() => location.reload()} />
  if (!session) return <Loading />
  if (total === 0)
    return (
      <EmptyState
        icon={<IconCheck className="size-6" />}
        title="All done for today"
        hint="今天都复习完了。想多学一点，可以去词书加新词。"
        action={
          <button className={btnPrimary} onClick={onBooks}>
            Add words
          </button>
        }
      />
    )
  if (!card) return <Summary session={session} vocab={vocab ?? []} onExit={onExit} />
  if (!entry) return <Loading />

  return (
    <div>
      {header}
      {offline && <p className="mb-3 rounded-2xl bg-pink-soft px-4 py-2.5 text-sm">没连上网：今天先复习，连网后再从词书加新词。</p>}
      <CardView
        key={`${card.id}:${card.mode}:${turn}`}
        card={card}
        entry={entry}
        pool={vocab ?? []}
        accent={settings.accent}
        onLearned={() => {
          setSession(afterLearn(session))
          setTurn((t) => t + 1)
        }}
        onGrade={answer}
      />
    </div>
  )
}

function Summary({ session, vocab, onExit }: { session: Session; vocab: VocabEntry[]; onExit: () => void }) {
  const t = addDays(startOfDay(Date.now()), 1)
  const tomorrow = vocab.filter((e) => e.srs.state !== 'new' && e.srs.due >= t && e.srs.due < addDays(t, 1)).length
  return (
    <div className={glass + ' px-6 py-10 text-center'}>
      <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-lav-soft text-lav-deep">
        <IconCheck className="size-7" />
      </div>
      <p className="text-2xl font-semibold">Nice work!</p>
      <p className="mt-2 text-muted">
        这一轮 {session.done} 个词，答错 {session.wrong} 次
      </p>
      <p className="mt-1 text-sm text-muted">明天到期 {tomorrow} 个</p>
      <button className={btnPrimary + ' mt-6'} onClick={onExit}>
        Done
      </button>
    </div>
  )
}

function Speaker({ text, accent }: { text: string; accent: 'us' | 'uk' }) {
  return (
    <button onClick={() => speak(text, accent)} aria-label="Listen" className="flex size-10 items-center justify-center rounded-xl bg-lav-soft text-lav-deep active:opacity-60">
      <IconSpeaker className="size-5" />
    </button>
  )
}

// 词卡的内容（看整张卡、翻面后都用这个）
function Details({ e, accent }: { e: VocabEntry; accent: 'us' | 'uk' }) {
  // 从影片存的：可以播当时那几秒
  const clip = e.sources.find((s) => s.type === 'watch' && s.videoId && s.sec !== undefined)
  return (
    <div className="space-y-3">
      {(e.zh.length > 0 || e.en.length > 0) && (
        <div className="space-y-1">
          {e.zh.map((z) => (
            <p key={z}>{z}</p>
          ))}
          {e.en.map((x) => (
            <p key={x} className="text-sm text-muted">
              {x}
            </p>
          ))}
        </div>
      )}
      {e.register && (
        <p className="text-sm">
          <span className="rounded-lg bg-pink-soft px-2 py-0.5">{REGISTER_ZH[e.register]}</span>
          {e.dated && <span className="ml-2 text-muted">现在比较少人说了</span>}
        </p>
      )}
      {e.similar && e.similar.length > 0 && <p className="text-sm text-muted">相近说法：{e.similar.join('、')}</p>}
      {e.note && <p className="rounded-2xl bg-paper p-3 text-sm"><span className="text-muted">笔记：</span>{e.note}</p>}
      {e.dialogue && (
        <div className="space-y-1 rounded-2xl bg-paper p-3 text-sm">
          {e.dialogue.map((d, i) => (
            <p key={i}>
              <span className="mr-2 font-semibold text-lav-deep">{d.who}</span>
              {d.line}
            </p>
          ))}
        </div>
      )}
      {e.examples.slice(0, 2).map((x) => (
        <button key={x.en} onClick={() => speak(x.en, accent)} className="block w-full rounded-2xl bg-paper p-3 text-left active:opacity-60">
          <p className="text-[15px]">{x.en}</p>
          {x.zh && <p className="mt-0.5 text-sm text-muted">{x.zh}</p>}
        </button>
      ))}
      {/* 她自己遇到这个词的那句话（随手记、以后的阅读和影片）：复习时就记得是在哪里看到的 */}
      {e.sources
        .filter((s) => s.sentence)
        .slice(0, 1)
        .map((s) => (
          <button key={s.sentence} onClick={() => speak(s.sentence!, accent)} className="block w-full rounded-2xl bg-pink-soft p-3 text-left active:opacity-60">
            <p className="text-[15px]">{s.sentence}</p>
            {s.title && <p className="mt-0.5 text-xs text-muted">— {s.title}</p>}
          </button>
        ))}
      {clip && <ClipButton s={clip} />}
    </div>
  )
}

function Shell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={glass + ' p-5'}>
      <p className="mb-3 text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
      {children}
    </div>
  )
}

function CardView({ card, entry, pool, accent, onLearned, onGrade }: { card: Card; entry: VocabEntry; pool: VocabEntry[]; accent: 'us' | 'uk'; onLearned: () => void; onGrade: (g: Grade) => void }) {
  const mode = card.mode
  // 选择题的选项（这张卡出现时定好，不会跳来跳去）
  const field_ = mode === 'mc-en-zh' ? 'zh' : 'text'
  const [options] = useState(() => {
    const wrong = distractors(entry, pool, field_)
    const right = field_ === 'zh' ? (entry.zh[0] ?? entry.en[0] ?? '') : entry.text
    return wrong.length >= 3 ? [...wrong, right].sort(() => Math.random() - 0.5) : null
  })
  // 挖空：要先知道这个词的变形（arrived），所以等词典那一档读到
  const [blank, setBlank] = useState<{ text: string; answer: string } | null | undefined>(mode === 'blank' ? undefined : null)
  useEffect(() => {
    if (mode !== 'blank') return
    const key = normalize(entry.text)
    loadShard(shardKey(key))
      .then((s) => formsOf(s, key))
      .catch(() => [] as string[])
      .then((forms) => {
        const all = [entry.text, ...(entry.match ? [entry.match] : []), ...forms]
        setBlank(sentencesOf(entry).map((s) => blankOut(s, all)).find(Boolean) ?? null)
      })
  }, [mode, entry])

  useEffect(() => {
    if (mode === 'learn' || mode === 'recall' || mode === 'mc-en-zh') speak(entry.text, accent)
    // 以前没网时存的、没有意思的词：查得到就补上（口语表达书里的用那一条）
    if (!entry.zh.length)
      expressionFor(entry.text).then((x) =>
        x ? fillMeaning(entry, [x.zh], [x.en]) : lookup(entry.text).then((r) => r.status === 'found' && fillMeaning(entry, r.entry.zh, r.entry.en, r.entry.ipa)),
      )
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // 题型的选项不够时：选择题改成自己想，挖空找不到句子时改成打字
  let m: Mode = mode
  if ((m === 'mc-en-zh' || m === 'mc-zh-en') && !options) m = m === 'mc-en-zh' ? 'recall' : 'type'
  if (m === 'blank' && (blank === null || !options)) m = 'type'
  if (m === 'blank' && blank === undefined) return <Loading />

  if (m === 'learn')
    return (
      <Shell label={`New · ${entry.kind === 'word' || entry.kind === 'phrase' ? 'word' : KIND_ZH[entry.kind]}`}>
        <div className="mb-4 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-3xl font-semibold tracking-tight break-words">{entry.text}</p>
            {entry.ipa && <p className="mt-1 text-sm text-muted">/{entry.ipa}/</p>}
          </div>
          <Speaker text={entry.text} accent={accent} />
        </div>
        <Details e={entry} accent={accent} />
        <button className={btnPrimary + ' mt-5 w-full'} onClick={onLearned}>
          Got it
        </button>
      </Shell>
    )
  if (m === 'recall') return <Recall entry={entry} accent={accent} onGrade={onGrade} />
  if (m === 'type') return <Typed entry={entry} accent={accent} onGrade={onGrade} />
  if (m === 'blank') return <Choice key="blank" label="Fill in the blank" prompt={<p className="text-lg leading-relaxed">{blank!.text}</p>} options={options ?? []} answer={entry.text} entry={entry} accent={accent} onGrade={onGrade} hintSentence={sentencesOf(entry).find((s) => blankOut(s, [blank!.answer])) ?? ''} />
  return (
    <Choice
      label={m === 'mc-en-zh' ? 'What does it mean?' : 'Which one is it?'}
      prompt={
        m === 'mc-en-zh' ? (
          <div className="flex items-center gap-3">
            <p className="flex-1 text-3xl font-semibold tracking-tight break-words">{entry.text}</p>
            <Speaker text={entry.text} accent={accent} />
          </div>
        ) : (
          <p className="text-2xl font-semibold">{entry.zh[0] ?? entry.en[0]}</p>
        )
      }
      options={options!}
      answer={m === 'mc-en-zh' ? (entry.zh[0] ?? entry.en[0] ?? '') : entry.text}
      entry={entry}
      accent={accent}
      onGrade={onGrade}
    />
  )
}

// 选择题（含挖空）：选对自动往下；选错标出对的，按 Next 才往下（这一轮稍后会再考）
function Choice({ label, prompt, options, answer, entry, accent, onGrade, hintSentence }: { label: string; prompt: ReactNode; options: string[]; answer: string; entry: VocabEntry; accent: 'us' | 'uk'; onGrade: (g: Grade) => void; hintSentence?: string }) {
  const [picked, setPicked] = useState<string | null>(null)
  const [hint, setHint] = useState('')
  const [shown, setShown] = useState(false)
  const right = picked === answer
  function pick(o: string) {
    if (picked) return
    setPicked(o)
    if (o === answer && !shown) setTimeout(() => onGrade('good'), 650)
  }
  return (
    <Shell label={label}>
      <div className="mb-5">{prompt}</div>
      {hintSentence !== undefined && !picked && (
        <div className="mb-4 flex flex-wrap gap-2">
          <button className="rounded-full bg-paper px-3 py-1.5 text-sm active:opacity-60" onClick={() => setHint(`首字母：${answer[0]}`)}>
            First letter
          </button>
          <button className="rounded-full bg-paper px-3 py-1.5 text-sm active:opacity-60" onClick={() => speak(hintSentence, accent)}>
            Listen
          </button>
          <button
            className="rounded-full bg-paper px-3 py-1.5 text-sm active:opacity-60"
            onClick={() => {
              setShown(true)
              setPicked(answer)
            }}
          >
            Answer
          </button>
        </div>
      )}
      {hint && <p className="mb-3 text-sm text-lav-deep">{hint}</p>}
      <div className="grid gap-2">
        {options.map((o) => {
          const state = picked && (o === answer ? 'right' : o === picked ? 'wrong' : '')
          return (
            <button
              key={o}
              onClick={() => pick(o)}
              className={`rounded-2xl px-4 py-3 text-left active:opacity-60 ${state === 'right' ? 'bg-lav-soft font-semibold text-lav-deep' : state === 'wrong' ? 'bg-pink-soft' : 'bg-paper'}`}
            >
              {o}
            </button>
          )
        })}
      </div>
      {picked && (!right || shown) && (
        <div className="mt-5 space-y-3">
          <p className="text-sm text-muted">{shown ? '看了答案，这个词稍后会再考一次。' : `正确答案：${answer}`}</p>
          <Details e={entry} accent={accent} />
          <button className={btnPrimary + ' w-full'} onClick={() => onGrade('again')}>
            Next
          </button>
        </div>
      )}
    </Shell>
  )
}

// 自己想：先只看英文，想好按 Show 翻面，再自己打分
function Recall({ entry, accent, onGrade }: { entry: VocabEntry; accent: 'us' | 'uk'; onGrade: (g: Grade) => void }) {
  const [open, setOpen] = useState(false)
  const now = Date.now()
  const grades: { g: Grade; label: string }[] = [
    { g: 'again', label: 'Again' },
    { g: 'hard', label: 'Hard' },
    { g: 'good', label: 'Good' },
    { g: 'easy', label: 'Easy' },
  ]
  return (
    <Shell label="Do you remember?">
      <div className="mb-4 flex items-center gap-3">
        <p className="flex-1 text-3xl font-semibold tracking-tight break-words">{entry.text}</p>
        <Speaker text={entry.text} accent={accent} />
      </div>
      {!open ? (
        <button className={btnPrimary + ' w-full'} onClick={() => setOpen(true)}>
          Show
        </button>
      ) : (
        <>
          <Details e={entry} accent={accent} />
          <div className="mt-5 grid grid-cols-4 gap-2">
            {grades.map(({ g, label }) => (
              <button key={g} onClick={() => onGrade(g)} className={`rounded-2xl px-1 py-2.5 text-center active:opacity-60 ${g === 'good' ? 'bg-blk text-on-blk' : 'bg-paper'}`}>
                <span className="block text-sm font-semibold">{label}</span>
                <span className={`block text-[11px] ${g === 'good' ? 'text-on-blk/70' : 'text-muted'}`}>{nextLabel(grade(entry.srs, g, now).due, now)}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Shell>
  )
}

// 打字：看中文打英文
function Typed({ entry, accent, onGrade }: { entry: VocabEntry; accent: 'us' | 'uk'; onGrade: (g: Grade) => void }) {
  const [text, setText] = useState('')
  const [result, setResult] = useState<'right' | 'close' | 'wrong' | null>(null)
  function check(e?: FormEvent) {
    e?.preventDefault()
    if (!text.trim() || result) return
    const r = checkTyped(text, entry.text)
    setResult(r)
    speak(entry.text, accent)
  }
  return (
    <Shell label="Type the English">
      <p className="mb-4 text-2xl font-semibold">{entry.zh[0] ?? entry.en[0]}</p>
      <form onSubmit={check}>
        <input className={field} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => submitsOnEnter(e) && check()} placeholder="English" aria-label="Your answer" autoFocus disabled={!!result} {...englishInput} />
      </form>
      {!result ? (
        <div className="mt-4 flex gap-2">
          <button className={btnGhost + ' flex-1'} onClick={() => setResult('wrong')}>
            I don't know
          </button>
          <button className={btnPrimary + ' flex-1'} onClick={() => check()} disabled={!text.trim()}>
            Check
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <p className={`rounded-2xl px-4 py-3 ${result === 'wrong' ? 'bg-pink-soft' : 'bg-lav-soft text-lav-deep'}`}>
            {result === 'right' ? '答对了！' : result === 'close' ? `差一点：正确是 ${entry.text}` : `正确答案：${entry.text}`}
          </p>
          {result !== 'right' && <Details e={entry} accent={accent} />}
          <button className={btnPrimary + ' w-full'} onClick={() => onGrade(gradeFor(result))}>
            Next
          </button>
        </div>
      )}
    </Shell>
  )
}
