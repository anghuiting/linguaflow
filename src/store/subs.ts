import { doc, onSnapshot, setDoc } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { mergeLines, subsOf, type Line } from '../lib/transcribe'
import type { Subs } from '../types'
import { col, track } from './core'

// AI 字幕：users/{uid}/subs/{videoId}（只在她自己的资料里）。一支影片一个监听，离开就关
export function useSubs(videoId: string): Subs | null | undefined {
  const [subs, setSubs] = useState<Subs | null | undefined>(undefined)
  useEffect(() => {
    setSubs(undefined)
    // 要 metadata 的变化：手机里没有时，服务器回「也没有」才会再通知一次
    return onSnapshot(
      doc(col('subs'), videoId),
      { includeMetadataChanges: true },
      (s) => setSubs(subsOf(s.data(), s.metadata.fromCache)),
      // 读不到（权限、坏掉）：当作还没有字幕，照样可以听写
      () => setSubs(null),
    )
  }, [videoId])
  return subs
}

// 听写好一段：合进已有的字幕（交界的重复句拿掉），记下这段好了
export function saveSegment(videoId: string, seg: number, add: Line[], prev: Subs | null) {
  const lines = mergeLines(prev?.lines ?? [], add)
  const segs = [...new Set([...(prev?.segs ?? []), seg])].sort((a, b) => a - b)
  track(() => setDoc(doc(col('subs'), videoId), { lines, segs, updatedAt: Date.now() }, { merge: true }))
}
