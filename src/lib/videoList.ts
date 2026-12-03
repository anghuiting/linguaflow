import type { Video } from '../types'

const DAY = 86_400_000

// Home 的「继续看」：清单是新到旧，挑第一支还没看完（离结尾 1 分钟以上）、14 天内看过的
export function continueVideo(videos: Video[], now: number): Video | undefined {
  return videos.find((v) => v.duration > 0 && v.pos < v.duration - 60 && v.updatedAt > now - 14 * DAY)
}

// 秒 → 1:05 / 1:02:03
export const clock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}
