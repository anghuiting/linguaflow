import { normalize } from './dict'

// 美式口语表达（public/books/expressions.json，内容是我们自己写的）
export type Register = 'friends' | 'casual' | 'neutral' | 'not-formal' | 'rude'
export type Expression = {
  id: string
  text: string
  kind: 'idiom' | 'slang' | 'phrase'
  zh: string
  en: string
  register: Register
  dialogue: { who: 'A' | 'B'; line: string }[]
  // 对话里实际出现的样子（text 是 at one's wit's end、对话里说 at my wit's end 时用）
  match?: string
  similar: string[]
  // 过时的俚语：画面上会说明「现在比较少人说」
  dated?: boolean
}
export type ExpressionBook = { id: 'expressions'; name: string; items: Expression[] }

// 场合在画面上的中文
export const REGISTER_ZH: Record<Register, string> = {
  friends: '朋友之间',
  casual: '轻松场合',
  neutral: '一般都能用',
  'not-formal': '正式场合别用',
  rude: '可能冒犯人',
}
export const KIND_ZH: Record<Expression['kind'], string> = { idiom: '习语', slang: '俚语', phrase: '口头禅' }

const KINDS = ['idiom', 'slang', 'phrase']
const key = (t: string) => t.toLowerCase().replace(/[^a-z0-9' ]/g, '').trim()

// 检查内容：回传问题清单，空的代表没问题（测试用，写内容时防错）
export function checkBook(b: ExpressionBook): string[] {
  const out: string[] = []
  const ids = new Set<string>()
  const texts = new Set<string>()
  for (const x of b.items) {
    const at = `${x.id || '(no id)'}: `
    if (ids.has(x.id)) out.push(at + '重复的 id')
    else if (texts.has(key(x.text))) out.push(at + '重复的 text')
    ids.add(x.id)
    texts.add(key(x.text))
    if (!KINDS.includes(x.kind)) out.push(at + `kind 不对：${x.kind}`)
    if (!(x.register in REGISTER_ZH)) out.push(at + `register 不对：${x.register}`)
    if (!Array.isArray(x.dialogue) || x.dialogue.length < 2 || x.dialogue.length > 4) out.push(at + '对话要 2～4 行')
    else if (!x.dialogue.some((d) => d.line.toLowerCase().includes((x.match ?? x.text).toLowerCase()))) out.push(at + '对话里没有用到这个表达')
    if (!x.zh?.trim() || !x.en?.trim()) out.push(at + '中文或英文解释空白')
  }
  return out
}

// 查词、随手记时：她打的字是不是口语表达书里的一条（大小写、标点、有没有撇号都不管）
const loose = (t: string) => normalize(t).replace(/'/g, '')
export function findExpression(items: Expression[], text: string): Expression | undefined {
  const k = loose(text)
  return k ? items.find((x) => loose(x.text) === k || (x.match && loose(x.match) === k)) : undefined
}
