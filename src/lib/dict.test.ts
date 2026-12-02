import { describe, expect, it } from 'vitest'
import { findIn, formsOf, lookup, normalize, shardKey, suggest, type Shard } from './dict'

const e = (w: string, frq?: number) => ({ w, zh: [`${w} 的意思`], en: [], tags: [], frq })
const shard: Shard = {
  entries: {
    arrive: e('arrive', 3000),
    left: e('left', 400),
    leave: e('leave', 300),
    receive: e('receive', 1500),
    recite: e('recite', 9000),
    recipe: e('recipe', 6000),
    "wit's end": e("wit's end"),
    'well-known': e('well-known', 5000),
    hello: e('hello', 800),
  },
  forms: { arrived: 'arrive', arriving: 'arrive', arrives: 'arrive', left: 'leave', leaves: 'leave', leaving: 'leave' },
}

describe('normalize', () => {
  it('小写、去掉头尾空白和标点', () => {
    expect(normalize('  Arrived, ')).toBe('arrived')
    expect(normalize('“YOLO”')).toBe('yolo')
  })
  it('弯引号变成直的，中间的空白合成一个', () => {
    expect(normalize('At my   wit’s END!')).toBe("at my wit's end")
  })
  it('连字号和撇号留在字中间', () => {
    expect(normalize('well-known')).toBe('well-known')
    expect(normalize("don't")).toBe("don't")
  })
})

describe('shardKey', () => {
  it('第一个字母分档，其他放 _', () => {
    expect(shardKey('apple')).toBe('a')
    expect(shardKey("'cause")).toBe('_')
    expect(shardKey('3d')).toBe('_')
  })
})

describe('findIn', () => {
  it('只有变形时直接给原形', () => {
    expect(findIn(shard, 'arrived')?.entry.w).toBe('arrive')
    expect(findIn(shard, 'arrived')?.lemma).toBeUndefined()
  })
  it('本身是词、也是别的词的变形时两个都给', () => {
    const f = findIn(shard, 'left')
    expect(f?.entry.w).toBe('left')
    expect(f?.lemma?.w).toBe('leave')
  })
  it('找不到回 null', () => {
    expect(findIn(shard, 'zzz')).toBeNull()
  })
})

describe('suggest', () => {
  it('拼错时建议最接近的，距离超过 2 的不出现', () => {
    expect(suggest(shard, 'recieve')[0]).toBe('receive')
    expect(suggest(shard, 'recieve')).not.toContain('hello')
  })
  it('一样接近时常用的（frq 小的）排前面', () => {
    expect(suggest(shard, 'recipx')).toEqual(['recipe', 'recite'])
  })
})

describe('formsOf', () => {
  it('列出一个原形的所有变形', () => {
    expect(formsOf(shard, 'arrive').sort()).toEqual(['arrived', 'arrives', 'arriving'])
  })
})

describe('lookup', () => {
  const load = async () => shard
  it('找得到', async () => {
    const r = await lookup('Hello', load)
    expect(r.status).toBe('found')
    if (r.status === 'found') expect(r.entry.w).toBe('hello')
  })
  it('找不到时给建议', async () => {
    expect(await lookup('recieve', load)).toEqual({ status: 'missing', suggestions: ['receive', 'recipe', 'recite'] })
  })
  it('没网时（字母档下载失败）回 offline，不会出错', async () => {
    expect(await lookup('Hello', () => Promise.reject(new TypeError('Failed to fetch')))).toEqual({ status: 'offline' })
  })
  it('空白或只有符号时直接回 missing', async () => {
    expect(await lookup(' !! ', load)).toEqual({ status: 'missing', suggestions: [] })
  })
})

describe('lookup 跨字母档（真资料的样子）', () => {
  // went 在 w 档、原形 go 在 g 档；wit's 要拿掉 's 再找
  const shards: Record<string, Shard> = {
    w: { entries: { wit: e('wit', 9000), want: e('want', 300) }, forms: { went: 'go', wits: 'wit' } },
    g: { entries: { go: { ...e('go', 100), x: ['went', 'gone', 'goes', 'going'] } }, forms: {} },
    _: { entries: {}, forms: {} },
  }
  const load = async (k: string) => shards[k] ?? { entries: {}, forms: {} }
  it('变形和原形在不同档：went 找到 go', async () => {
    const r = await lookup('Went', load)
    expect(r.status).toBe('found')
    if (r.status === 'found') expect(r.entry.w).toBe('go')
  })
  it('所有格：wit’s 找到 wit', async () => {
    const r = await lookup('wit’s', load)
    expect(r.status === 'found' && r.entry.w).toBe('wit')
  })
  it('原形那一档读不到（没网）时回 offline', async () => {
    const r = await lookup('went', (k) => (k === 'g' ? Promise.reject(new TypeError('Failed to fetch')) : load(k)))
    expect(r).toEqual({ status: 'offline' })
  })
  it('数字开头的字查 _ 档，找不到是 missing 不是 offline', async () => {
    expect(await lookup('24/7', load)).toEqual({ status: 'missing', suggestions: [] })
  })
})

describe('formsOf 用词条自己带的变形', () => {
  it('原形的变形清单（不同字母档的也在）', () => {
    const s: Shard = { entries: { go: { ...e('go'), x: ['went', 'gone'] } }, forms: { going: 'go' } }
    expect(formsOf(s, 'go').sort()).toEqual(['going', 'gone', 'went'])
  })
})

describe('lookup 缩写', () => {
  it('U.S. 查到 usa（不是 us「我们」）、U.K. 查到 uk', async () => {
    const shards: Record<string, Shard> = { u: { entries: { usa: e('usa', 2000), us: e('us', 50), uk: e('uk', 3000) }, forms: {} } }
    const load = async (k: string) => shards[k] ?? { entries: {}, forms: {} }
    const r = await lookup('U.S.', load)
    expect(r.status === 'found' && r.entry.w).toBe('usa')
    const k = await lookup('U.K.’s', load)
    expect(k.status === 'found' && k.entry.w).toBe('uk')
  })
})
