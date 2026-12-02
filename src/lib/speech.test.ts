import { describe, expect, it } from 'vitest'
import { pickVoice } from './speech'

describe('pickVoice', () => {
  const voices = [
    { name: 'Samantha', lang: 'en-US', localService: true },
    { name: 'Ava (Premium)', lang: 'en-US', localService: true },
    { name: 'Daniel', lang: 'en-GB', localService: true },
    { name: 'Google US English', lang: 'en-US', localService: false },
  ]
  it('美式选 Premium 的声音，英式选 en-GB', () => {
    expect(pickVoice(voices, 'us')?.name).toBe('Ava (Premium)')
    expect(pickVoice(voices, 'uk')?.name).toBe('Daniel')
  })
  it('Android 的 en_US 写法也认得；Enhanced 比 Google 优先', () => {
    expect(pickVoice([{ name: 'Google', lang: 'en_US' }, { name: 'Zoe (Enhanced)', lang: 'en_US' }], 'us')?.name).toBe('Zoe (Enhanced)')
  })
  it('没有那个口音时退到任何英文声音，都没有回 null', () => {
    expect(pickVoice([{ name: 'Karen', lang: 'en-AU' }], 'us')?.name).toBe('Karen')
    expect(pickVoice([{ name: 'Ting-Ting', lang: 'zh-CN' }], 'us')).toBeNull()
    expect(pickVoice([], 'uk')).toBeNull()
  })
})
