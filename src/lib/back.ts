// 手机返回键：每个打开的面板、进入的模块占浏览器历史的一层。
// 不在打开 / 关掉的当下直接改历史：同一刻可能一个关一个开（看日记 → 编辑），所以等这一刻结束再一次对齐。
// 每层历史的 state 记着深度 { linguaflow: n }，按返回后看停在哪一层，比它高的面板都请它关掉；不肯关的（还没存的内容按了取消）补回历史
type History = { state: unknown; pushState: (state: unknown, unused: string) => void; replaceState: (state: unknown, unused: string) => void; go: (delta: number) => void }

export function createBackStack(history: History, schedule: (f: () => void) => void = queueMicrotask) {
  const stack: { onBack: () => void }[] = []
  let going = false // 自己调了 history.go，等它的 popstate
  let queued = false
  const depth = () => (history.state as { linguaflow?: number } | null)?.linguaflow ?? 0

  // 让历史的层数等于打开的层数
  function sync() {
    queued = false
    if (going) return
    const have = depth()
    const want = stack.length
    for (let d = have + 1; d <= want; d++) history.pushState({ linguaflow: d }, '')
    if (want < have) {
      going = true
      history.go(want - have)
    }
  }
  const later = () => {
    if (!queued) {
      queued = true
      schedule(sync)
    }
  }

  return {
    // 开 App 时：重新整理前留下的那层算作第 0 层
    start: () => history.replaceState({ linguaflow: 0 }, ''),
    // 打开一层；返回 release，关掉时调用（不管是按返回还是按按钮关的）
    push(onBack: () => void) {
      const entry = { onBack }
      stack.push(entry)
      later()
      return () => {
        const i = stack.indexOf(entry)
        if (i < 0) return
        stack.splice(i, 1)
        later()
      }
    },
    // 浏览器的 popstate
    pop() {
      if (going) {
        going = false
        sync()
        return
      }
      // 停在第 d 层：比它高的从上往下请它关掉（关掉的会自己 release）
      const d = depth()
      for (let i = stack.length - 1; i >= d; i--) stack[i]?.onBack()
      sync()
    },
    get size() {
      return stack.length
    },
  }
}
