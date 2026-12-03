import { doc, increment, onSnapshot, setDoc } from 'firebase/firestore'
import { useEffect, useRef } from 'react'
import { dateKey, flushOnLeave, tick, type DayLog } from '../lib/days'
import { col, shared, track, useShared } from './core'

// 每天的学习纪录：每月一份 users/{uid}/days/{YYYY-MM}，每天一个栏位 DD（见 lib/days）
const daysSrc = shared<Record<string, DayLog>>((set, err) =>
  onSnapshot(
    col('days'),
    (s) => {
      const out: Record<string, DayLog> = {}
      for (const d of s.docs)
        for (const [dd, v] of Object.entries(d.data() as Record<string, Partial<DayLog>>)) out[`${d.id}-${dd}`] = { minutes: v.minutes ?? 0, reviews: v.reviews ?? 0, learned: v.learned ?? 0, reads: v.reads ?? 0, watch: v.watch ?? 0, levels: v.levels ?? 0 }
      set(out)
    },
    err,
  ),
)
export const useDays = () => useShared(daysSrc)

// 今天的某个数字 +n（用 increment：手机和电脑同时在学也不会互相盖掉）
function add(kind: keyof DayLog, n: number) {
  const key = dateKey(Date.now())
  track(() => setDoc(doc(col('days'), key.slice(0, 7)), { [key.slice(8)]: { [kind]: increment(n) } }, { merge: true }))
}
export const logActivity = (kind: 'reviews' | 'learned' | 'reads' | 'levels') => add(kind, 1)

// 在复习、过筛、读文章、看影片的画面上算学习时间：每 15 秒看一次，画面在前面、1 分钟内有动作才算，满整分钟写一次。
// playing：影片在播（手不会碰屏幕，也算有在学），同时另外记看影片的分钟
export function useStudyTimer(active: boolean, playing = false) {
  const carry = useRef(0)
  const watchCarry = useRef(0)
  const lastInput = useRef(Date.now())
  const isPlaying = useRef(playing)
  isPlaying.current = playing
  useEffect(() => {
    if (!active) return
    const touch = () => (lastInput.current = Date.now())
    // 卷动（电脑上用触控板、滚轮读文章）也算有在学
    addEventListener('pointerdown', touch)
    addEventListener('keydown', touch)
    addEventListener('wheel', touch, { passive: true })
    addEventListener('scroll', touch, { passive: true })
    const t = setInterval(() => {
      const visible = document.visibilityState === 'visible'
      const r = tick(carry.current, 15, visible, isPlaying.current ? 0 : (Date.now() - lastInput.current) / 1000)
      carry.current = r.carrySec
      if (r.flushMinutes) add('minutes', r.flushMinutes)
      const w = tick(watchCarry.current, 15, visible, isPlaying.current ? 0 : Infinity)
      watchCarry.current = w.carrySec
      if (w.flushMinutes) add('watch', w.flushMinutes)
    }, 15_000)
    return () => {
      // 离开时剩下的秒数：30 秒以上算 1 分钟
      if (flushOnLeave(carry.current)) add('minutes', 1)
      if (flushOnLeave(watchCarry.current)) add('watch', 1)
      carry.current = 0
      watchCarry.current = 0
      clearInterval(t)
      removeEventListener('pointerdown', touch)
      removeEventListener('keydown', touch)
      removeEventListener('wheel', touch)
      removeEventListener('scroll', touch)
    }
  }, [active])
}
