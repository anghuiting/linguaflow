import type { DictEntry } from './dict'
import { LEVELS, UNITS, levelById, type Level, type LevelWord } from './levels'
import { blankOut } from './practice'
import { newSrs } from './srs'
import type { Mode, QResult } from './talk'
import { vocabId } from './vocab'
import type { VocabEntry } from '../types'

// 闯关：出小考、星星、解锁、进度、做到一半接着做

// en-zh：看英文选中文；zh-en：看中文选英文；blank：例句挖空打字（sentence 是那句原文，「听句子」念它）
export type QuizItem =
  | { kind: 'en-zh' | 'zh-en'; word: string; zh: string; options: string[] }
  | { kind: 'blank'; word: string; zh: string; text: string; answer: string; sentence: string }

function shuffle<T>(list: T[], rand: () => number) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const unitLevels = (unit: number) => UNITS.find((u) => u.n === unit)?.levels ?? []
const unitWords = (unit: number) => unitLevels(unit).flatMap((l) => l.words)
const earlierWords = (level: Level) =>
  unitLevels(level.unit)
    .filter((l) => l.n < level.n && !l.boss)
    .flatMap((l) => l.words)
// 这一关的小考可能出现的词（接着做时用来认出旧版的进度）
const quizWords = (level: Level) => (level.boss ? unitWords(level.unit) : [...level.words, ...earlierWords(level)]).map((w) => w.text)

// 选择题：答案 + 3 个容易混的（traps）；没写 traps 的词从同单元其他词随机抽 3 个
function choice(w: LevelWord, kind: 'en-zh' | 'zh-en', level: Level, rand: () => number): QuizItem {
  const value = (x: LevelWord) => (kind === 'en-zh' ? x.zh : x.text)
  const traps = w.traps?.[kind === 'en-zh' ? 'zh' : 'en'] ?? []
  const others = traps.length >= 3 ? traps : [...new Set(unitWords(level.unit).filter((x) => x.text !== w.text).map(value))].filter((v) => v !== value(w))
  return { kind, word: w.text, zh: w.zh, options: shuffle([value(w), ...shuffle(others, rand).slice(0, 3)], rand) }
}

// 新词：中→英、英→中各一半；旧词（第 2 关起最多 4 个，Boss 从全单元抽 12 个）：约 40% 例句挖空，其他选择题
export function buildQuiz(level: Level, rand: () => number = Math.random): QuizItem[] {
  const fresh = shuffle(level.words, rand)
  const old = level.boss ? shuffle(unitWords(level.unit), rand).slice(0, 12) : shuffle(earlierWords(level), rand).slice(0, 4)
  const half = Math.ceil(fresh.length / 2)
  const blanks = Math.round(old.length * 0.4)
  const items = [
    ...fresh.map((w, i) => choice(w, i < half ? 'en-zh' : 'zh-en', level, rand)),
    ...old.map((w, i): QuizItem => {
      const b = i < blanks ? blankOut(w.examples[0].en, [w.text]) : null
      if (b) return { kind: 'blank', word: w.text, zh: w.zh, text: b.text, answer: b.answer, sentence: w.examples[0].en }
      return choice(w, i % 2 ? 'zh-en' : 'en-zh', level, rand)
    }),
  ]
  return shuffle(items, rand)
}

// 小考：对了拿掉，错了排到最后再考
export const nextQueue = <T>(q: T[], right: boolean): T[] => (right ? q.slice(1) : [...q.slice(1), q[0]])

export const starText = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)

// 星星：第一次就答对的比例。全对三星、≥ 70% 两星（过关）、其他一星
export const starsFor = (first: number, total: number): 1 | 2 | 3 => (first >= total ? 3 : first / total >= 0.7 ? 2 : 1)

// ---------- 进度：users/{uid}/meta/speak 的 levels ----------

export type LevelProgress = { best: number; plays: number; passedAt?: number }
export type SpeakProgress = Record<string, LevelProgress>

export function normalizeProgress(raw: unknown): SpeakProgress {
  const levels = (raw as { levels?: unknown } | null | undefined)?.levels
  if (!levels || typeof levels !== 'object') return {}
  const out: SpeakProgress = {}
  for (const [id, v] of Object.entries(levels as Record<string, Partial<LevelProgress>>)) {
    if (!v || !Number.isInteger(v.best) || v.best! < 0 || v.best! > 3) continue
    out[id] = { best: v.best!, plays: typeof v.plays === 'number' && Number.isFinite(v.plays) ? v.plays : 0, ...(typeof v.passedAt === 'number' ? { passedAt: v.passedAt } : {}) }
  }
  return out
}

// 打完一次：留最好的星星；第一次两星以上的时间记下来就不改（没有的栏位不写，Firestore 不收 undefined）
export function recordPlay(prev: LevelProgress | undefined, stars: number, now: number): LevelProgress {
  const passedAt = prev?.passedAt ?? (stars >= 2 ? now : undefined)
  return { best: Math.max(prev?.best ?? 0, stars), plays: (prev?.plays ?? 0) + 1, ...(passedAt !== undefined ? { passedAt } : {}) }
}

const best = (p: SpeakProgress, id: string) => p[id]?.best ?? 0

// 单元的第一关一开始就开；其他要前一关两星以上
export function isUnlocked(level: Level, p: SpeakProgress): boolean {
  const list = unitLevels(level.unit)
  const i = list.findIndex((l) => l.id === level.id)
  return i <= 0 || best(p, list[i - 1].id) >= 2
}

// 下一关：照顺序第一个开着、还没过的
export const nextLevel = (p: SpeakProgress): Level | null => LEVELS.find((l) => isUnlocked(l, p) && best(p, l.id) < 2) ?? null

// 单元通关：Boss 两星以上（解锁这个单元的单词大汇总）
export const unitDone = (unit: number, p: SpeakProgress) => {
  const boss = unitLevels(unit).find((l) => l.boss)
  return !!boss && best(p, boss.id) >= 2
}

// 小考全对时把这关的新词加进单词库：我们写的中文在前，词典的接在后面；音标、词性只用词典的
export function fromLevelWord(w: LevelWord, level: Level, dict: DictEntry | undefined, now: number): VocabEntry {
  const e: VocabEntry = {
    id: vocabId(w.text),
    text: w.text,
    kind: w.text.includes(' ') ? 'phrase' : 'word',
    zh: [w.zh, ...(dict?.zh ?? []).filter((z) => z !== w.zh).slice(0, 2)],
    en: dict?.en ?? [],
    examples: w.examples.map((x) => ({ en: x.en, zh: x.zh, from: 'LinguaFlow' })),
    sources: [{ type: 'speak', at: now, title: `Unit ${level.unit} · ${level.title}`, sentence: w.examples[0].en }],
    srs: newSrs(now),
    createdAt: now,
    updatedAt: now,
  }
  if (dict?.ipa) e.ipa = dict.ipa
  if (dict?.pos) e.pos = dict.pos
  return e
}

// ---------- 做到一半离开：记在这台设备，回来接着做 ----------

export type Stage = 'preview' | 'quiz' | 'talk'
export type Resume = { v: 1; level: string; stage: Stage; queue: QuizItem[]; missed: string[]; total: number; q: number; mode: Mode; note?: string; results: QResult[]; at: number }

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const strings = (x: unknown) => Array.isArray(x) && x.every((s) => typeof s === 'string')
const texts = (x: Record<string, unknown>, keys: string[]) => keys.every((k) => typeof x[k] === 'string')
// 小考的一题：画面要用到的栏位都在
const goodItem = (x: unknown, words: string[]) =>
  isObj(x) && words.includes(x.word as string) && (x.kind === 'blank' ? texts(x, ['zh', 'text', 'answer', 'sentence']) : (x.kind === 'en-zh' || x.kind === 'zh-en') && typeof x.zh === 'string' && strings(x.options) && (x.options as string[]).length > 1)

// 存的进度对不上现在的关卡内容（改过关卡、坏掉的资料）→ null，从头开始
export function validResume(raw: unknown): Resume | null {
  if (!isObj(raw) || raw.v !== 1 || typeof raw.level !== 'string') return null
  const level = levelById(raw.level)
  if (!level) return null
  const words = quizWords(level)
  const { stage, queue, missed, total, q, mode, results } = raw
  if (!['preview', 'quiz', 'talk'].includes(stage as string) || !['ai', 'plain'].includes(mode as string)) return null
  // 对话阶段的题号一定要还有题；小考阶段一定要还有题（不然画面会当掉）
  if (!Number.isInteger(q) || (q as number) < 0 || (q as number) >= level.questions.length) return null
  if (!Array.isArray(results) || results.length !== q || !results.every((r) => isObj(r) && typeof r.first === 'string' && typeof r.final === 'string' && typeof r.firstTry === 'boolean' && Array.isArray(r.found))) return null
  if (!Array.isArray(queue) || !queue.every((x) => goodItem(x, words)) || (stage === 'quiz' && !queue.length)) return null
  if (!strings(missed) || !Number.isInteger(total) || typeof raw.at !== 'number') return null
  return raw as unknown as Resume
}
