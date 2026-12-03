import { UNIT1 } from './unit1'

// 口语闯关的内容：全部自己写（美式英文、A2～B1），写在程序代码里，没网也能打。格式规则见 levels.test.ts
// pattern：这题要练的句型（past 过去式、if 假设、any 不限）
export type Pattern = 'past' | 'if' | 'any'
// traps：选择题的错误选项，我们写的、容易混的（像但不能也算对：不放同义词，也不放这个词本来就有的其他意思）
export type LevelWord = { text: string; zh: string; examples: { en: string; zh: string }[]; traps?: { zh: string[]; en: string[] } }
export type Question = { en: string; zh: string; pattern: Pattern; answers: string[] }
// n：单元里第几关（Boss 是最后一个）；scene：预习页顶上的一行中文情境
export type Level = { id: string; unit: number; n: number; boss?: true; title: string; zh: string; scene: string; words: LevelWord[]; questions: Question[] }
export type Unit = { n: number; title: string; zh: string; levels: Level[] }

// 4 个单元；Unit 2～4 的关卡 4-2 才写
export const UNITS: Unit[] = [
  { n: 1, title: 'Travel', zh: '旅行', levels: UNIT1 },
  { n: 2, title: 'City Life', zh: '城市生活', levels: [] },
  { n: 3, title: 'Social Life', zh: '社交', levels: [] },
  { n: 4, title: 'Living Abroad', zh: '海外生活', levels: [] },
]

export const LEVELS: Level[] = UNITS.flatMap((u) => u.levels)
export const levelById = (id: string) => LEVELS.find((l) => l.id === id)
