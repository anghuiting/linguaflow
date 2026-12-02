// 共用的资料来源：第一个使用者出现时才开始监听，之后一直保持（切换页面不用重新读），登出时 reset。
// 监听出错（例如超过免费额度）会自己停掉：start 收到的 broken() 记下来，下次有使用者时重新开始
export type Shared<T> = { get: () => T | null; subscribe: (listener: () => void) => () => void; reset: () => void }

export function createShared<T>(start: (set: (value: T) => void, broken: () => void) => () => void): Shared<T> {
  let value: T | null = null
  let stop: (() => void) | null = null
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((l) => l())
  return {
    get: () => value,
    subscribe(listener) {
      listeners.add(listener)
      stop ??= start(
        (v) => {
          value = v
          notify()
        },
        () => {
          stop = null
        },
      )
      return () => {
        listeners.delete(listener)
      }
    },
    reset() {
      stop?.()
      stop = null
      value = null
      notify()
    },
  }
}
