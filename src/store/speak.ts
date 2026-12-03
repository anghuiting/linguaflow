import { doc, getDoc, getDocs, onSnapshot, setDoc } from 'firebase/firestore'
import { lookup, normalize } from '../lib/dict'
import type { Level } from '../lib/levels'
import { fromLevelWord, normalizeProgress, recordPlay, validResume, type LevelProgress, type Resume, type SpeakProgress } from '../lib/speak'
import type { QResult } from '../lib/talk'
import { col, meta, shared, track, uid, useShared, writeFields } from './core'
import { logActivity } from './days'
import { upsert } from './vocab'

// 闯关进度：users/{uid}/meta/speak 的 levels（每关最好的星星、打过几次、第一次两星以上的时间）
const src = shared<SpeakProgress>((set, err) => onSnapshot(meta('speak'), (s) => set(normalizeProgress(s.data())), err))
export const useSpeak = () => useShared(src)

// 打完一关：更新进度；两星以上算今天过了一关（重打已经过的关也算）
export function finishLevel(level: Level, stars: number, prev: LevelProgress | undefined) {
  writeFields(meta('speak'), [{ path: ['levels', level.id], value: recordPlay(prev, stars, Date.now()) }])
  if (stars >= 2) logActivity('levels')
}

// Firestore 不收 undefined：没有值的栏位拿掉
const plain = <T,>(x: T): T => JSON.parse(JSON.stringify(x))
const add = (name: string, data: object) => track(() => setDoc(doc(col(name)), plain(data)))

// 每题按 Next 时：存这题的回答；被纠正的错误一个一份进错误本（mistakes）；按了「我觉得没错」的进 doubts。
// 只写不听（越存越多，画面不用一直读），备份时才读
export function saveTurn(level: Level, r: QResult) {
  const at = Date.now()
  const base = { level: level.id, q: r.q, question: level.questions[r.q].en, at }
  add('answers', { ...base, first: r.first, final: r.final, natural: r.natural, ai: r.ai })
  // corrected：AI 当时给的正确句子；没 AI 时是她改到语法检查不再报错的那句（照参考答案打的那句不算她改的，不放）
  for (const f of r.found) add('mistakes', { ...base, original: f.original, corrected: f.corrected ?? r.corrected, natural: r.natural, wrong: f.wrong, right: f.right, why: f.why, cat: f.cat, ai: r.ai })
  if (r.doubt) add('doubts', { ...base, answer: r.final, errors: r.disputed ?? [] })
}

// 小考全对：这关的新词进单词库（已经有的只加来源）。要等单词库读到了才能叫
export async function addLevelWords(level: Level) {
  const now = Date.now()
  await Promise.all(
    level.words.map(async (w) => {
      const r = await lookup(w.text)
      // 查到别的字（to go → go）不算，只用一模一样的那条
      const dict = r.status === 'found' && normalize(r.entry.w) === normalize(w.text) ? r.entry : undefined
      upsert(fromLevelWord(w, level, dict, now))
    }),
  )
}

// 导出资料用：一次读进度和三个集合
export async function speakBackup() {
  const all = async (name: string) => (await getDocs(col(name))).docs.map((d) => ({ id: d.id, ...d.data() }))
  const [speak, mistakes, doubts, answers] = await Promise.all([getDoc(meta('speak')).then((s) => normalizeProgress(s.data())), all('mistakes'), all('doubts'), all('answers')])
  return { speak, mistakes, doubts, answers }
}

// ---------- 做到一半的关卡：记在这台设备（localStorage），iPhone 把 App 关掉回来也能接着做 ----------

const key = () => `lf-level-${uid()}`
export function loadResume(): Resume | null {
  try {
    const raw = localStorage.getItem(key())
    if (!raw) return null
    const r = validResume(JSON.parse(raw))
    if (!r) localStorage.removeItem(key())
    return r
  } catch {
    return null
  }
}
export function saveResume(r: Resume) {
  try {
    localStorage.setItem(key(), JSON.stringify(r))
  } catch {
    // 存不了（私密浏览、空间满了）：只是不能接着做
  }
}
export function clearResume() {
  try {
    localStorage.removeItem(key())
  } catch {
    // 同上
  }
}
