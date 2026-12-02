import { describe, expect, it } from 'vitest'
import { eudicHref } from './eudic'

describe('eudicHref', () => {
  it('把字放进连结（空白编码，撇号保留）', () => {
    expect(eudicHref("wit's end", 'eudic://dict/{w}')).toBe("eudic://dict/wit's%20end")
  })
  it('没有可用的连结格式时回 null（改用分享）', () => {
    expect(eudicHref('hello', null)).toBeNull()
  })
})
