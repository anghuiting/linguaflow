import { afterEach, describe, expect, it, vi } from 'vitest'
import { GeminiError } from './gemini'
import { clipFor, failureAction, isStoppedToday, lineAt, markStoppedToday, mergeLines, nextStep, parseLines, PROMPT, segmentRange, segsToFetch, subsOf, transcribeBody, transcribeSeg } from './transcribe'

describe('segmentRange', () => {
  it('最后一段到影片结尾；长度不知道就整整 3 分钟', () => {
    expect(segmentRange(5, 991)).toEqual([900, 991])
    expect(segmentRange(0, 0)).toEqual([0, 180])
    // 不要超过影片真的长度（991.4 秒的影片最后一段到 991）
    expect(segmentRange(5, 991.4)).toEqual([900, 991])
  })
})

describe('segsToFetch', () => {
  it('在播：从现在这段准备到 6 分钟后', () => {
    expect(segsToFetch(0, 991, [], true)).toEqual([0, 1, 2])
    expect(segsToFetch(0, 991, [0, 1], true)).toEqual([2])
  })
  it('往后跳：从跳到的地方开始，不超过影片结尾', () => {
    expect(segsToFetch(720, 991, [0, 1], true)).toEqual([4, 5])
  })
  it('暂停：只要现在这段', () => {
    expect(segsToFetch(720, 991, [0, 1], false)).toEqual([4])
  })
  it('长度还不知道、影片比一段短', () => {
    expect(segsToFetch(100, 0, [], true)).toEqual([0, 1, 2])
    expect(segsToFetch(100, 150, [], true)).toEqual([0])
  })
})

describe('transcribeBody', () => {
  it('试验过的设定和提示词', () => {
    const b = transcribeBody('abc', 1, 991) as any
    const [video, text] = b.contents[0].parts
    expect(video.file_data.file_uri).toBe('https://www.youtube.com/watch?v=abc')
    expect(video.video_metadata).toEqual({ start_offset: '180s', end_offset: '360s', fps: 0.2 })
    expect(b.generationConfig.mediaResolution).toBe('MEDIA_RESOLUTION_LOW')
    expect(b.generationConfig.responseMimeType).toBe('application/json')
    expect(text.text).toBe(PROMPT)
    expect(PROMPT).toBe(
      'Transcribe every word spoken in English in this part of the video, verbatim (keep filler words like "um", "like", do not fix grammar, do not summarize or skip anything). Split into short lines of at most about 12 words, breaking at natural pauses. For each line give "t": the time the line starts, as MM:SS measured from the beginning of the whole video. If nobody speaks, return an empty list.',
    )
  })
})

describe('parseLines', () => {
  it('MM:SS 和 M:SS 换成秒，去空白', () => {
    expect(parseLines('[{"t":"03:10","text":" Predictable as always. "},{"t":"3:12","text":"Okay"}]', 1)).toEqual([
      { t: 190, text: 'Predictable as always.' },
      { t: 192, text: 'Okay' },
    ])
  })
  it('模型回了从这段开头算的时间：加上这段的开头', () => {
    expect(parseLines('[{"t":"00:05","text":"a"},{"t":"01:10","text":"b"}]', 2)).toEqual([
      { t: 365, text: 'a' },
      { t: 430, text: 'b' },
    ])
  })
  it('跑到这段以外的那行拿掉，其他不加位移', () => {
    expect(parseLines('[{"t":"03:10","text":"a"},{"t":"09:00","text":"stray"}]', 1)).toEqual([{ t: 190, text: 'a' }])
  })
  it('H:MM:SS、数字的 t', () => {
    expect(parseLines('[{"t":"1:02:03","text":"late"}]', 20)).toEqual([{ t: 3723, text: 'late' }])
    expect(parseLines('[{"t":65,"text":"n"}]', 0)).toEqual([{ t: 65, text: 'n' }])
    expect(parseLines('[{"t":"03:10.5","text":"half"},{"t":"200","text":"plain"}]', 1)).toEqual([
      { t: 190.5, text: 'half' },
      { t: 200, text: 'plain' },
    ])
  })
  it('空文字拿掉、没排好的排好、坏掉的 JSON 回空', () => {
    expect(parseLines('[{"t":"0:09","text":"b"},{"t":"0:04","text":"  "},{"t":"0:02","text":"a"}]', 0)).toEqual([
      { t: 2, text: 'a' },
      { t: 9, text: 'b' },
    ])
  })
  it('真的没人说话 → 空的；坏掉的 JSON、全部跑到这段以外 → null（不能当成听写好了）', () => {
    expect(parseLines('[]', 3)).toEqual([])
    expect(parseLines('oops', 0)).toBeNull()
    expect(parseLines('[{"t":"09:00","text":"stray"}]', 1)).toBeNull()
  })
})

describe('mergeLines', () => {
  it('交界的重复句不要（大小写、标点不管，包含也算）', () => {
    const have = [{ t: 178, text: 'so I figured I would just stay here.' }]
    const add = [
      { t: 179, text: 'So I figured I would just stay here' },
      { t: 179.5, text: 'just stay here' },
      { t: 181, text: 'Next' },
    ]
    expect(mergeLines(have, add)).toEqual([...have, { t: 181, text: 'Next' }])
  })
  it('很短的一句（So、Okay）不会因为被长句包含就被当成重复', () => {
    const have = [{ t: 180, text: 'So what do we do now?' }]
    expect(mergeLines(have, [{ t: 181, text: 'So.' }])).toEqual([...have, { t: 181, text: 'So.' }])
  })
  it('只有符号的一行（♪）不会让旁边的句子被当成重复', () => {
    const have = [{ t: 179, text: '♪' }]
    const add = [
      { t: 180, text: 'Hello everyone' },
      { t: 180.5, text: '♪' },
    ]
    expect(mergeLines(have, add)).toEqual([...have, { t: 180, text: 'Hello everyone' }])
  })
  it('合进来以后按时间排', () => {
    expect(mergeLines([{ t: 200, text: 'b' }], [{ t: 10, text: 'a' }])).toEqual([
      { t: 10, text: 'a' },
      { t: 200, text: 'b' },
    ])
  })
})

describe('lineAt', () => {
  const lines = [5, 6, 18].map((t) => ({ t, text: String(t) }))
  it('现在播到哪一行', () => {
    expect(lineAt(lines, 2)).toBe(-1)
    expect(lineAt(lines, 5.5)).toBe(0)
    expect(lineAt(lines, 17.7)).toBe(1)
    expect(lineAt(lines, 17.9)).toBe(2)
  })
})

describe('clipFor', () => {
  const lines = [10, 13, 40].map((t) => ({ t, text: String(t) }))
  it('那一行的原声：前 0.5 秒到下一行，最多 10 秒，最后一行 6 秒', () => {
    expect(clipFor(lines, 0)).toEqual({ sec: 9.5, end: 13.3 })
    expect(clipFor(lines, 1)).toEqual({ sec: 12.5, end: 23 })
    expect(clipFor(lines, 2)).toEqual({ sec: 39.5, end: 46 })
    expect(clipFor([{ t: 0.2, text: 'a' }], 0).sec).toBe(0)
  })
})

describe('nextStep', () => {
  it('七种情况', () => {
    expect(nextStep({ status: 429, message: '今天的免费额度用完了，明天再试' })).toEqual({ stop: 'today', show: 'AI 字幕今天的免费额度用完了，明天会自动恢复。影片照常看。' })
    expect(nextStep({ status: 429, message: '请求太多，等一分钟再试' })).toEqual({ wait: 60_000, show: '请求太多，等一分钟后继续听写' })
    expect(nextStep({ status: 503, message: 'x' })).toEqual({ wait: 30_000, show: 'Google 那边现在太忙，等一下自动再试' })
    expect(nextStep({ status: 0, message: 'x' })).toEqual({ wait: 15_000, show: '没网，连网后继续听写' })
    expect(nextStep({ status: 400, message: '钥匙好像不对，去 Me 重新贴一次' })).toEqual({ stop: 'video', show: '钥匙好像不对，去 Me 重新贴一次' })
    expect(nextStep({ status: 403, message: '翻译失败（错误 403）' })).toEqual({ stop: 'video', show: '这支影片 AI 听不到（可能不是公开影片），先用 YouTube 自己的字幕' })
    expect(nextStep({ status: 500, message: 'x' })).toEqual({ wait: 60_000, show: 'AI 字幕暂时出不来（错误 500），等一下自动再试' })
  })
})

describe('transcribeSeg', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('先用 Flash-Lite，回来的字幕解析好', async () => {
    const asked: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('/models?')) return Response.json({ models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'].map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] })) })
      asked.push(url.match(/models\/([^:]+):/)![1])
      return Response.json({ candidates: [{ content: { parts: [{ text: '[{"t":"03:10","text":"Predictable as always."},{"t":"3:12","text":"Okay"}]' }] } }] })
    })
    expect(await transcribeSeg('test-key-transcribe', 'abc', 1, 991)).toEqual([
      { t: 190, text: 'Predictable as always.' },
      { t: 192, text: 'Okay' },
    ])
    expect(asked).toEqual(['gemini-3.5-flash-lite'])
  })
})

describe('transcribeSeg 拿不到结果', () => {
  afterEach(() => vi.unstubAllGlobals())
  const models = { models: [{ name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] }] }
  function answer(candidate: object) {
    vi.stubGlobal('fetch', async (url: string) => Response.json(url.includes('/models?') ? models : { candidates: [candidate] }))
  }
  it('被挡下（RECITATION、SAFETY）→ 丢错，不当成听写好了', async () => {
    answer({ finishReason: 'RECITATION' })
    const e = await transcribeSeg('test-key-blocked', 'abc', 1, 991).catch((x) => x)
    expect(e).toBeInstanceOf(GeminiError)
    expect(e.status).toBe(500)
  })
  it('回来的不是 JSON → 丢错', async () => {
    answer({ finishReason: 'STOP', content: { parts: [{ text: 'Sorry, I cannot' }] } })
    await expect(transcribeSeg('test-key-garbled', 'abc', 1, 991)).rejects.toBeInstanceOf(GeminiError)
  })
  it('真的没人说话 → 空的一段（会记成听写好了）', async () => {
    answer({ finishReason: 'STOP', content: { parts: [{ text: '[]' }] } })
    expect(await transcribeSeg('test-key-silent', 'abc', 1, 991)).toEqual([])
  })
})

describe('failureAction', () => {
  it('同一段失败 3 次跳过这段；连续失败 6 次这支影片不听写了', () => {
    expect(failureAction(1, 1)).toBe('retry')
    expect(failureAction(2, 2)).toBe('retry')
    expect(failureAction(3, 3)).toBe('skip')
    expect(failureAction(1, 6)).toBe('giveUp')
  })
})

describe('今天的额度用完了', () => {
  it('记下之后今天都算停了，明天就恢复', () => {
    const t = new Date(2026, 11, 3, 10).getTime()
    expect(isStoppedToday(t)).toBe(false)
    markStoppedToday(t)
    expect(isStoppedToday(t + 3600_000)).toBe(true)
    expect(isStoppedToday(t + 86_400_000)).toBe(false)
  })
})


describe('subsOf', () => {
  it('手机里没有、服务器还没回：先等（undefined），不要当成没有字幕去重听', () => {
    expect(subsOf(undefined, true)).toBeUndefined()
  })
  it('服务器说没有：null（可以开始听写）', () => {
    expect(subsOf(undefined, false)).toBeNull()
  })
  it('有字幕（手机里存的也算）', () => {
    const d = { lines: [{ t: 1, text: 'Hi' }], segs: [0], updatedAt: 5 }
    expect(subsOf(d, true)).toEqual(d)
  })
  it('坏掉的文档：当作没有', () => {
    expect(subsOf({ lines: 'x' }, false)).toBeNull()
  })
})
