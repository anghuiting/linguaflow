// 说英文变成文字：浏览器自带的语音转文字（2026-12-03 她的 iPhone 上，Safari 和加到主画面的 App 都可以）。
// 不支援的浏览器不显示麦克风；永远可以打字
type Results = ArrayLike<{ 0: { transcript: string } }>
type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: Results }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecognitionClass = new () => Recognition

const Recognizer = (): RecognitionClass | undefined => {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}
export const canListen = () => !!Recognizer()

// 听到的几段接起来（Chrome 后面几段开头带空白）
export const heardText = (results: Results) =>
  Array.from(results, (r) => r[0].transcript.trim())
    .filter(Boolean)
    .join(' ')

// 接在她已经打的字后面：说一半停了，再按一次接着说
export function appendHeard(before: string, heard: string): string {
  const b = before.trim()
  const h = heard.trim()
  if (!h) return before
  return b ? `${b} ${h}` : h
}

// 出错时给她看的一句；她自己停掉（aborted）不用说
export function listenNote(error: string): string | null {
  if (error === 'aborted') return null
  if (error === 'no-speech') return '没听到声音，按麦克风再说一次'
  if (error === 'not-allowed') return '麦克风被挡住了：iPhone 到 设置 → Safari → 麦克风，改成「询问」或「允许」；电脑按网址左边的图示打开'
  if (error === 'service-not-allowed') return '手机的听写没有开：设置 → 通用 → 键盘 → 启用听写'
  if (error === 'audio-capture') return '找不到麦克风，先打字'
  if (error === 'network') return '语音转文字要连网，现在连不上，先打字'
  return '语音转文字出错了，先打字'
}

// iPhone 说完不一定回报（不叫 onend），stop() 也不一定回报：App 自己算
const SILENCE = 2500 // 这么久没听到新的字就当作说完了
const FIRST = 8000 // 按了一直没说话
const GRACE = 1500 // 叫它停以后，这么久还没回报就当作停了

// 开始听：一边说一边把听到的给 onText；停了（说完、出错、被停掉）叫一次 onEnd，出错时带一句说明。
// 用美式（写好的句子都是美式拼法）。stop：把说到一半的也收进来再结束；abort：不要了，之后什么都不叫
export function listen(onText: (heard: string) => void, onEnd: (note: string | null) => void): { stop: () => void; abort: () => void } | null {
  const R = Recognizer()
  if (!R) return null
  // 外教还在念的话先停，不然麦克风会听到它
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
  const r = new R()
  r.lang = 'en-US'
  r.interimResults = true
  r.continuous = false
  let live = true
  let note: string | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  const finish = () => {
    if (!live) return
    live = false
    clearTimeout(timer)
    onEnd(note)
  }
  const stop = () => {
    if (!live) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      r.abort()
      finish()
    }, GRACE)
    r.stop()
  }
  const wait = (ms: number) => {
    clearTimeout(timer)
    timer = setTimeout(stop, ms)
  }
  r.onresult = (e) => {
    if (!live) return
    onText(heardText(e.results))
    wait(SILENCE)
  }
  r.onerror = (e) => (note = listenNote(e.error))
  r.onend = finish
  try {
    r.start()
  } catch {
    return null
  }
  wait(FIRST)
  return {
    stop,
    abort: () => {
      live = false
      clearTimeout(timer)
      r.abort()
    },
  }
}
