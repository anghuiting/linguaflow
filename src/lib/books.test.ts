import { describe, expect, it } from 'vitest'
import { toWordList } from './books'

describe('toWordList', () => {
  it('雅思、托福格式：字的清单和每个字的例句', () => {
    const b = toWordList({ id: 'ielts', name: 'IELTS', words: [{ w: 'case', ex: [{ en: 'Case closed.', zh: '结案了。', from: 'Tatoeba #1' }] }, { w: 'issue' }] })
    expect(b).toEqual({ id: 'ielts', name: 'IELTS', words: ['case', 'issue'], examples: { case: [{ en: 'Case closed.', zh: '结案了。', from: 'Tatoeba #1' }] } })
  })
  it('口语表达格式：text 的清单和每一条的内容', () => {
    const item = { id: 'yolo', text: 'YOLO', kind: 'slang', zh: '人生只有一次', en: 'you only live once', register: 'friends', dialogue: [], similar: [] }
    const b = toWordList({ id: 'expressions', name: 'American Expressions', items: [item] })
    expect(b.words).toEqual(['YOLO'])
    expect(b.expressions?.YOLO).toEqual(item)
    expect(b.examples).toEqual({})
  })
})
