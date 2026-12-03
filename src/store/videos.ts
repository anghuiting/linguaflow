import { deleteDoc, doc, limit, onSnapshot, orderBy, query, setDoc } from 'firebase/firestore'
import type { Video } from '../types'
import { col, shared, track, useShared, writeFields } from './core'

// 看过的影片：users/{uid}/videos/{videoId}，只听最近 30 支（越看越多，不用每次全部读）。没有标题的残缺文档不显示
const src = shared<Video[]>((set, err) =>
  onSnapshot(
    query(col('videos'), orderBy('updatedAt', 'desc'), limit(30)),
    (s) =>
      set(
        s.docs
          .map((d) => ({ ...d.data(), id: d.id }) as Video)
          .filter((v) => typeof v.title === 'string')
          .sort((a, b) => b.updatedAt - a.updatedAt),
      ),
    err,
  ),
)
export const useVideos = () => useShared(src)
const ref = (id: string) => doc(col('videos'), id)
// 打开一支影片、播放器好了时：标题、频道、长度、从哪里开始
export const touchVideo = (v: Omit<Video, 'updatedAt'>) => {
  const { id, ...data } = v
  track(() => setDoc(ref(id), { ...data, updatedAt: Date.now() }, { merge: true }))
}
export const savePos = (id: string, pos: number) =>
  writeFields(ref(id), [
    { path: ['pos'], value: pos },
    { path: ['updatedAt'], value: Date.now() },
  ])
// 播不了的影片（连结不对、删掉了、不让嵌入）：不留在「看过的影片」
export const forgetVideo = (id: string) => track(() => deleteDoc(ref(id)))
