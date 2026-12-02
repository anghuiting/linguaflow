import { onSnapshot } from 'firebase/firestore'
import { DELETE } from '../lib/sync'
import { meta, shared, useShared, writeFields } from './core'

// Gemini 钥匙和用哪个模型：users/{uid}/meta/ai（只有她自己读得到）
export type Ai = { key?: string; model?: string }
const src = shared<Ai>((set, err) => onSnapshot(meta('ai'), (s) => set((s.data() ?? {}) as Ai), err))
export const useAi = () => useShared(src)
export const saveAi = (p: Ai) => writeFields(meta('ai'), [{ path: ['key'], value: p.key ?? DELETE }, { path: ['model'], value: p.model ?? DELETE }])
