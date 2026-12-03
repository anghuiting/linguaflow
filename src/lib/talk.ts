import { enoughWords, sameSentence, type Fix, type Found, type Verdict } from './check'

// 对话的一题：从回答到改对。画面只照 step 显示；step 是 check 时由画面去检查（ai → Gemini、plain → LanguageTool），结果再丢回来
// answer：等她回答；fix：有错，她改写；copy：AI 改两次还不对，照着正确的句子打；pick：没 AI 时挑一句参考答案照着打
export type Mode = 'ai' | 'plain'
export type Step = 'answer' | 'check' | 'fix' | 'copy' | 'pick' | 'done'
export type Talk = {
  mode: Mode
  step: Step
  text: string
  first?: string
  misses: number
  redone: boolean
  // AI 说没答到这一题几次、LanguageTool 连续太忙几次（太多次就给参考答案，不让她卡住）
  offTarget: number
  busy: number
  how?: string
  note?: string
  // AI 不能用的原因（这一关剩下的题都用没有 AI 的方式；不会被其他提示盖掉）
  downNote?: string
  errors: Fix[]
  found: Found[]
  corrected?: string
  natural?: string
  chosen?: string
  final?: string
  doubt?: boolean
  disputed?: Found[]
}
export type TalkEvent =
  | { type: 'submit'; text: string }
  | { type: 'verdict'; v: Verdict }
  | { type: 'ai-failed'; note: string }
  | { type: 'lt'; fixes: Fix[] }
  | { type: 'lt-busy' }
  | { type: 'lt-down' }
  | { type: 'doubt' }
  | { type: 'choose'; answer: string }

export const startTalk = (mode: Mode): Talk => ({ mode, step: 'answer', text: '', misses: 0, redone: false, offTarget: 0, busy: 0, errors: [], found: [] })

const SHORT = '用完整的英文句子回答（至少 3 个英文字）'
const DIFFERENT = '还有地方不一样，照着上面的句子打'
// 检查到有错几次就不让她再自己改（AI → 照着正确的句子打、没 AI → 照参考答案打）
const MAX_MISSES = 3

const keyOf = (e: Fix) => `${e.wrong.toLowerCase()}|${e.right.toLowerCase()}`

// 检查到错：记下来（在哪一句抓到的；同一个错改了还在只记一次），第三次就换成照着打
function missed(t: Talk, errors: Fix[], corrected?: string): Talk {
  const misses = t.misses + 1
  const seen = new Set(t.found.map(keyOf))
  const found = [...t.found, ...errors.filter((e) => !seen.has(keyOf(e))).map((e): Found => ({ ...e, original: t.text, ...(corrected ? { corrected } : {}) }))]
  const base = { ...t, misses, errors, found }
  if (t.mode === 'ai') return { ...base, corrected, step: misses >= MAX_MISSES ? 'copy' : 'fix' }
  return misses >= MAX_MISSES ? { ...base, step: 'pick', note: '语法检查还是有意见，照参考答案打一句' } : { ...base, step: 'fix' }
}

export function talkStep(t: Talk, e: TalkEvent): Talk {
  switch (e.type) {
    case 'submit': {
      const text = e.text.trim()
      if (t.step === 'copy') return t.corrected && sameSentence(text, t.corrected) ? { ...t, step: 'done', final: t.corrected, note: undefined } : { ...t, note: DIFFERENT }
      if (t.step === 'pick') {
        if (!t.chosen) return { ...t, note: '先挑一句，再照着打' }
        return sameSentence(text, t.chosen) ? { ...t, step: 'done', final: t.chosen, note: undefined } : { ...t, note: DIFFERENT }
      }
      if (t.step !== 'answer' && t.step !== 'fix') return t
      const first = t.first ?? text
      // 太短：留在原来的画面（改的时候错误和正确的句子都还在）
      if (!enoughWords(text)) return { ...t, first, redone: true, how: SHORT, note: undefined }
      return { ...t, first, step: 'check', text, how: undefined, note: undefined }
    }
    case 'verdict': {
      const v = e.v
      if (!v.answered) {
        const offTarget = t.offTarget + 1
        if (offTarget >= 2) return { ...t, offTarget, redone: true, step: 'pick', how: undefined, note: '还是没答到这一题要的，挑一句参考答案照着打' }
        return { ...t, offTarget, redone: true, step: t.errors.length ? 'fix' : 'answer', how: v.how || '再答一次，用完整的句子回答这一题' }
      }
      if (!v.errors.length) return { ...t, step: 'done', final: t.text, natural: v.natural }
      return { ...missed(t, v.errors, v.corrected), natural: v.natural }
    }
    case 'ai-failed':
      return { ...t, mode: 'plain', step: 'check', downNote: e.note }
    case 'lt':
      // 改过以后不再报错：那句就是她改好的正确句子（存进错误本用）
      if (!e.fixes.length) return { ...t, busy: 0, step: 'pick', ...(t.misses ? { corrected: t.text } : {}) }
      return missed({ ...t, busy: 0 }, e.fixes)
    case 'lt-busy': {
      const busy = t.busy + 1
      if (busy >= 2) return { ...t, busy, step: 'pick', note: '语法检查太忙了，先照参考答案练' }
      return { ...t, busy, step: t.errors.length ? 'fix' : 'answer', note: '稍等一下再检查' }
    }
    case 'lt-down':
      return { ...t, step: 'pick', note: '连不上语法检查，先照参考答案练' }
    case 'doubt': {
      if (t.mode !== 'ai' || t.step !== 'fix') return t
      // 她不同意的是最后一次说的那几个错；之前已经改好的留在错误本
      const now = new Set(t.errors.map(keyOf))
      return { ...t, step: 'done', doubt: true, final: t.text, found: t.found.filter((f) => !now.has(keyOf(f))), disputed: t.found.filter((f) => now.has(keyOf(f))) }
    }
    case 'choose':
      return { ...t, chosen: e.answer, note: undefined }
  }
}

// 第一次就答对：没被要求重答，第一次送出就没错（或第一次的错她按了「我觉得没错」）
export const firstTry = (t: Talk) => !t.redone && (t.misses === 0 || (!!t.doubt && t.misses === 1))

export type QResult = {
  q: number
  first: string
  final: string
  corrected?: string
  natural?: string
  found: Found[]
  firstTry: boolean
  doubt?: boolean
  disputed?: Found[]
  ai: boolean
}

export function resultOf(t: Talk, q: number): QResult {
  return {
    q,
    first: t.first ?? t.text,
    final: t.final ?? t.text,
    ...(t.corrected ? { corrected: t.corrected } : {}),
    ...(t.natural ? { natural: t.natural } : {}),
    found: t.found,
    firstTry: firstTry(t),
    ...(t.doubt ? { doubt: true, disputed: t.disputed ?? [] } : {}),
    ai: t.mode === 'ai',
  }
}
