// YouTube 官方 IFrame Player API 的包装（只在浏览器里用）。型别只写用得到的那几个，不加套件
export type YTPlayer = {
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number // 1 播放中、2 暂停、0 结束
  seekTo(s: number, allowSeekAhead: boolean): void
  playVideo(): void
  pauseVideo(): void
  setPlaybackRate(r: number): void
  getVideoData(): { title?: string; author?: string }
  loadVideoById(o: { videoId: string; startSeconds?: number; endSeconds?: number }): void
  cueVideoById(o: { videoId: string; startSeconds?: number; endSeconds?: number }): void
  loadModule(m: string): void
  unloadModule(m: string): void
  setOption(m: string, k: string, v: unknown): void
  destroy(): void
}
type YTNamespace = { Player: new (el: HTMLElement, o: object) => YTPlayer }
declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

// 插一次 https://www.youtube.com/iframe_api，之后共用；载入失败（没网）下次再插
let api: Promise<void> | null = null
export function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve()
  api ??= new Promise<void>((ok, fail) => {
    const prev = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      prev?.()
      ok()
    }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.onerror = () => {
      api = null
      s.remove()
      fail(new Error('YouTube 播放器载入失败'))
    }
    document.head.append(s)
  })
  return api
}

// 在 host 里面建一个播放器（自己 append 一个 div 给 YouTube 换成 iframe，React 不管那个 div）。播放器好了才 resolve
// captions：要不要叫 YouTube 打开英文字幕（有 AI 字幕时不叫，见设计文件 6.6）
export async function createPlayer(host: HTMLElement, o: { videoId: string; start?: number; captions: boolean; onState?: (s: number) => void; onError?: (code: number) => void }): Promise<YTPlayer> {
  await loadYouTubeApi()
  const el = document.createElement('div')
  host.append(el)
  return new Promise((ok) => {
    const p: YTPlayer = new window.YT!.Player(el, {
      videoId: o.videoId,
      width: '100%',
      height: '100%',
      playerVars: { playsinline: 1, rel: 0, cc_lang_pref: 'en', ...(o.start ? { start: Math.floor(o.start) } : {}), ...(o.captions ? { cc_load_policy: 1 } : {}) },
      events: {
        onReady: () => ok(p),
        onStateChange: (e: { data: number }) => o.onState?.(e.data),
        onError: (e: { data: number }) => o.onError?.(e.data),
      },
    })
  })
}

// 关 / 开 YouTube 自己的字幕：播放器没有正式的开关，iPhone 上不一定关得掉（2026-12-03 试验）→ 画面上另外提示按 CC
export function hideCaptions(p: YTPlayer) {
  try {
    p.unloadModule('captions')
    p.setOption('captions', 'track', {})
  } catch {
    // 关不掉就算了
  }
}
export function showCaptions(p: YTPlayer) {
  try {
    p.loadModule('captions')
    p.setOption('captions', 'track', { languageCode: 'en' })
  } catch {
    // 开不了就算了
  }
}
