// Gemini（免费额度）：她自己的钥匙，只在她的浏览器里用；钥匙放 header，不放网址
const API = 'https://generativelanguage.googleapis.com/v1beta'
export type GeminiModel = { name: string; supportedGenerationMethods?: string[] }

// 免费额度里一般的 Flash（不要 lite、pro、预览版），版本号最大的那个
export function pickModel(models: GeminiModel[]): string | null {
  const ok = models
    .map((m) => ({ id: m.name.replace(/^models\//, ''), m }))
    .filter(({ id, m }) => /^gemini-\d+(\.\d+)*-flash$/.test(id) && (m.supportedGenerationMethods ?? []).includes('generateContent'))
  const ver = (id: string) => id.match(/\d+(\.\d+)*/)![0].split('.').map(Number)
  ok.sort((a, b) => {
    const x = ver(a.id)
    const y = ver(b.id)
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0)
    return 0
  })
  return ok[0]?.id ?? null
}

// 出错时给她看的话（status 0 = 没网）
export function geminiError(status: number, body: string): string {
  // 429 有每分钟和每天两种限制
  if (status === 429) return /PerDay/i.test(body) ? '今天的免费额度用完了，明天再试' : '请求太多，等一分钟再试'
  if ([400, 401, 403].includes(status) && /api key/i.test(body)) return '钥匙好像不对，去 Me 重新贴一次'
  if (status === 0) return '没网，连网后再翻译'
  return `翻译失败（错误 ${status}）`
}

export class GeminiError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message)
  }
}

async function call(path: string, key: string, init?: RequestInit) {
  let r: Response
  try {
    r = await fetch(`${API}/${path}`, { ...init, headers: { 'content-type': 'application/json', 'x-goog-api-key': key, ...init?.headers } })
  } catch {
    throw new GeminiError(geminiError(0, ''), 0)
  }
  const body = await r.text()
  if (!r.ok) throw new GeminiError(geminiError(r.status, body), r.status)
  return JSON.parse(body)
}

export async function listModels(key: string): Promise<GeminiModel[]> {
  return (await call('models?pageSize=200', key)).models ?? []
}

export async function translate(text: string, key: string, model: string): Promise<string> {
  const r = await call(`models/${model}:generateContent`, key, {
    method: 'POST',
    body: JSON.stringify({ contents: [{ parts: [{ text: `把下面的英文翻成自然的简体中文，只回翻译，不要解释：\n\n${text}` }] }] }),
  })
  const out = (r.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('').trim()
  if (!out) throw new GeminiError('翻译失败（没有结果）')
  return out
}
