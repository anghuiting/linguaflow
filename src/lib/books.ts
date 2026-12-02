import type { BookId } from '../types'
import type { Example } from './dict'
import type { Expression } from './expressions'
import { DATA_VERSION } from './version'

// 词书：public/books/{id}.json。雅思、托福是 { words: [{ w, ex? }] }（scripts/build-dict.mjs 产生），
// 口语表达是 { items: Expression[] }（自己写的）；读进来都变成同一个样子
export type Book = { id: BookId; name: string; words: string[]; examples: Record<string, Example[]>; expressions?: Record<string, Expression> }

export const BOOK_NAMES: Record<BookId, string> = { expressions: 'American Expressions', ielts: 'IELTS', toefl: 'TOEFL' }

export function toWordList(raw: unknown): Book {
  const r = raw as { id: BookId; name: string; words?: { w: string; ex?: Example[] }[]; items?: Expression[] }
  if (r.items) return { id: r.id, name: r.name, words: r.items.map((x) => x.text), examples: {}, expressions: Object.fromEntries(r.items.map((x) => [x.text, x])) }
  const words = r.words ?? []
  return { id: r.id, name: r.name, words: words.map((x) => x.w), examples: Object.fromEntries(words.filter((x) => x.ex).map((x) => [x.w, x.ex!])) }
}

const cache = new Map<BookId, Promise<Book>>()
export function loadBook(id: BookId): Promise<Book> {
  let p = cache.get(id)
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}books/${id}.json?v=${DATA_VERSION}`)
      .then((r) => {
        if (!r.ok) throw new Error(`book ${id}: ${r.status}`)
        return r.json()
      })
      .then(toWordList)
    p.catch(() => cache.delete(id))
    cache.set(id, p)
  }
  return p
}
