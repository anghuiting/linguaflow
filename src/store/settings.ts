import { onSnapshot } from 'firebase/firestore'
import { DEFAULT_SETTINGS, withDefaults } from '../lib/settings'
import { DELETE } from '../lib/sync'
import type { Settings } from '../types'
import { meta, shared, useShared, writeFields } from './core'

// 设定存在 users/{uid}/meta/settings；读回来先补上预设值
const src = shared<Settings>((set, err) => onSnapshot(meta('settings'), (s) => set(withDefaults(s.data())), err))

// 资料还没到时用预设值（画面不用等）
export const useSettings = (): Settings => useShared(src) ?? DEFAULT_SETTINGS

// 只写给到的栏位；给 undefined 的栏位删掉（例如清空称呼，回到预设的）
export const saveSettings = (p: Partial<Settings>) => writeFields(meta('settings'), Object.entries(p).map(([k, v]) => ({ path: [k], value: v === undefined ? DELETE : v })))

// 设定真的读到了没有（复习要照她的设定从词书拿新词，不能先用预设值）
export const useSettingsReady = () => useShared(src) !== null
