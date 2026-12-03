import { useEffect, useState, type ReactNode } from 'react'
import { IconCheck, IconSpeaker } from '../icons'
import { aiCheck, aiDownNote, askAiText, CATEGORY_ZH, LtError, ltCheck, type Fix } from '../lib/check'
import type { Level } from '../lib/levels'
import { speak } from '../lib/speech'
import { resultOf, startTalk, talkStep, type Mode, type QResult, type TalkEvent } from '../lib/talk'
import { useAi } from '../store/ai'
import { useSettings } from '../store/settings'
import { btnGhost, btnPrimary, englishInput, field, glass, submitsOnEnter } from '../ui'

const NO_KEY = 'AI 检查暂时不能用（没有 Gemini 钥匙），这一关剩下的题改用语法检查和参考答案'

// 对话的一题：外教问（会朗读）→ 她打字回答 → 检查 → 有错一定要改对。流程在 lib/talk，这里只照 step 显示
// note：前面的题 AI 已经不能用的原因
export default function Talk({ level, q, mode, note, onNext }: { level: Level; q: number; mode: Mode; note?: string; onNext: (r: QResult, mode: Mode, note?: string) => void }) {
  const question = level.questions[q]
  const ai = useAi()
  const { accent } = useSettings()
  const [t, setT] = useState(() => startTalk(mode))
  const [input, setInput] = useState('')
  const [zh, setZh] = useState(false)
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)
  const dispatch = (e: TalkEvent) => setT((x) => talkStep(x, e))

  useEffect(() => speak(question.en, accent), []) // eslint-disable-line react-hooks/exhaustive-deps

  // step 是 check：有 AI 问 Gemini，没有问 LanguageTool；结果丢回 talkStep。换题或离开后回来的结果不用
  useEffect(() => {
    if (t.step !== 'check') return
    let alive = true
    const done = (e: TalkEvent) => alive && dispatch(e)
    if (t.mode === 'ai') {
      if (!ai?.key) dispatch({ type: 'ai-failed', note: NO_KEY })
      else
        aiCheck(ai.key, question, t.text)
          .then((v) => done({ type: 'verdict', v }))
          .catch((e) => done({ type: 'ai-failed', note: aiDownNote(e) }))
    } else
      ltCheck(t.text)
        .then((fixes) => done({ type: 'lt', fixes }))
        .catch((e) => {
          if (!alive) return
          // 太忙：把她刚刚那句放回输入框，等一下再按就好
          if (e instanceof LtError && e.kind === 'busy') {
            setInput(t.text)
            dispatch({ type: 'lt-busy' })
          } else dispatch({ type: 'lt-down' })
        })
    return () => {
      alive = false
    }
  }, [t.step, t.mode, t.text]) // eslint-disable-line react-hooks/exhaustive-deps

  function send() {
    if (!input.trim() || t.step === 'check') return
    const next = talkStep(t, { type: 'submit', text: input })
    setT(next)
    // 照着打不一样、太短要重答：留着她打的字，改一改就好
    if (next.step !== t.step) setInput('')
  }

  async function askAi() {
    try {
      await navigator.clipboard.writeText(askAiText(question, t.first ?? t.text))
      setCopied('ok')
    } catch {
      setCopied('fail')
    }
  }

  const downNote = t.downNote ?? note
  const typing = t.step === 'answer' || t.step === 'fix' || t.step === 'copy' || t.step === 'check' || (t.step === 'pick' && !!t.chosen)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 px-1">
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${t.mode === 'ai' ? 'bg-lav-soft text-lav-deep' : 'bg-paper text-muted'}`}>{t.mode === 'ai' ? 'AI 检查' : '预设对话，不是 AI'}</span>
        {t.mode === 'plain' && !downNote && !ai?.key && <span className="text-xs text-muted">在 Me 设定 Gemini 钥匙，就会由 AI 检查</span>}
      </div>
      {downNote && <p className="px-1 text-xs text-muted">{downNote}</p>}

      <div className={glass + ' p-4'}>
        <p className="mb-1 text-[11px] font-semibold text-muted">Tutor</p>
        <p className="text-lg leading-snug font-semibold">{question.en}</p>
        {zh && <p className="mt-1 text-sm text-muted">{question.zh}</p>}
        <div className="mt-3 flex gap-2">
          <Pill onClick={() => speak(question.en, accent)}>
            <IconSpeaker className="size-4" /> Listen
          </Pill>
          <Pill onClick={() => setZh(!zh)}>中文</Pill>
        </div>
      </div>

      {(t.step === 'check' || t.step === 'fix' || (t.step === 'pick' && !!t.text)) && <Mine text={t.text} />}
      {t.how && <p className="rounded-2xl bg-pink-soft px-4 py-3 text-sm">{t.how}</p>}

      {t.step === 'fix' && (
        <div className={glass + ' space-y-3 p-4'}>
          <Errors errors={t.errors} />
          {t.mode === 'ai' ? (
            <>
              <Line label="Correct" text={t.corrected ?? ''} accent={accent} />
              {t.natural && <Line label="More natural" text={t.natural} accent={accent} />}
              <p className="text-sm text-muted">重新打一遍（照正确的、照地道的、自己改都可以）</p>
              <button className={btnGhost + ' w-full text-sm'} onClick={() => dispatch({ type: 'doubt' })}>
                我觉得没错
              </button>
            </>
          ) : (
            <p className="text-sm text-muted">改一改再送出，改到语法检查不再报错（语法检查不是 AI，说明是英文的）</p>
          )}
        </div>
      )}

      {t.step === 'copy' && (
        <div className={glass + ' space-y-2 p-4'}>
          <p className="text-sm text-muted">改了两次还不对。照着打一遍：</p>
          <Line text={t.corrected ?? ''} accent={accent} big />
        </div>
      )}

      {t.step === 'pick' && (
        <div className={glass + ' space-y-2 p-4'}>
          {t.mode === 'plain' && t.misses === 0 && !t.redone && !t.note && <p className="text-xs text-muted">语法检查没抓到错，这题算第一次就答对（它不是 AI，抓不到所有的错，所以再照参考答案练一句）</p>}
          <p className="text-sm text-muted">挑一句照着打一遍</p>
          {question.answers.map((a) => (
            <div key={a} className="flex items-center gap-2">
              <button onClick={() => dispatch({ type: 'choose', answer: a })} className={`flex-1 rounded-2xl px-4 py-3 text-left text-sm active:opacity-60 ${t.chosen === a ? 'bg-blk text-on-blk' : 'bg-paper'}`}>
                {a}
              </button>
              <SpeakButton text={a} accent={accent} />
            </div>
          ))}
        </div>
      )}

      {t.note && <p className="px-1 text-sm text-lav-deep">{t.note}</p>}

      {typing && (
        <div className="space-y-2">
          <textarea
            className={field + ' min-h-24 resize-none'}
            rows={3}
            placeholder={t.step === 'copy' || t.step === 'pick' ? 'Type the sentence above' : 'Type your answer in English'}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (submitsOnEnter(e) && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
            enterKeyHint="send"
            aria-label="Your answer"
            {...englishInput}
          />
          <button className={btnPrimary + ' w-full'} onClick={send} disabled={!input.trim() || t.step === 'check'}>
            {t.step === 'check' ? 'Checking…' : 'Send'}
          </button>
        </div>
      )}

      {t.mode === 'plain' && (t.step === 'fix' || t.step === 'pick') && (
        <button className="w-full rounded-2xl px-4 py-2 text-sm text-lav-deep active:opacity-60" onClick={askAi}>
          {copied === 'ok' ? '已复制，贴到你的 AI' : copied === 'fail' ? '复制不了，再按一次' : '拿去问 AI'}
        </button>
      )}

      {t.step === 'done' && (
        <div className={glass + ' space-y-3 p-4'}>
          <div className="flex items-start gap-2">
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-lav-soft text-lav-deep">
              <IconCheck className="size-4" />
            </span>
            <p className="font-semibold">{t.final}</p>
          </div>
          {t.natural && <Line label="More natural（建议，不用重打）" text={t.natural} accent={accent} />}
          {t.doubt && <p className="text-xs text-muted">这句先放行，记在「有疑问的句子」里，之后可以拿去问。</p>}
          <button className={btnPrimary + ' w-full'} onClick={() => onNext(resultOf(t, q), t.mode, t.downNote)}>
            Next
          </button>
        </div>
      )}
    </div>
  )
}

function Pill({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1 rounded-full bg-paper px-3 py-1.5 text-sm active:opacity-60">
      {children}
    </button>
  )
}

function SpeakButton({ text, accent }: { text: string; accent: 'us' | 'uk' }) {
  return (
    <button onClick={() => speak(text, accent)} aria-label="Listen" className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-lav-soft text-lav-deep active:opacity-60">
      <IconSpeaker className="size-5" />
    </button>
  )
}

// 她送出的那句（右边）
function Mine({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] rounded-2xl bg-blk px-4 py-2.5 text-sm text-on-blk">{text}</p>
    </div>
  )
}

function Errors({ errors }: { errors: Fix[] }) {
  return (
    <div className="space-y-2.5">
      {errors.map((e, i) => (
        <div key={i}>
          <p className="text-sm">
            {!e.right ? (
              <>
                删掉 <span className="rounded bg-pink-soft px-1">{e.wrong}</span>
              </>
            ) : !e.wrong ? (
              <>
                加上 <span className="font-semibold text-lav-deep">{e.right}</span>
              </>
            ) : (
              <>
                <span className="rounded bg-pink-soft px-1">{e.wrong}</span> → <span className="font-semibold text-lav-deep">{e.right}</span>
              </>
            )}
            <span className="ml-2 rounded-full bg-paper px-2 py-0.5 text-[11px] text-muted">{CATEGORY_ZH[e.cat]}</span>
          </p>
          {e.why && <p className="mt-0.5 text-xs text-muted">{e.why}</p>}
        </div>
      ))}
    </div>
  )
}

function Line({ label, text, accent, big }: { label?: string; text: string; accent: 'us' | 'uk'; big?: boolean }) {
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        {label && <p className="text-[11px] font-semibold text-muted">{label}</p>}
        <p className={big ? 'text-lg font-semibold' : 'text-sm'}>{text}</p>
      </div>
      <SpeakButton text={text} accent={accent} />
    </div>
  )
}
