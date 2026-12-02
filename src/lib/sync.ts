// 写入规则（从 mylife 抄来的一部分）：只写改过的栏位

type Doc = Record<string, unknown>

export const DELETE = Symbol('delete')
// 一份文档里要写的栏位：path 是栏位路径，value 为 DELETE 时删掉那个栏位
export type FieldWrite = { path: string[]; value: unknown }

// 两个值一样吗（物件、阵列逐层比，不管栏位顺序）
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  return Object.keys(x).length === Object.keys(y).length && Object.keys(x).every((k) => sameValue(x[k], y[k]))
}

// 改过的最上层栏位 → 新的值（拿掉的栏位是 undefined，写的时候换成删除）；不管栏位顺序
export function changes<T extends object>(prev: T, next: T): Partial<T> {
  const a = prev as Doc
  const b = next as Doc
  const out: Doc = {}
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!sameValue(a[k], b[k])) out[k] = b[k]
  return out as Partial<T>
}

// 每条一份的：有 deletedAt 的是删掉的（在回收站里）；没有 createdAt 的是残缺的
// （另一台设备离线改了已经删掉的东西，只写回了改的栏位），也不显示
export const live = <T extends object>(list: T[]) => list.filter((x) => !(x as { deletedAt?: number }).deletedAt && (x as { createdAt?: number }).createdAt)

// 改每条一份的：有 prev 只留改过的栏位，没有就是全部栏位（都不含 id，也不碰 deletedAt）；拿掉的栏位是 undefined
export function editFields<T extends { id: string }>(item: T, prev?: T): Doc {
  const { id: _, ...data } = item
  if (!prev) return data
  const ch = changes(prev, item) as Doc
  delete ch.id
  return ch
}

// 栏位路径 → 嵌套的资料和路径清单（mergeFields 用）；DELETE 换成 del（Firestore 的 deleteField()）
export function nest(writes: FieldWrite[], del: unknown) {
  const data: Doc = {}
  for (const { path, value } of writes) {
    let o = data
    for (const k of path.slice(0, -1)) o = (o[k] ??= {}) as Doc
    o[path[path.length - 1]] = value === DELETE ? del : value
  }
  return { data, paths: writes.map((w) => w.path) }
}
