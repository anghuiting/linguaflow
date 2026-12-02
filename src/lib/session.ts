import type { Srs } from '../types'
import type { Mode } from './practice'
import type { Grade } from './srs'

// 一轮复习：一叠卡，答错的（或新词还在学习步骤里的）过几张再出现，这一轮做完才算
export type Card = { id: string; mode: Mode }
export type Session = { queue: Card[]; done: number; wrong: number }

const SOON = 20 * 60_000 // 20 分钟内又要复习的，这一轮里再出现

export const startSession = (cards: Card[]): Session => ({ queue: cards, done: 0, wrong: 0 })

// 新词的整张卡看完：同一个词马上接一题选择题（不打分）
export function afterLearn(s: Session): Session {
  const [first, ...rest] = s.queue
  return { ...s, queue: [{ id: first.id, mode: 'mc-en-zh' }, ...rest] }
}

// 答完一张：next 是打分后的复习状态，nextMode 是这个词下一次的题型
export function afterAnswer(s: Session, g: Grade, next: Srs, now: number, nextMode: Mode): Session {
  const [first, ...rest] = s.queue
  const wrong = s.wrong + (g === 'again' ? 1 : 0)
  if (next.due - now <= SOON) {
    const at = Math.min(3, rest.length)
    return { queue: [...rest.slice(0, at), { id: first.id, mode: nextMode }, ...rest.slice(at)], done: s.done, wrong }
  }
  return { queue: rest, done: s.done + 1, wrong }
}
