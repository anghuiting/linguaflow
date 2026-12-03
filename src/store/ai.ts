import { onSnapshot } from 'firebase/firestore'
import { DELETE } from '../lib/sync'
import { meta, shared, useShared, writeFields } from './core'

// Gemini 钥匙和用哪个模型：users/{uid}/meta/ai（只有她自己读得到）
export type Ai = { key?: string; model?: string }
const src = shared<Ai>((set, err) => onSnapshot(meta('ai'), (s) => set((s.data() ?? {}) as Ai), err))
export const useAi = () => useShared(src)
export const saveAi = (p: Ai) => writeFields(meta('ai'), [{ path: ['key'], value: p.key ?? DELETE }, { path: ['model'], value: p.model ?? DELETE }])

// YouTube 搜索的钥匙：users/{uid}/meta/youtube（她自己建、自己贴，不进程序代码）
export type Youtube = { key?: string }
const ytSrc = shared<Youtube>((set, err) => onSnapshot(meta('youtube'), (s) => set((s.data() ?? {}) as Youtube), err))
export const useYoutube = () => useShared(ytSrc)
export const saveYoutube = (p: Youtube) => writeFields(meta('youtube'), [{ path: ['key'], value: p.key ?? DELETE }])
