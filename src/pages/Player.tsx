import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { IconBack } from '../icons'
import { isStoppedToday, lineAt } from '../lib/transcribe'
import { clock } from '../lib/videoList'
import { CAPTURE_REASON, validCapture } from '../lib/vocab'
import { playerError, unplayable } from '../lib/youtube'
import { createPlayer, hideCaptions, showCaptions, type YTPlayer } from '../lib/ytPlayer'
import { useAi } from '../store/ai'
import { useSyncStatus } from '../store/core'
import { useStudyTimer } from '../store/days'
import { useSettings, useSettingsReady } from '../store/settings'
import { useSubs } from '../store/subs'
import { forgetVideo, savePos, touchVideo } from '../store/videos'
import { btnPrimary, chip, englishInput, field, Sheet } from '../ui'
import AiSubs from './AiSubs'
import { openWord } from './WordSheet'

const RATES = [0.75, 1, 1.25]

// 只出现一次的小提示：按 OK 以后记在这台设备（拿不到 localStorage 就每次都显示）
const seen = (name: string) => {
  try {
    return localStorage.getItem(name) === '1'
  } catch {
    return false
  }
}
function Tip({ name, children }: { name: string; children: ReactNode }) {
  const [hide, setHide] = useState(() => seen(name))
  if (hide) return null
  return (
    <div className="flex items-start gap-2 rounded-2xl bg-pink-soft px-3 py-2 text-xs leading-relaxed">
      <p className="flex-1">{children}</p>
      <button
        className="font-semibold active:opacity-60"
        onClick={() => {
          try {
            localStorage.setItem(name, '1')
          } catch {
            // 记不住就下次再显示
          }
          setHide(true)
        }}
      >
        OK
      </button>
    </div>
  )
}

// 看一支影片：官方嵌入播放器在 App 里面播，倒退 5 秒、速度、盲听、「记一下」；记住看到哪里
export default function Player({ id, start, onBack }: { id: string; start?: number; onBack: () => void }) {
  const settings = useSettings()
  const settingsReady = useSettingsReady()
  const ai = useAi()
  const { online } = useSyncStatus()
  const subs = useSubs(id)
  const host = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const [info, setInfo] = useState<{ title: string; channel: string; duration: number } | null>(null)
  const infoRef = useRef(info)
  infoRef.current = info
  const [pos, setPos] = useState(start ?? 0)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(1)
  const [blind, setBlind] = useState(false)
  const [err, setErr] = useState<number | null>(null)
  const [note, setNote] = useState<number | null>(null) // 「记一下」按下时的秒数
  // 有 AI 字幕时不叫 YouTube 开字幕（iPhone 上会盖住画面）；AI 听写停掉了才换回 YouTube 字幕
  const aiOn = settings.aiSubs && !!ai?.key
  const [captionsMode, setCaptionsMode] = useState(true)
  const [startOnline] = useState(online)
  const lastSaved = useRef(start ?? 0)
  // 播不了（连结不对、删掉了、不让嵌入）：从「看过的影片」拿掉，之后也不再存
  const failed = useRef(false)
  const onError = (code: number) => {
    setErr(code)
    if (!unplayable(code)) return
    failed.current = true
    forgetVideo(id)
  }
  useStudyTimer(true, playing)

  // 存看到哪里（暂停、离开、在播时每 15 秒）
  const saveNow = (p: YTPlayer) => {
    if (failed.current) return
    const now = p.getCurrentTime()
    if (Math.abs(now - lastSaved.current) < 1) return
    savePos(id, now)
    lastSaved.current = now
  }

  // 等设定和 Gemini 钥匙读到了才建播放器（才知道要不要叫 YouTube 开字幕）
  const ready = settingsReady && ai !== null
  useEffect(() => {
    if (!ready || !startOnline || !host.current) return
    let alive = true
    let p: YTPlayer | null = null
    // 今天的听写额度已经用完：直接用 YouTube 字幕
    const captions = !aiOn || isStoppedToday(Date.now())
    createPlayer(host.current, { videoId: id, start, captions, onState: (s) => s === 2 && p && saveNow(p), onError })
      .then((x) => {
        p = x
        if (!alive) return x.destroy()
        player.current = x
        setCaptionsMode(captions)
        if (!captions) hideCaptions(x)
        const d = x.getVideoData()
        const v = { title: d.title || 'YouTube video', channel: d.author ?? '', duration: x.getDuration() }
        setInfo(v)
        if (!failed.current) touchVideo({ id, ...v, pos: start ?? 0 })
      })
      .catch(() => setErr(-1))
    return () => {
      alive = false
      if (p) {
        saveNow(p)
        p.destroy()
      }
      player.current = null
    }
  }, [id, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // 每 0.25 秒读一次播到哪里
  useEffect(() => {
    const t = setInterval(() => {
      const p = player.current
      if (!p) return
      const now = p.getCurrentTime()
      const on = p.getPlayerState() === 1
      setPos(now)
      setPlaying(on)
      if (failed.current) return
      if (on && Math.abs(now - lastSaved.current) >= 15) {
        savePos(id, now)
        lastSaved.current = now
      }
      // 长度、频道名一开始可能是空的（YouTube 开始播才给），读到了再补存
      const v = infoRef.current
      if (v) {
        const next = { ...v, duration: v.duration > 0 ? v.duration : p.getDuration() || 0, channel: v.channel || p.getVideoData().author || '' }
        if (next.duration !== v.duration || next.channel !== v.channel) {
          infoRef.current = next
          setInfo(next)
          touchVideo({ id, ...next, pos: now })
        }
      }
    }, 250)
    return () => clearInterval(t)
  }, [id])

  // 在播放器的设定里关掉 / 打开 AI 字幕：YouTube 字幕跟着反过来
  useEffect(() => {
    const p = player.current
    if (!p) return
    if (aiOn) hideCaptions(p)
    else showCaptions(p)
    setCaptionsMode(!aiOn)
  }, [aiOn])

  // 盲听：先试着关掉 YouTube 字幕（AI 字幕在下面藏起来）
  useEffect(() => {
    const p = player.current
    if (!p) return
    if (blind) hideCaptions(p)
    else if (captionsMode) showCaptions(p)
  }, [blind]) // eslint-disable-line react-hooks/exhaustive-deps

  const p = player.current
  const lines = subs?.lines ?? []
  function capture() {
    const t = p?.getCurrentTime() ?? pos
    p?.pauseVideo()
    setNote(t)
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label="Back" className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-glass-edge bg-glass active:opacity-60">
          <IconBack className="size-5" />
        </button>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{info?.title ?? ''}</p>
      </div>

      <div ref={host} className="aspect-video w-full overflow-hidden rounded-2xl bg-blk [&>iframe]:size-full">
        {!startOnline && <p className="flex size-full items-center justify-center px-6 text-center text-sm text-on-blk">没网，影片要连网才能看。</p>}
      </div>

      {err !== null && (
        <div className="flex items-center gap-2 rounded-2xl bg-pink-soft px-4 py-3 text-sm">
          <p className="flex-1 text-bad">{err === -1 ? 'YouTube 播放器载入失败，检查网路后再试' : playerError(err)}</p>
          <a className="shrink-0 font-semibold text-lav-deep underline" href={`https://www.youtube.com/watch?v=${id}&t=${Math.floor(pos)}s`} target="_blank" rel="noreferrer">
            Open in YouTube
          </a>
        </div>
      )}

      <Tip name="lf-tip-fullscreen">iPhone 上先不要按全屏：全屏时看不到下面的字幕和「记一下」。</Tip>
      {aiOn && !captionsMode && <Tip name="lf-tip-cc">影片上还有 YouTube 字幕的话，按影片上的 CC 关掉一次就好。</Tip>}

      <div className="flex flex-wrap items-center gap-2">
        <button className={chip(false)} onClick={() => p?.seekTo(Math.max(0, p.getCurrentTime() - 5), true)} aria-label="Back 5 seconds" disabled={!p}>
          ↺ 5s
        </button>
        {RATES.map((r) => (
          <button
            key={r}
            className={chip(rate === r)}
            disabled={!p}
            onClick={() => {
              p?.setPlaybackRate(r)
              setRate(r)
            }}
          >
            {r}×
          </button>
        ))}
        <button className={chip(blind) + ' ml-auto'} onClick={() => setBlind((b) => !b)} aria-pressed={blind}>
          Blind
        </button>
      </div>
      {blind && captionsMode && <p className="px-1 text-xs text-muted">YouTube 字幕关不掉的话，按影片上的 CC。</p>}

      <button className={btnPrimary + ' w-full'} onClick={capture} disabled={!p}>
        记一下
      </button>

      <AiSubs
        videoId={id}
        title={info?.title ?? ''}
        duration={info?.duration ?? 0}
        pos={pos}
        playing={playing}
        blind={blind}
        subs={subs}
        seek={(s) => {
          p?.seekTo(s, true)
          p?.playVideo()
        }}
        pause={() => p?.pauseVideo()}
        onUnblind={() => setBlind(false)}
        onStopped={() => {
          setCaptionsMode(true)
          if (p) showCaptions(p)
        }}
      />

      {note !== null && (
        <NoteSheet
          t={note}
          line={lines[lineAt(lines, note)]?.text}
          onClose={() => setNote(null)}
          onLookUp={(text, sentence) => {
            setNote(null)
            openWord(text, { type: 'watch', videoId: id, title: info?.title, ...(sentence ? { sentence } : {}), sec: Math.max(0, note - 6), end: note + 1 })
          }}
        />
      )}
    </div>
  )
}

// 「记一下」：打出听到的词（拼不准也行），那句话先填 AI 字幕当时那一行
function NoteSheet({ t, line, onClose, onLookUp }: { t: number; line?: string; onClose: () => void; onLookUp: (text: string, sentence: string) => void }) {
  const [text, setText] = useState('')
  const [sentence, setSentence] = useState(line ?? '')
  const v = validCapture(text)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (v === 'ok') onLookUp(text.trim(), sentence.trim())
  }
  return (
    <Sheet title={`记一下 · ${clock(t)}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-muted">听到不会的？打出来查一查（拼不准也没关系，会给你建议）。</p>
        <input className={field} placeholder="Word or phrase" value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="search" aria-label="Word or phrase" {...englishInput} />
        {v !== 'ok' && v !== 'empty' && <p className="text-sm text-bad">{CAPTURE_REASON[v]}</p>}
        <input className={field} placeholder="那句话（选填）" value={sentence} onChange={(e) => setSentence(e.target.value)} aria-label="The sentence" {...englishInput} />
        <button className={btnPrimary + ' w-full'} disabled={v !== 'ok'}>
          Look up
        </button>
      </form>
    </Sheet>
  )
}
