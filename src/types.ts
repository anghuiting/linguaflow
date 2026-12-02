// 底部导航的五页；me 是从 Home 右上角头像进去的
export type NavPage = 'home' | 'watch' | 'read' | 'speak' | 'words'
export type Page = NavPage | 'me'

export type Accent = 'us' | 'uk'
export type BookId = 'ielts' | 'toefl' | 'expressions'
export type Settings = { dailyGoal: 15 | 20 | 30 | 45; newPerDay: number; accent: Accent; books: BookId[] }

// 间隔复习的状态（规则见 lib/srs）：interval 以天为单位，due 是毫秒时间
export type SrsState = 'new' | 'learning' | 'review' | 'relearning'
export type Srs = { state: SrsState; due: number; interval: number; ease: number; step: number; reps: number; lapses: number; last?: number }
