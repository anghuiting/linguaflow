import { useEffect, useRef, useState } from 'react'
import { playerError } from '../lib/youtube'
import { createPlayer, type YTPlayer } from '../lib/ytPlayer'
import { useSyncStatus } from '../store/core'
import type { Source } from '../types'

// 从影片存的词：播当时那几秒（sec 到 end）。iPhone 上按 App 的按钮就会自己播、到 end 自己停（2026-12-03 试验）；
// 万一没开始播，就把片段准备好，让她点影片播放
export function ClipButton({ s }: { s: Source }) {
  const { online } = useSyncStatus()
  const host = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const [shown, setShown] = useState(false)
  const [tapHint, setTapHint] = useState(false)
  const [err, setErr] = useState<number | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      player.current?.destroy()
    },
    [],
  )
  if (s.type !== 'watch' || !s.videoId || s.sec === undefined || !online) return null
  const clip = { videoId: s.videoId, startSeconds: s.sec, endSeconds: s.end ?? s.sec + 7 }

  async function play() {
    setShown(true)
    try {
      player.current ??= await createPlayer(host.current!, { videoId: clip.videoId, start: clip.startSeconds, captions: false, onError: setErr })
    } catch {
      return setTapHint(false)
    }
    const p = player.current
    p.loadVideoById(clip)
    // 2.5 秒后还没开始（-1 还没播、5 准备好了）：让她自己点影片
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      if ([-1, 5].includes(p.getPlayerState())) {
        p.cueVideoById(clip)
        setTapHint(true)
      }
    }, 2500)
  }

  return (
    <div>
      <button onClick={play} className="flex max-w-full items-center gap-1.5 rounded-xl bg-lav-soft px-3 py-2 text-sm font-semibold text-lav-deep active:opacity-60">
        <span className="shrink-0">▶ 原声</span>
        {s.title && <span className="truncate font-normal text-muted">— {s.title}</span>}
      </button>
      <div ref={host} className={shown ? 'mt-2 aspect-video w-full overflow-hidden rounded-2xl bg-blk [&>iframe]:size-full' : 'hidden'} />
      {err !== null ? <p className="mt-1 text-xs text-bad">{playerError(err)}</p> : tapHint && <p className="mt-1 text-xs text-muted">点影片播放</p>}
    </div>
  )
}
