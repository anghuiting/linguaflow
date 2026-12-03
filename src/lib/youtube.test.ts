import { afterEach, describe, expect, it, vi } from 'vitest'
import { isoSeconds, linkProblem, playerError, searchVideos, unplayable, videoIdOf, youtubeError } from './youtube'

const ID = '4i4TqW9LR2Q'

describe('videoIdOf', () => {
  it('youtu.be 带 si 参数', () => {
    expect(videoIdOf('https://youtu.be/4i4TqW9LR2Q?si=bPzGwMnZLci8sHAa')).toEqual({ id: ID })
  })
  it('watch 连结带 list 和 t=90s', () => {
    expect(videoIdOf('https://www.youtube.com/watch?v=4i4TqW9LR2Q&list=PL1&t=90s')).toEqual({ id: ID, t: 90 })
  })
  it('手机版、t=1m30s', () => {
    expect(videoIdOf('https://m.youtube.com/watch?v=4i4TqW9LR2Q&t=1m30s')).toEqual({ id: ID, t: 90 })
  })
  it('前后有空白、没有 https、t=1h2m3s', () => {
    expect(videoIdOf(' youtu.be/4i4TqW9LR2Q?t=1h2m3s ')).toEqual({ id: ID, t: 3723 })
  })
  it('t 是纯数字、start 参数', () => {
    expect(videoIdOf('https://youtu.be/4i4TqW9LR2Q?t=45')).toEqual({ id: ID, t: 45 })
    expect(videoIdOf('https://www.youtube.com/embed/4i4TqW9LR2Q?start=12')).toEqual({ id: ID, t: 12 })
  })
  it('shorts、live、没有 https 的 watch', () => {
    expect(videoIdOf('https://www.youtube.com/shorts/4i4TqW9LR2Q')).toEqual({ id: ID })
    expect(videoIdOf('https://www.youtube.com/live/4i4TqW9LR2Q?feature=share')).toEqual({ id: ID })
    expect(videoIdOf('youtube.com/watch?v=4i4TqW9LR2Q')).toEqual({ id: ID })
  })
  it('一段文字里夹着连结（标题 + 连结）', () => {
    expect(videoIdOf('My morning routine 🌞 https://youtu.be/4i4TqW9LR2Q?si=abc')).toEqual({ id: ID })
    expect(videoIdOf('看这个 youtube.com/watch?v=4i4TqW9LR2Q&t=30 好好笑')).toEqual({ id: ID, t: 30 })
  })
  it('播放清单、别的网站、一般文字、单独的 id 都不是', () => {
    expect(videoIdOf('https://www.youtube.com/playlist?list=PL1')).toBeNull()
    expect(videoIdOf('https://vimeo.com/123')).toBeNull()
    expect(videoIdOf('morning routine vlog')).toBeNull()
    expect(videoIdOf(ID)).toBeNull()
  })
})

describe('linkProblem', () => {
  it('播放清单', () => {
    expect(linkProblem('https://www.youtube.com/playlist?list=PL1')).toMatch(/播放清单/)
  })
  it('频道', () => {
    expect(linkProblem('https://www.youtube.com/@TED')).toMatch(/频道/)
    expect(linkProblem('youtube.com/channel/UC123')).toMatch(/频道/)
  })
  it('YouTube 首页、搜索页', () => {
    expect(linkProblem('https://m.youtube.com/results?search_query=vlog')).toMatch(/不是一支影片/)
  })
  it('文字里夹着播放清单连结', () => {
    expect(linkProblem('my list https://www.youtube.com/playlist?list=PL1')).toMatch(/播放清单/)
  })
  it('影片连结、一般文字、别的网站：没问题（null）', () => {
    expect(linkProblem('https://youtu.be/4i4TqW9LR2Q')).toBeNull()
    expect(linkProblem('morning routine vlog')).toBeNull()
    expect(linkProblem('https://vimeo.com/123')).toBeNull()
  })
})

describe('unplayable', () => {
  it('连结不对、找不到、不让嵌入：播不了；其他错误不算', () => {
    for (const c of [2, 100, 101, 150]) expect(unplayable(c)).toBe(true)
    expect(unplayable(5)).toBe(false)
    expect(unplayable(-1)).toBe(false)
  })
})

describe('isoSeconds', () => {
  it('YouTube 的长度格式', () => {
    expect(isoSeconds('PT16M32S')).toBe(992)
    expect(isoSeconds('PT1H2M3S')).toBe(3723)
    expect(isoSeconds('PT45S')).toBe(45)
    expect(isoSeconds('P0D')).toBe(0)
    expect(isoSeconds('x')).toBe(0)
  })
})

describe('playerError', () => {
  it('播放器的错误代码', () => {
    expect(playerError(2)).toBe('连结好像不对')
    expect(playerError(100)).toBe('找不到这支影片（可能删掉了或不公开）')
    expect(playerError(101)).toBe('这支影片的作者不让在别的网站播放，可以去 YouTube 看')
    expect(playerError(150)).toBe('这支影片的作者不让在别的网站播放，可以去 YouTube 看')
    expect(playerError(5)).toBe('影片播不了（错误 5）')
  })
})

describe('youtubeError', () => {
  it('搜索的错误', () => {
    expect(youtubeError(403, '{"error":{"errors":[{"reason":"quotaExceeded"}]}}')).toBe('今天的搜索次数用完了，可以先贴连结')
    expect(youtubeError(400, 'API key not valid. Please pass a valid API key.')).toBe('钥匙好像不对，去 Me 重新贴一次')
    expect(youtubeError(403, 'YouTube Data API v3 has not been used in project 123')).toBe('这个项目还没启用 YouTube Data API v3')
    expect(youtubeError(403, 'API_KEY_HTTP_REFERRER_BLOCKED')).toBe('这把钥匙不能在这个网址用（要允许 https://anghuiting.github.io/*）')
    expect(youtubeError(0, '')).toBe('没网，连网后再搜索')
    expect(youtubeError(500, 'oops')).toBe('搜索失败（错误 500）')
  })
})

describe('searchVideos', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('解码标题、拿长度、拿掉直播；钥匙放 header 不放网址', async () => {
    const calls: { url: string; key: string | null }[] = []
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push({ url, key: new Headers(init?.headers).get('x-goog-api-key') })
      if (url.includes('/search?'))
        return Response.json({
          items: [
            { id: { videoId: 'aaaaaaaaaaa' }, snippet: { title: 'Sid&#39;s week &amp; more', channelTitle: 'Sid', thumbnails: { medium: { url: 'https://i.ytimg.com/a.jpg' } } } },
            { id: { videoId: 'bbbbbbbbbbb' }, snippet: { title: 'Live now', channelTitle: 'News', thumbnails: { medium: { url: 'https://i.ytimg.com/b.jpg' } } } },
          ],
        })
      return Response.json({ items: [{ id: 'aaaaaaaaaaa', contentDetails: { duration: 'PT16M32S' } }, { id: 'bbbbbbbbbbb', contentDetails: { duration: 'PT0S' } }] })
    })
    expect(await searchVideos('vlog', 'KEY')).toEqual([{ id: 'aaaaaaaaaaa', title: "Sid's week & more", channel: 'Sid', thumb: 'https://i.ytimg.com/a.jpg', seconds: 992 }])
    expect(calls[0].url).toContain('type=video')
    expect(calls[0].url).toContain('videoEmbeddable=true')
    expect(calls[0].url).toContain('relevanceLanguage=en')
    expect(calls.every((c) => !c.url.includes('KEY') && c.key === 'KEY')).toBe(true)
  })
})
