import { describe, expect, it } from 'vitest'
import { appendHeard, heardText, listenNote } from './listen'

describe('appendHeard', () => {
  it('接在她已经打的字后面，中间一个空白', () => {
    expect(appendHeard('I went to', 'the airport')).toBe('I went to the airport')
    expect(appendHeard('I went to  ', ' the airport ')).toBe('I went to the airport')
  })
  it('框是空的就只放听到的；没听到就不动', () => {
    expect(appendHeard('', 'Hello there')).toBe('Hello there')
    expect(appendHeard('  ', 'Hello there')).toBe('Hello there')
    expect(appendHeard('I went', '')).toBe('I went')
  })
})

describe('heardText', () => {
  const r = (t: string) => ({ 0: { transcript: t } })
  it('几段接起来（Chrome 后面几段开头有空白）', () => {
    expect(heardText([r('I would'), r(' call a taxi')])).toBe('I would call a taxi')
    expect(heardText([r('Just a carry-on')])).toBe('Just a carry-on')
    expect(heardText([])).toBe('')
  })
})

describe('listenNote', () => {
  it('自己停掉的不说话；常见的错误说中文', () => {
    expect(listenNote('aborted')).toBeNull()
    expect(listenNote('no-speech')).toMatch('没听到')
    expect(listenNote('not-allowed')).toMatch('麦克风')
    expect(listenNote('service-not-allowed')).toMatch('听写')
    expect(listenNote('network')).toMatch('连网')
    expect(listenNote('something-new')).toMatch('先打字')
  })
})
