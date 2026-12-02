import { describe, expect, it } from 'vitest'
import { articleId, cleanParagraphs, cleanUrl, cnnLinks, isVideoUrl, parseRss, SOURCES } from './feeds'

const RSS = `<?xml version="1.0"?><rss><channel><title>BBC</title>
<item><title><![CDATA[Fish &amp; chips: a <b>love</b> story]]></title>
<description><![CDATA[<p>Britain's favourite dish.</p>]]></description>
<link>https://www.bbc.co.uk/news/articles/abc?at_medium=RSS&amp;at_campaign=rss</link>
<pubDate>Wed, 02 Dec 2026 08:00:00 GMT</pubDate></item>
<item><title>Broken date</title><link>https://x.com/a</link><pubDate>not a date</pubDate></item>
</channel></rss>`

describe('parseRss', () => {
  it('取标题、连结、摘要、日期，去掉 CDATA、HTML、实体；日期坏掉的略过', () => {
    expect(parseRss(RSS)).toEqual([
      { title: 'Fish & chips: a love story', url: 'https://www.bbc.co.uk/news/articles/abc?at_medium=RSS&at_campaign=rss', summary: "Britain's favourite dish.", published: Date.parse('Wed, 02 Dec 2026 08:00:00 GMT') },
    ])
  })
})

describe('cnnLinks', () => {
  const now = new Date(2026, 11, 2, 12).getTime()
  const html = `
    <a href="/2026/12/02/business/buffett-letters">a</a>
    <a href="/2026/12/02/business/buffett-letters">dup</a>
    <a href="/2026/11/27/world/old-story">old</a>
    <a href="/2026/12/01/us/video/big-waves">video</a>
    <a href="/2026/12/01/world/live-news/ukraine">live</a>
    <a href="/2026/12/01/style/gallery/photos">gallery</a>
    <a href="/2026/12/01/health/sleep-tips">b</a>`
  it('3 天内的文章，排除影片、直播、图集，补成完整网址、去重', () => {
    expect(cnnLinks(html, now, 3)).toEqual(['https://edition.cnn.com/2026/12/02/business/buffett-letters', 'https://edition.cnn.com/2026/12/01/health/sleep-tips'])
  })
})

describe('cleanUrl / articleId', () => {
  it('拿掉参数和 #，http 改 https', () => {
    expect(cleanUrl('http://www.bbc.co.uk/news/articles/x?at_medium=RSS#top')).toBe('https://www.bbc.co.uk/news/articles/x')
  })
  it('同一篇（参数不同）同一个 id，不同篇不同 id，16 个字', () => {
    const a = articleId('https://www.bbc.co.uk/news/articles/x?at_medium=RSS')
    expect(a).toBe(articleId('http://www.bbc.co.uk/news/articles/x#top'))
    expect(a).not.toBe(articleId('https://www.bbc.co.uk/news/articles/y'))
    expect(a).toMatch(/^[0-9a-f]{16}$/)
  })
})

describe('cleanParagraphs', () => {
  it('只留正文，顺序不变', () => {
    const body1 = 'The central bank kept interest rates unchanged on Tuesday, citing slowing inflation.'
    const body2 = 'Economists had widely expected the decision, which follows two cuts this year.'
    const out = cleanParagraphs([
      '  ' + body1.replace(' ', '   ') + ' ',
      'Short caption',
      'WATCH THE FULL INTERVIEW WITH THE MINISTER TODAY HERE',
      'Sign up for our morning newsletter and get BBC News in your inbox.',
      'Get our free app for breaking news alerts and more updates every day.',
      'Read more: What higher rates mean for your mortgage and savings plans',
      'Watch: The moment the decision was announced in the city centre today',
      'Image source, Getty Images. Image caption, The bank in the city centre',
      'Copyright 2026 BBC. All rights reserved. We are not responsible for this.',
      body2,
      body1,
    ])
    expect(out).toEqual([body1, body2])
  })
})

describe('cleanParagraphs 拿掉网站的提示和重复的标题', () => {
  it("CNN 的「Something isn't loading」、和标题一样的段落", () => {
    const body = 'Warren Buffett, the Oracle of Omaha, died on Tuesday at the age of 96, his company said.'
    const title = 'Warren Buffett, legendary investor and philanthropist, dies at 96 in Omaha'
    expect(cleanParagraphs(["Something isn't loading properly. Please check back later.", title, body], title)).toEqual([body])
  })
})

describe('SOURCES', () => {
  it('BBC、NPR 用 RSS，CNN 用首页', () => {
    expect(SOURCES.bbc.feeds?.length).toBeGreaterThan(0)
    expect(SOURCES.npr.feeds?.[0]).toBe('https://feeds.npr.org/1001/rss.xml')
    expect(SOURCES.cnn.home).toBe('https://edition.cnn.com/')
  })
})

describe('cleanUrl 斜线和 BBC 的两个网域', () => {
  it('结尾的斜线拿掉；bbc.com 和 bbc.co.uk 当成同一个', () => {
    expect(cleanUrl('https://www.npr.org/2026/12/02/x/')).toBe('https://www.npr.org/2026/12/02/x')
    expect(cleanUrl('https://www.bbc.com/news/articles/abc')).toBe('https://www.bbc.co.uk/news/articles/abc')
  })
})

describe('isVideoUrl', () => {
  it('影片页不抓', () => {
    expect(isVideoUrl('https://www.bbc.co.uk/news/videos/c123')).toBe(true)
    expect(isVideoUrl('https://www.bbc.co.uk/news/av/world-1')).toBe(true)
    expect(isVideoUrl('https://edition.cnn.com/2026/12/01/us/video/x')).toBe(true)
    expect(isVideoUrl('https://www.bbc.co.uk/news/articles/abc')).toBe(false)
  })
})

describe('cleanParagraphs 记者署名和更新说明', () => {
  it('contributed to this report / headline and story have been updated 拿掉', () => {
    const body = 'The storm brought heavy rain to the coast and closed several roads on Tuesday.'
    expect(
      cleanParagraphs([body, "CNN's Jane Doe and John Smith contributed to this report.", 'This headline and story have been updated with additional developments.', "NPR's Ayesha Rascoe contributed to this article."]),
    ).toEqual([body])
  })
})
