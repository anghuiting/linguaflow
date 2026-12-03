import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { GeminiError } from '../lib/gemini'
import { phraseCandidates } from '../lib/text'
import { clipFor, failureAction, isStoppedToday, lineAt, markStoppedToday, nextStep, segOf, segsToFetch, transcribeSeg } from '../lib/transcribe'
import { clock } from '../lib/videoList'
import { useAi } from '../store/ai'
import { useSyncStatus } from '../store/core'
import { saveSettings, useSettings } from '../store/settings'
import { saveSegment } from '../store/subs'
import type { Subs } from '../types'
import { chip, glass } from '../ui'
import { Tappable, useLearning } from './Tappable'
import { openWord } from './WordSheet'

// 边看边听写：一次一段（3 分钟），在播时准备到 6 分钟后、暂停时只准备现在这段；出错照 nextStep 等一下再试或停掉，
// 同一段一直失败就跳过、连续失败太多次就不听写了（failureAction）
export function useAiSubs(o: { videoId: string; duration: number; pos: number; playing: boolean; on: boolean; key?: string; online: boolean; subs: Subs | null | undefined }) {
  const [busy, setBusy] = useState(false)
  // 今天已经停了（另一支影片用完额度）：一打开就说
  const [note, setNote] = useState<string | undefined>(() => (isStoppedToday(Date.now()) ? nextStep({ status: 429, message: '今天' }).show : undefined))
  const [stopped, setStopped] = useState<'video' | 'today' | undefined>(() => (isStoppedToday(Date.now()) ? 'today' : undefined))
  const latest = useRef(o)
  latest.current = o
  const running = useRef(false)
  const waitUntil = useRef(0)
  // 每段失败几次、跳过的段、连续失败几次、这次听写好的段（换一支影片就重来）
  const failures = useRef(new Map<number, number>())
  const skipped = useRef(new Set<number>())
  const streak = useRef(0)
  const fetched = useRef(new Set<number>())
  useEffect(() => {
    failures.current = new Map()
    skipped.current = new Set()
    streak.current = 0
    fetched.current = new Set()
  }, [o.videoId])

  useEffect(() => {
    if (!o.on || !o.key || !o.online || stopped) return
    function step() {
      const c = latest.current
      // 字幕还在读（undefined）就先不听写，免得重听已经有的段
      if (running.current || Date.now() < waitUntil.current || c.subs === undefined || !(c.duration > 0) || !c.key) return
      if (isStoppedToday(Date.now())) return setStopped('today')
      const seg = segsToFetch(c.pos, c.duration, [...(c.subs?.segs ?? []), ...skipped.current, ...fetched.current], c.playing)[0]
      if (seg === undefined) return
      running.current = true
      setBusy(true)
      transcribeSeg(c.key, c.videoId, seg, c.duration)
        .then((lines) => {
          fetched.current.add(seg)
          saveSegment(c.videoId, seg, lines, latest.current.subs ?? null)
          streak.current = 0
          setNote(undefined)
        })
        .catch((e) => {
          const s = nextStep(e instanceof GeminiError ? e : { status: 500, message: String(e) })
          setNote(s.show)
          if (s.stop === 'today') markStoppedToday(Date.now())
          if (s.stop) return setStopped(s.stop)
          waitUntil.current = Date.now() + (s.wait ?? 60_000)
          const n = (failures.current.get(seg) ?? 0) + 1
          failures.current.set(seg, n)
          streak.current++
          const next = failureAction(n, streak.current)
          if (next === 'giveUp') {
            setNote('AI 字幕现在出不来，先用 YouTube 自己的字幕')
            setStopped('video')
          } else if (next === 'skip') {
            skipped.current.add(seg)
            setNote('这一段 AI 听写不出来（可能有背景音乐），先跳过')
            waitUntil.current = 0
          }
        })
        .finally(() => {
          running.current = false
          setBusy(false)
        })
    }
    step()
    const t = setInterval(step, 2000)
    return () => clearInterval(t)
  }, [o.on, o.key, o.online, o.videoId, stopped])

  return { busy, note, stopped }
}

type Props = {
  videoId: string
  title: string
  duration: number
  pos: number
  playing: boolean
  blind: boolean
  subs: Subs | null | undefined
  seek: (sec: number) => void
  pause: () => void
  onUnblind: () => void
  onStopped: () => void
}

// 影片下面的 AI 字幕：一行一行，正在播的那行突出；点时间重播那一句，点字查词（存的时候连同那一行和原声的秒数）
export default function AiSubs(p: Props) {
  const settings = useSettings()
  const ai = useAi()
  const { online } = useSyncStatus()
  const on = settings.aiSubs
  const { busy, note, stopped } = useAiSubs({ videoId: p.videoId, duration: p.duration, pos: p.pos, playing: p.playing, on, key: ai?.key, online, subs: p.subs })
  const learning = useLearning()
  const lines = p.subs?.lines ?? []
  const cur = lineAt(lines, p.pos)

  // 听写停掉了（不是公开影片、钥匙不对、今天额度用完、一直失败）：Player 换回 YouTube 字幕
  const onStopped = useRef(p.onStopped)
  onStopped.current = p.onStopped
  useEffect(() => {
    if (stopped) onStopped.current()
  }, [stopped])

  // 正在播的那行自动卷进框里；她自己用手指或滚轮卷动后 5 秒内不自动卷（不能听 onScroll：自动卷动自己也会触发）
  const box = useRef<HTMLDivElement>(null)
  const touched = useRef(0)
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(`[data-i="${cur}"]`)
    if (!el || !box.current || Date.now() - touched.current < 5000) return
    box.current.scrollTo({ top: el.offsetTop - box.current.clientHeight / 3, behavior: 'smooth' })
  }, [cur])

  // 每一行用 memo：播放时每 0.25 秒更新一次位置，不要整个列表重画
  const latest = useRef(p)
  latest.current = p
  const onTime = useCallback((t: number) => latest.current.seek(Math.max(0, t - 0.3)), [])
  const onWord = useCallback((i: number, w: string, wi: number, words: string[]) => {
    const c = latest.current
    const all = c.subs?.lines ?? []
    c.pause()
    openWord(w, { type: 'watch', videoId: c.videoId, title: c.title, sentence: all[i].text, ...clipFor(all, i) }, undefined, phraseCandidates(words, wi))
  }, [])

  if (!ai?.key)
    return (
      <div className={glass + ' p-4'}>
        <p className="text-sm font-semibold">AI subtitles</p>
        <p className="mt-1 text-sm text-muted">在 Me 设定 Gemini 钥匙，就会有 AI 听写的字幕（免费）。</p>
      </div>
    )

  const waiting = busy && !(p.subs?.segs ?? []).includes(segOf(p.pos))
  return (
    <div className={glass + ' p-3'}>
      <div className="flex items-start gap-2 px-1">
        <div className="flex-1">
          <p className="text-sm font-semibold">AI subtitles</p>
          <p className="text-[11px] text-muted">AI 听写，可能有错字或漏句</p>
        </div>
        <button className={chip(on)} onClick={() => saveSettings({ aiSubs: !on })} aria-pressed={on}>
          {on ? 'On' : 'Off'}
        </button>
      </div>

      {!on ? (
        <p className="mt-2 px-1 text-sm text-muted">关掉了，现在用 YouTube 自己的字幕。打开就会边看边听写。</p>
      ) : (
        <>
          {waiting && <p className="mt-2 px-1 text-sm text-muted">AI 正在听写这一段…（大约 10 秒）</p>}
          {note && <p className="mt-2 px-1 text-sm text-bad">{note}</p>}
          {p.blind ? (
            <div className="mt-2 flex items-center gap-2 rounded-xl bg-paper px-3 py-3">
              <p className="flex-1 text-sm text-muted">盲听中 · 字幕藏起来了</p>
              <button className={chip(false)} onClick={p.onUnblind}>
                Show
              </button>
            </div>
          ) : lines.length > 0 ? (
            <div ref={box} onTouchMove={() => (touched.current = Date.now())} onWheel={() => (touched.current = Date.now())} className="relative mt-2 max-h-[45dvh] overflow-y-auto">
              {lines.map((l, i) => (
                <Row key={`${l.t}-${i}`} i={i} t={l.t} text={l.text} current={i === cur} learning={learning} onTime={onTime} onWord={onWord} />
              ))}
            </div>
          ) : (
            !waiting && !note && <p className="mt-2 px-1 text-sm text-muted">还没有字幕。按播放就会开始听写。</p>
          )}
        </>
      )}
    </div>
  )
}

const Row = memo(function Row({ i, t, text, current, learning, onTime, onWord }: { i: number; t: number; text: string; current: boolean; learning: Set<string>; onTime: (t: number) => void; onWord: (i: number, w: string, wi: number, words: string[]) => void }) {
  return (
    <div data-i={i} className={`flex gap-2 rounded-xl px-2 py-1.5 ${current ? 'bg-lav-soft' : ''}`}>
      <button className="shrink-0 pt-0.5 text-xs font-semibold text-lav-deep tabular-nums active:opacity-60" onClick={() => onTime(t)} aria-label={`Play from ${clock(t)}`}>
        {clock(t)}
      </button>
      <p className="text-[15px] leading-relaxed">
        <Tappable text={text} learning={learning} onWord={(w, _at, wi, words) => onWord(i, w, wi, words)} />
      </p>
    </div>
  )
})
