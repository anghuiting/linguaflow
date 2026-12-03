// 每天的学习纪录：users/{uid}/days/{YYYY-MM}，每天一个栏位 DD: { minutes, reviews, learned }
// reads：读完几篇新闻（第 2 期加的）；watch：看影片几分钟（第 3 期加的）；levels：口语过了几关（第 4 期加的）。旧资料没有就是 0
export type DayLog = { minutes: number; reviews: number; learned: number; reads?: number; watch?: number; levels?: number }

const pad = (n: number) => String(n).padStart(2, '0')
export function dateKey(ms: number) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const prevDay = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return dateKey(new Date(y, m - 1, d - 1).getTime())
}

export const studied = (d?: DayLog) => !!d && (d.reviews + d.learned + (d.reads ?? 0) + (d.watch ?? 0) + (d.levels ?? 0) > 0 || d.minutes >= 1)

// 连续天数：今天有学就从今天往回数；今天还没学就从昨天开始（早上打开时不会看到 0）
export function streak(days: Record<string, DayLog>, today: string) {
  let k = studied(days[today]) ? today : prevDay(today)
  let n = 0
  while (studied(days[k])) {
    n++
    k = prevDay(k)
  }
  return n
}

// 学习时间：每隔一段时间（dtSec）算一次；画面在前面、1 分钟内有点过或打过字才算。满整分钟就写一次
export function tick(carrySec: number, dtSec: number, visible: boolean, idleSec: number) {
  const c = visible && idleSec < 60 ? carrySec + dtSec : carrySec
  const flushMinutes = Math.floor(c / 60)
  return { carrySec: c - flushMinutes * 60, flushMinutes }
}

// 离开画面时剩下不到一分钟的秒数：30 秒以上算 1 分钟（短短复习一下也算进去）
export const flushOnLeave = (carrySec: number) => (carrySec >= 30 ? 1 : 0)

// 每日一句口语：用日期算，同一天总是同一个
export function expressionOfDay(texts: string[], today: string) {
  if (!texts.length) return ''
  let h = 0
  for (const ch of today) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return texts[h % texts.length]
}
