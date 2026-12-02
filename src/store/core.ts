import { collection, deleteField, doc, FieldPath, setDoc, type DocumentReference } from 'firebase/firestore'
import { useSyncExternalStore } from 'react'
import { auth, db } from '../firebase'
import { createShared, type Shared } from '../lib/shared'
import { nest, type FieldWrite } from '../lib/sync'

// 资料都在 users/{uid}/ 底下（规则见 firestore.rules）；从 mylife 的 store/core 精简来的
export const uid = () => auth.currentUser!.uid
export const col = (name: string) => collection(db, 'users', uid(), name)
export const meta = (name: string) => doc(db, 'users', uid(), 'meta', name)

// ---------- 同步状态 ----------

export type SyncState = { online: boolean; pending: number; errors: { at: number; message: string }[] }
let sync: SyncState = { online: typeof navigator === 'undefined' || navigator.onLine, pending: 0, errors: [] }
const syncListeners = new Set<() => void>()
const setSync = (p: Partial<SyncState>) => {
  sync = { ...sync, ...p }
  syncListeners.forEach((l) => l())
}
if (typeof window !== 'undefined') {
  addEventListener('online', () => setSync({ online: true }))
  addEventListener('offline', () => setSync({ online: false }))
}

// 出错：记下最近 10 个，也跳出提示
function report(what: string, e: Error) {
  setSync({ errors: [{ at: Date.now(), message: `${what}：${e.message}` }, ...sync.errors].slice(0, 10) })
  alert(`${what}：${e.message}`)
}
export const fail = (e: Error) => report('保存失败', e)
const failRead = (e: Error) => report('读取失败', e)

// 每次写入都经过这里。写入不等服务器确认：没网时先存在本机、画面立刻更新，联网后自动同步
export function track(write: () => Promise<unknown>) {
  let p: Promise<unknown>
  try {
    p = write()
  } catch (e) {
    fail(e as Error)
    return
  }
  setSync({ pending: sync.pending + 1 })
  p.catch(fail).finally(() => setSync({ pending: sync.pending - 1 }))
}

const subscribeSync = (l: () => void) => {
  syncListeners.add(l)
  return () => {
    syncListeners.delete(l)
  }
}
export const useSyncStatus = () => useSyncExternalStore(subscribeSync, () => sync)

// ---------- 共用监听 ----------

const sources: Shared<unknown>[] = []
// 读出错时提示，并让这份监听下次有使用者时重新开始
export function shared<T>(start: (set: (value: T) => void, err: (e: Error) => void) => () => void) {
  const s = createShared<T>((set, broken) =>
    start(set, (e) => {
      failRead(e)
      broken()
    }),
  )
  sources.push(s as Shared<unknown>)
  return s
}
export const useShared = <T>(s: Shared<T>) => useSyncExternalStore(s.subscribe, s.get)

// 登出时关掉全部监听、清空资料
export function authChanged(loggedIn: boolean) {
  if (!loggedIn) {
    for (const s of sources) s.reset()
    setSync({ errors: [] })
  }
}

// ---------- 写入工具 ----------

// 改过的栏位里拿掉的（undefined）换成删除，Firestore 不收 undefined
export const clean = (p: object) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v === undefined ? deleteField() : v]))

// 只写给到的栏位路径（例如 ['words', id]），其他栏位不动
export function writeFields(ref: DocumentReference, writes: FieldWrite[]) {
  track(() => {
    const { data, paths } = nest(writes, deleteField())
    return setDoc(ref, data, { mergeFields: paths.map((p) => new FieldPath(...p)) })
  })
}

// ---------- 下载 ----------

export function download(data: unknown, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  a.download = name
  a.click()
}
