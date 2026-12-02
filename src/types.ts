// 底部导航的五页；me 是从 Home 右上角头像进去的
export type NavPage = 'home' | 'watch' | 'read' | 'speak' | 'words'
export type Page = NavPage | 'me'

export type Accent = 'us' | 'uk'
export type BookId = 'ielts' | 'toefl' | 'expressions'
export type Settings = { dailyGoal: 15 | 20 | 30 | 45; newPerDay: number; accent: Accent; books: BookId[] }
