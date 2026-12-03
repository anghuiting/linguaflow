import { normalize } from './dict'
import { generate, GeminiError, modelsFor, rankModels } from './gemini'
import type { Pattern, Question } from './levels'

// 口语回答的检查：有 Gemini 钥匙由 AI 检查；没有（或 AI 出错）用 LanguageTool + 照参考答案打
export type Category = 'tense' | 'preposition' | 'word' | 'structure' | 'natural' | 'other'
export const CATEGORY_ZH: Record<Category, string> = { tense: '时态', preposition: '介系词', word: '用词', structure: '句子结构', natural: '地道表达', other: '其他' }
const CATEGORIES = Object.keys(CATEGORY_ZH) as Category[]
export type Fix = { wrong: string; right: string; why: string; cat: Category }
// 要存进错误本的：在哪一句被抓到（original）、AI 当时给的正确句子（corrected）
export type Found = Fix & { original: string; corrected?: string }
// answered：有没有好好回答这一题（没有的话 how 用一句中文说要怎么答）；natural：更地道的说法，只是建议
export type Verdict = { answered: boolean; how: string; errors: Fix[]; corrected: string; natural?: string }

const CJK = /[㐀-鿿]/
const PRON = 'i|you|he|she|it|we|they'
// 完整写法一律换成缩写（I am → I'm、do not → don't），两边换完再比
const CONTRACT: [RegExp, string][] = [
  [/\bwill not\b/g, "won't"],
  [/\bcan ?not\b/g, "can't"],
  [/\b(do|does|did|is|are|was|were|have|has|had|would|should|could|must|need) not\b/g, "$1n't"],
  [/\bi am\b/g, "i'm"],
  [/\b(you|we|they) are\b/g, "$1're"],
  [new RegExp(`\\b(${PRON}|that|there|what|who|where|here) (is|has)\\b`, 'g'), "$1's"],
  [/\b(i|you|we|they) have\b/g, "$1've"],
  [new RegExp(`\\b(${PRON}) will\\b`, 'g'), "$1'll"],
  [new RegExp(`\\b(${PRON}) (would|had)\\b`, 'g'), "$1'd"],
]
const canon = (s: string) =>
  CONTRACT.reduce(
    (t, [re, to]) => t.replace(re, to),
    normalize(s)
      .replace(/[^\p{L}\p{N}']+/gu, ' ')
      .trim(),
  )

// 照着打：大小写、标点、缩写、弯引号都不管，其他要一模一样
export const sameSentence = (typed: string, target: string) => canon(typed) === canon(target)

// 至少 3 个英文字、没有中文（只回 No.、夹中文都要重答）
export const enoughWords = (text: string) => !CJK.test(text) && (text.match(/[a-z]+/gi)?.length ?? 0) >= 3

const TARGET: Record<Pattern, string> = {
  past: 'She should answer in the past tense.',
  if: 'She should answer with a conditional (if ... would ...).',
  any: 'Any tense is fine.',
}

export function checkBody(q: Question, answer: string): object {
  const text = `You are an English speaking coach for a Chinese learner at A2–B1 level who practices spoken American English. In a role-play, a tutor asked her a question. Check her typed answer.

Question: ${q.en}
Target: ${TARGET[q.pattern]}
Her answer: ${answer}

Rules:
- "answered": false if she did not really answer: only one or two words, off-topic, contains Chinese, or did not use the target. Then "how" is one short sentence in Simplified Chinese telling her how to answer (for example: 试着用过去式说说发生了什么). Otherwise "answered": true and "how": "".
- "errors": real mistakes only: grammar (tense, subject-verb agreement, articles, prepositions, word order) and wording that is not English (for example "open the light", "I very like"). Be strict with tenses. Casual spoken English is fine. Ignore capitalization, punctuation and contractions. For each error: "wrong" = the exact words from her answer, "right" = the fix, "why" = one short sentence in Simplified Chinese, "cat" = tense, preposition, word, structure, natural (something a native speaker would not say) or other.
- "corrected": her answer with only the errors fixed (the same as her answer if there are none).
- "natural": how a native American speaker would naturally say it, or "" if hers is already natural. This is only a suggestion, not an error.`
  const str = { type: 'STRING' }
  return {
    contents: [{ parts: [{ text }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          answered: { type: 'BOOLEAN' },
          how: str,
          errors: { type: 'ARRAY', items: { type: 'OBJECT', properties: { wrong: str, right: str, why: str, cat: { type: 'STRING', enum: CATEGORIES } }, required: ['wrong', 'right', 'why', 'cat'] } },
          corrected: str,
          natural: str,
        },
        required: ['answered', 'how', 'errors', 'corrected', 'natural'],
      },
    },
  }
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

// 模型回来的 JSON → Verdict；缺的补、怪的丢；看不懂 → null
export function parseVerdict(text: string, answer: string): Verdict | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const errors = (Array.isArray(r.errors) ? r.errors : [])
    .map((e) => (e && typeof e === 'object' ? (e as Record<string, unknown>) : {}))
    .map((e): Fix => ({ wrong: str(e.wrong), right: str(e.right), why: str(e.why), cat: CATEGORIES.includes(e.cat as Category) ? (e.cat as Category) : 'other' }))
    .filter((e) => e.right && !sameSentence(e.wrong, e.right))
  const corrected = str(r.corrected) || answer
  const natural = str(r.natural)
  return { answered: r.answered !== false, how: str(r.how), errors, corrected, ...(natural && !sameSentence(natural, corrected) ? { natural } : {}) }
}

// Gemini 检查一句（先 Flash，太忙就换 Flash-Lite）
export async function aiCheck(key: string, q: Question, answer: string): Promise<Verdict> {
  const { json } = await generate(key, rankModels(await modelsFor(key), 'flash'), checkBody(q, answer))
  const c = json.candidates?.[0]
  const text = (c?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('')
  const v = c && (c.finishReason ?? 'STOP') === 'STOP' ? parseVerdict(text, answer) : null
  if (!v) throw new GeminiError('AI 检查没有结果', 500)
  return v
}

// AI 不能用时画面上的那一句
export function aiDownNote(e: unknown): string {
  const g = e instanceof GeminiError ? e : null
  const why =
    g?.status === 429 && g.message.includes('今天') ? '今天的免费额度用完了' : g?.status === 429 ? '请求太多' : g?.status === 0 ? '没网' : g?.message.includes('钥匙') ? '钥匙好像不对' : 'Google 那边出了问题'
  return `AI 检查暂时不能用（${why}），这一关剩下的题改用语法检查和参考答案`
}

// ---------- LanguageTool（免费公开接口，不用钥匙；每分钟约 20 次） ----------

export class LtError extends Error {
  constructor(public kind: 'busy' | 'down') {
    super(kind)
  }
}

// 只看文法、拼字、用错字；标点、大小写、排版、风格不算。没打撇号（dont）、小写 i 也不算（她练的是说）
const LT_KEEP = ['GRAMMAR', 'TYPOS', 'CONFUSED_WORDS', 'COLLOCATIONS']
const LT_SKIP = ['EN_CONTRACTION_SPELLING', 'I_LOWERCASE']
type LtMatch = { offset: number; length: number; message: string; replacements?: { value: string }[]; rule: { id: string; category: { id: string } } }

export function ltFixes(text: string, matches: unknown[]): Fix[] {
  return (matches as LtMatch[])
    .filter((m) => LT_KEEP.includes(m.rule?.category?.id) && !LT_SKIP.includes(m.rule.id))
    .map((m): Fix => ({ wrong: text.slice(m.offset, m.offset + m.length), right: m.replacements?.[0]?.value ?? '', why: m.message, cat: m.rule.category.id === 'GRAMMAR' ? 'other' : 'word' }))
    .filter((f) => f.right)
}

// 她的句子放在 POST 的内容里，不放网址；10 秒没回就当连不上
export async function ltCheck(text: string): Promise<Fix[]> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 10_000)
  let r: Response
  try {
    r = await fetch('https://api.languagetool.org/v2/check', { method: 'POST', body: new URLSearchParams({ text, language: 'en-US' }), signal: stop.signal })
  } catch {
    throw new LtError('down')
  } finally {
    clearTimeout(timer)
  }
  if (r.status === 429) throw new LtError('busy')
  if (!r.ok) throw new LtError('down')
  const json = await r.json().catch(() => null)
  if (!json) throw new LtError('down')
  return ltFixes(text, json.matches ?? [])
}

// 「拿去问 AI」：复制去她自己用的 AI
export const askAiText = (q: Question, answer: string) =>
  `我在练英文口语（A2～B1，美式）。外教问：${q.en}\n我的回答：${answer}\n请帮我检查：哪里文法错了、为什么、正确的说法，再给一句更自然的说法。`
