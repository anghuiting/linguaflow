import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appendHeard, heardText, listen, listenNote } from './listen'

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

// 假的语音转文字：像 iPhone 一样，说完不会自己停（不叫 onend），stop() 也不一定回报
class FakeRec {
  static last: FakeRec
  static endsOnStop = false
  lang = ''
  interimResults = false
  continuous = false
  onresult: ((e: { results: { 0: { transcript: string } }[] }) => void) | null = null
  onerror: ((e: { error: string }) => void) | null = null
  onend: (() => void) | null = null
  stopped = false
  aborted = false
  constructor() {
    FakeRec.last = this
  }
  start() {}
  stop() {
    this.stopped = true
    if (FakeRec.endsOnStop) this.onend?.()
  }
  abort() {
    this.aborted = true
  }
  say(t: string) {
    this.onresult?.({ results: [{ 0: { transcript: t } }] })
  }
}

describe('listen', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    FakeRec.endsOnStop = false
    vi.stubGlobal('window', { webkitSpeechRecognition: FakeRec })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('手机说完不回报：2.5 秒没听到新的字就停，再 1.5 秒还没回报就当作停了', () => {
    const heard: string[] = []
    const ends: (string | null)[] = []
    listen((t) => heard.push(t), (n) => ends.push(n))
    FakeRec.last.say('I only have')
    vi.advanceTimersByTime(2000)
    FakeRec.last.say('I only have a carry-on')
    vi.advanceTimersByTime(2400)
    expect(FakeRec.last.stopped).toBe(false)
    vi.advanceTimersByTime(200)
    expect(FakeRec.last.stopped).toBe(true)
    expect(ends).toEqual([])
    vi.advanceTimersByTime(1500)
    expect(ends).toEqual([null])
    expect(heard).toEqual(['I only have', 'I only have a carry-on'])
    // 停了以后再来的字不要
    FakeRec.last.say('late')
    expect(heard).toHaveLength(2)
  })

  it('一直没说话：8 秒后停', () => {
    const ends: (string | null)[] = []
    listen(() => {}, (n) => ends.push(n))
    vi.advanceTimersByTime(7900)
    expect(FakeRec.last.stopped).toBe(false)
    vi.advanceTimersByTime(100 + 1500)
    expect(ends).toEqual([null])
  })

  it('她按停：手机有回报就马上结束，没回报 1.5 秒后结束；只结束一次', () => {
    FakeRec.endsOnStop = true
    const ends: (string | null)[] = []
    listen(() => {}, (n) => ends.push(n))!.stop()
    expect(ends).toEqual([null])
    FakeRec.endsOnStop = false
    const m = listen(() => {}, (n) => ends.push(n))!
    m.stop()
    expect(ends).toHaveLength(1)
    vi.advanceTimersByTime(1500)
    expect(ends).toHaveLength(2)
    FakeRec.last.onend?.()
    expect(ends).toHaveLength(2)
  })

  it('abort：不再叫 onText、onEnd，计时器也不会再停它', () => {
    const heard: string[] = []
    const ends: (string | null)[] = []
    listen((t) => heard.push(t), (n) => ends.push(n))!.abort()
    FakeRec.last.say('hello')
    FakeRec.last.onend?.()
    vi.advanceTimersByTime(20_000)
    expect(heard).toEqual([])
    expect(ends).toEqual([])
    expect(FakeRec.last.aborted).toBe(true)
  })

  it('出错：带一句说明结束', () => {
    const ends: (string | null)[] = []
    listen(() => {}, (n) => ends.push(n))
    FakeRec.last.onerror?.({ error: 'not-allowed' })
    FakeRec.last.onend?.()
    expect(ends[0]).toMatch('麦克风')
  })
})
