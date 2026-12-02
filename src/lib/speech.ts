import type { Accent } from '../types'

// 朗读用手机自带的声音（免费、没网也能念）；iPhone 可以在 设置 → 辅助使用 → 朗读内容 → 声音 下载更自然的 Premium 声音
export type VoiceLike = { name: string; lang: string; localService?: boolean }

const rank = (v: VoiceLike) => (/premium/i.test(v.name) ? 0 : /enhanced/i.test(v.name) ? 1 : /google/i.test(v.name) ? 2 : 3)

export function pickVoice<V extends VoiceLike>(voices: V[], accent: Accent): V | null {
  const want = accent === 'uk' ? 'en-GB' : 'en-US'
  const lang = (v: VoiceLike) => v.lang.replace('_', '-')
  const exact = voices.filter((v) => lang(v) === want)
  const list = exact.length ? exact : voices.filter((v) => lang(v).startsWith('en'))
  return list.length ? [...list].sort((a, b) => rank(a) - rank(b))[0] : null
}

export function speak(text: string, accent: Accent, rate = 1) {
  if (typeof speechSynthesis === 'undefined') return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = accent === 'uk' ? 'en-GB' : 'en-US'
  u.rate = rate
  const v = pickVoice(speechSynthesis.getVoices(), accent)
  if (v) u.voice = v
  speechSynthesis.speak(u)
}

// 有些手机第一次 getVoices() 是空的，先叫一次让它开始载入
if (typeof speechSynthesis !== 'undefined') speechSynthesis.getVoices()
