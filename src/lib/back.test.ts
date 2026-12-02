import { describe, expect, it } from 'vitest'
import { createBackStack } from './back'

// 像真的浏览器：go() 是之后才发生（目标在调用时就定了），每次换层发一次 popstate；按返回键 = 往回一层再发 popstate
function setup() {
  const entries: unknown[] = [null]
  let at = 0
  const later: (() => void)[] = []
  const ops: string[] = []
  const history = {
    get state() {
      return entries[at]
    },
    pushState(s: unknown) {
      entries.splice(at + 1)
      entries.push(s)
      at++
      ops.push('push')
    },
    replaceState(s: unknown) {
      entries[at] = s
    },
    go(n: number) {
      ops.push(`go(${n})`)
      const target = Math.max(0, at + n)
      later.push(() => {
        at = target
        s.pop()
      })
    },
  }
  const s = createBackStack(history, (f) => later.push(f))
  const flush = () => {
    while (later.length) later.shift()!()
  }
  const backKey = () => {
    if (at === 0) return 'left' // 离开 App
    at--
    s.pop()
    flush()
    return 'stayed'
  }
  return { s, flush, backKey, ops, depth: () => at }
}

// 模拟 React：onBack 关掉面板时，面板卸载并 release
function sheet(s: ReturnType<typeof setup>['s'], name: string, closed: string[], closes = true) {
  const release = s.push(() => {
    if (!closes) return
    closed.push(name)
    release()
  })
  return release
}

describe('createBackStack', () => {
  it('按返回先关最上面的面板，再回首页，最后才离开', () => {
    const { s, flush, backKey } = setup()
    const closed: string[] = []
    sheet(s, 'page', closed)
    sheet(s, 'sheet', closed)
    flush()
    expect(backKey()).toBe('stayed')
    expect(closed).toEqual(['sheet'])
    expect(backKey()).toBe('stayed')
    expect(closed).toEqual(['sheet', 'page'])
    expect(backKey()).toBe('left')
  })

  it('同一刻一个面板关、一个面板开（看日记 → 编辑）：历史不动，层数还是对的', () => {
    const { s, flush, backKey, ops, depth } = setup()
    const closed: string[] = []
    const view = sheet(s, 'view', closed)
    flush()
    view()
    sheet(s, 'edit', closed)
    flush()
    expect(ops).toEqual(['push'])
    expect(depth()).toBe(1)
    backKey()
    expect(closed).toEqual(['edit'])
    expect(backKey()).toBe('left')
  })

  it('同一刻关掉两层（切换菜单 → 首页）：只退一次，退两层', () => {
    const { s, flush, ops, depth } = setup()
    const closed: string[] = []
    const page = sheet(s, 'page', closed)
    const menu = sheet(s, 'menu', closed)
    flush()
    menu()
    page()
    flush()
    expect(ops).toEqual(['push', 'push', 'go(-2)'])
    expect(depth()).toBe(0)
  })

  it('开发模式的「装上、拆掉、再装上」只加一层', () => {
    const { s, flush, ops } = setup()
    const closed: string[] = []
    sheet(s, 'a', closed)()
    sheet(s, 'a', closed)
    flush()
    expect(ops).toEqual(['push'])
  })

  it('按返回但面板没关（还没存的内容按了取消）：补回那一层，下次按返回还会问', () => {
    const { s, flush, backKey, depth } = setup()
    const closed: string[] = []
    sheet(s, 'page', closed)
    sheet(s, 'draft', closed, false)
    flush()
    backKey()
    expect(closed).toEqual([])
    expect(depth()).toBe(2)
    backKey()
    expect(depth()).toBe(2)
    expect(s.size).toBe(2)
  })

  it('用按钮关掉以后，按返回关的是下面那层', () => {
    const { s, flush, backKey } = setup()
    const closed: string[] = []
    sheet(s, 'page', closed)
    const top = sheet(s, 'sheet', closed)
    flush()
    top()
    flush()
    backKey()
    expect(closed).toEqual(['page'])
  })
})
