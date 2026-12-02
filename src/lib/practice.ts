import type { VocabEntry } from '../types'
import { distance, normalize } from './dict'
import type { Grade } from './srs'

// 题型：learn 看整张卡；mc-en-zh 看英文选中文；recall 看英文自己想、翻面后自己打分；
// mc-zh-en 看中文选英文；type 看中文打英文；blank 例句（或对话）挖空选英文
export type Mode = 'learn' | 'mc-en-zh' | 'recall' | 'mc-zh-en' | 'type' | 'blank'

// 新词先看整张卡；复习时三种题轮流（选项不够、没有例句时改成打字）
export function chooseMode(e: VocabEntry, canChoose: boolean, canBlank: boolean): Mode {
  if (e.srs.state === 'new') return 'learn'
  // 没有任何意思（没网时存的、词典也没有的）：只能看英文自己想
  if (!e.zh.length && !e.en.length) return 'recall'
  const r = e.srs.reps % 3
  if (r === 0) return 'recall'
  if (r === 1) return canChoose ? 'mc-zh-en' : 'type'
  return canChoose && canBlank ? 'blank' : 'type'
}

function shuffle<T>(list: T[], rand: () => number) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// 选择题的错误选项：不能是自己、不能和答案一样意思；同种类的（都是俚语、都是单字）优先，比较难猜
export function distractors(target: VocabEntry, pool: VocabEntry[], field: 'zh' | 'text', n = 3, rand: () => number = Math.random): string[] {
  const value = (e: VocabEntry) => (field === 'zh' ? (e.zh[0] ?? '') : e.text)
  const answer = normalize(value(target))
  const seen = new Set([answer])
  const pick = (list: VocabEntry[]) =>
    shuffle(list, rand)
      .map(value)
      .filter((v) => {
        const k = normalize(v)
        if (!k || seen.has(k)) return false
        seen.add(k)
        return true
      })
  const others = pool.filter((e) => e.id !== target.id)
  return [...pick(others.filter((e) => e.kind === target.kind)), ...pick(others.filter((e) => e.kind !== target.kind))].slice(0, n)
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// 句子里第一个是这个词（或它的变形）的地方挖掉；只挖整个字
export function blankOut(sentence: string, forms: string[]): { text: string; answer: string } | null {
  const list = [...new Set(forms.filter(Boolean))].sort((a, b) => b.length - a.length).map(escape)
  if (!list.length) return null
  const m = new RegExp(`(?<![A-Za-z'])(${list.join('|')})(?![A-Za-z'])`, 'i').exec(sentence)
  if (!m) return null
  return { text: sentence.slice(0, m.index) + '____' + sentence.slice(m.index + m[0].length), answer: m[0] }
}

// 打字题：大小写、标点不管；长一点的字只差一个字母算「差一点」
export function checkTyped(input: string, answer: string): 'right' | 'close' | 'wrong' {
  const a = normalize(input)
  const b = normalize(answer)
  if (a === b) return 'right'
  if (b.length >= 5 && distance(a, b) === 1) return 'close'
  return 'wrong'
}

export const gradeFor = (r: 'right' | 'close' | 'wrong'): Grade => (r === 'right' ? 'good' : r === 'close' ? 'hard' : 'again')
