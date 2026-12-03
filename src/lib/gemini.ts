// Gemini（免费额度）：她自己的钥匙，只在她的浏览器里用；钥匙放 header，不放网址
const API = 'https://generativelanguage.googleapis.com/v1beta'
export type GeminiModel = { name: string; supportedGenerationMethods?: string[] }

// 版本号按数字比（3.10 比 3.9 大），大的在前
const ver = (id: string) => id.match(/\d+(\.\d+)*/)![0].split('.').map(Number)
function byVersion(a: string, b: string) {
  const x = ver(a)
  const y = ver(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0)
  return 0
}
const usable = (models: GeminiModel[], re: RegExp) =>
  models
    .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
    .filter((id) => re.test(id))
    .sort(byVersion)
const FLASH = /^gemini-\d+(\.\d+)*-flash$/
const LITE = /^gemini-\d+(\.\d+)*-flash-lite$/

// 免费额度里一般的 Flash（不要 lite、pro、预览版），版本号最大的那个
export function pickModel(models: GeminiModel[]): string | null {
  return usable(models, FLASH)[0] ?? null
}

// 备用模型的顺序：一般 Flash 在免费版常常太忙（503），所以每个功能都有一串可以换
// lite：听写（Lite 先）；flash：翻译（Flash 先）
export function rankModels(models: GeminiModel[], prefer: 'flash' | 'lite'): string[] {
  const flash = usable(models, FLASH)
  const lite = usable(models, LITE)
  return prefer === 'lite' ? [...lite, ...flash] : [...flash, ...lite]
}

// 出错时给她看的话（status 0 = 没网）
// what：在做什么（翻译 / 听写），放进「没网，连网后再…」「…失败」
const BUSY = 'Google 那边现在太忙，等一下再试'
export function geminiError(status: number, body: string, what = '翻译'): string {
  // 429 有每分钟和每天两种限制
  if (status === 429) return /PerDay/i.test(body) ? '今天的免费额度用完了，明天再试' : '请求太多，等一分钟再试'
  if ([400, 401, 403].includes(status) && /api key/i.test(body)) return '钥匙好像不对，去 Me 重新贴一次'
  if (status === 503) return BUSY
  if (status === 0) return `没网，连网后再${what}`
  return `${what}失败（错误 ${status}）`
}

export class GeminiError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message)
  }
}

// 2 分钟没回应就放弃（网路卡住时不会一直等，后面的事才能继续）
const TIMEOUT = 120_000
async function call(path: string, key: string, init?: RequestInit, timeout = TIMEOUT) {
  let r: Response
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), timeout)
  try {
    r = await fetch(`${API}/${path}`, { ...init, signal: stop.signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': key, ...init?.headers } })
  } catch {
    throw stop.signal.aborted ? new GeminiError(geminiError(504, ''), 504) : new GeminiError(geminiError(0, ''), 0)
  } finally {
    clearTimeout(timer)
  }
  const body = await r.text()
  if (!r.ok) throw new GeminiError(geminiError(r.status, body), r.status)
  return JSON.parse(body)
}

export async function listModels(key: string): Promise<GeminiModel[]> {
  return (await call('models?pageSize=200', key)).models ?? []
}

// 同一把钥匙这次打开 App 只问一次有哪些模型；问失败了不留，下次再问
const modelCache = new Map<string, Promise<GeminiModel[]>>()
export function modelsFor(key: string): Promise<GeminiModel[]> {
  let p = modelCache.get(key)
  if (!p) {
    p = listModels(key)
    p.catch(() => modelCache.delete(key))
    modelCache.set(key, p)
  }
  return p
}

// 回过「太忙」（503）的模型：5 分钟内排到最后，不用每次都先等它说忙（免费版的一般 Flash 常常这样）
const BUSY_FOR = 5 * 60_000
const busyAt = new Map<string, number>()
const isBusy = (model: string) => Date.now() - (busyAt.get(model) ?? -Infinity) < BUSY_FOR
export const forgetBusy = () => busyAt.clear()

// 照顺序试（刚说过忙的排最后）：模型太忙（503）、出错（500）、被 Google 停掉（404）就换下一个；其他错误（钥匙、额度、没网）直接丢
// timeout：等每个模型多久（预设 2 分钟；口语检查等不了那么久）
export async function generate(key: string, models: string[], body: object, timeout = TIMEOUT): Promise<{ json: any; model: string }> {
  for (const model of [...models.filter((m) => !isBusy(m)), ...models.filter(isBusy)]) {
    try {
      return { json: await call(`models/${model}:generateContent`, key, { method: 'POST', body: JSON.stringify(body) }, timeout), model }
    } catch (e) {
      if (!(e instanceof GeminiError) || ![503, 500, 404].includes(e.status)) throw e
      if (e.status === 503) busyAt.set(model, Date.now())
    }
  }
  throw new GeminiError(BUSY, 503)
}

export async function translate(text: string, key: string): Promise<string> {
  const { json: r } = await generate(key, rankModels(await modelsFor(key), 'flash'), {
    contents: [{ parts: [{ text: `把下面的英文翻成自然的简体中文，只回翻译，不要解释：\n\n${text}` }] }],
  })
  const out = (r.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('').trim()
  if (!out) throw new GeminiError('翻译失败（没有结果）')
  return out
}
