import type { Srs } from '../types'

// 间隔复习（类似 Anki）：新词先在几分钟内重复两次，记住了才"毕业"成按天复习；每次按 Again / Hard / Good / Easy 调整下次时间
export type Grade = 'again' | 'hard' | 'good' | 'easy'

const STEPS_MIN = [1, 10] // 新词的两步：1 分钟、10 分钟后再来
const RELEARN_MIN = 10 // 忘了的词 10 分钟后再来
const GRAD_DAYS = 1
const EASY_DAYS = 4
const START_EASE = 2.5
const MIN_EASE = 1.3
const MASTERED_DAYS = 21
const MIN = 60_000

export const newSrs = (now: number): Srs => ({ state: 'new', due: now, interval: 0, ease: START_EASE, step: 0, reps: 0, lapses: 0 })
export const isMastered = (s: Srs) => s.state === 'review' && s.interval >= MASTERED_DAYS

// 本地午夜；按天复习的卡从那天 00:00 开始到期
export function startOfDay(ms: number) {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}
// 本地日期加 n 天（用日期算，不是加 24 小时，跨夏令时也对）
export function addDays(ms: number, n: number) {
  const d = new Date(ms)
  d.setDate(d.getDate() + n)
  return d.getTime()
}

const dayDue = (now: number, interval: number) => addDays(startOfDay(now), interval)

export function grade(s: Srs, g: Grade, now: number): Srs {
  const base = { ...s, reps: s.reps + 1, last: now, ...(s.state === 'new' && s.first === undefined ? { first: now } : {}) }
  if (s.state === 'new' || s.state === 'learning') {
    if (g === 'easy') return { ...base, state: 'review', step: 0, interval: EASY_DAYS, due: dayDue(now, EASY_DAYS) }
    const step = g === 'again' ? 0 : g === 'hard' ? s.step : s.step + 1
    if (step >= STEPS_MIN.length) return { ...base, state: 'review', step: 0, interval: GRAD_DAYS, due: dayDue(now, GRAD_DAYS) }
    return { ...base, state: 'learning', step, due: now + STEPS_MIN[step] * MIN }
  }
  if (s.state === 'relearning') {
    if (g === 'again') return { ...base, due: now + RELEARN_MIN * MIN }
    return { ...base, state: 'review', due: dayDue(now, s.interval) }
  }
  // review
  if (g === 'again') return { ...base, state: 'relearning', lapses: s.lapses + 1, ease: Math.max(MIN_EASE, s.ease - 0.2), interval: 1, due: now + RELEARN_MIN * MIN }
  const ease = g === 'hard' ? Math.max(MIN_EASE, s.ease - 0.15) : g === 'easy' ? s.ease + 0.15 : s.ease
  const factor = g === 'hard' ? 1.2 : g === 'easy' ? s.ease * 1.3 : s.ease
  const interval = Math.max(s.interval + 1, Math.round(s.interval * factor))
  return { ...base, ease, interval, due: dayDue(now, interval) }
}
