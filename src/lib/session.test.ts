import { describe, expect, it } from 'vitest'
import type { Srs } from '../types'
import { newSrs } from './srs'
import { afterAnswer, afterLearn, startSession, type Card } from './session'

const now = 1_000_000
const MIN = 60_000
const cards: Card[] = [
  { id: 'a', mode: 'learn' },
  { id: 'b', mode: 'recall' },
  { id: 'c', mode: 'recall' },
  { id: 'd', mode: 'recall' },
  { id: 'e', mode: 'recall' },
]
const due = (ms: number): Srs => ({ ...newSrs(0), due: ms })

describe('session', () => {
  it('learn 卡看完，同一个词马上接一题选择题', () => {
    const s = afterLearn(startSession(cards))
    expect(s.queue[0]).toEqual({ id: 'a', mode: 'mc-en-zh' })
    expect(s.queue).toHaveLength(5)
  })
  it('20 分钟内又要复习的插回第 3 张后面', () => {
    const s = afterAnswer(startSession(cards.slice(1)), 'again', due(now + MIN), now, 'recall')
    expect(s.queue.map((c) => c.id)).toEqual(['c', 'd', 'e', 'b'])
    expect(s.wrong).toBe(1)
    expect(s.done).toBe(0)
  })
  it('剩下张数不够时插在最后', () => {
    const s = afterAnswer(startSession([{ id: 'b', mode: 'recall' }, { id: 'c', mode: 'recall' }]), 'again', due(now + MIN), now, 'type')
    expect(s.queue).toEqual([{ id: 'c', mode: 'recall' }, { id: 'b', mode: 'type' }])
  })
  it('答完、下次是明天以后的就拿掉，完成数 +1', () => {
    const s = afterAnswer(startSession(cards.slice(1)), 'good', due(now + 86_400_000), now, 'recall')
    expect(s.queue.map((c) => c.id)).toEqual(['c', 'd', 'e'])
    expect(s.done).toBe(1)
    expect(s.wrong).toBe(0)
  })
})
