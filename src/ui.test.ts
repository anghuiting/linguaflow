import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { closesOnKey } from './ui'

// 颜色只能写在 index.css 的 @theme；画面里写死颜色的话，以后换颜色、做深色模式会漏掉
it('tsx 里不写死颜色', () => {
  const files = (function walk(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : d.name.endsWith('.tsx') ? [join(dir, d.name)] : []))
  })(join(__dirname))
  const bad = files.filter((f) => /#[0-9a-fA-F]{3,8}\b/.test(readFileSync(f, 'utf8')))
  expect(bad).toEqual([])
})

it('打中文时按 Esc 取消候选字，不会把面板关掉', () => {
  expect(closesOnKey({ key: 'Escape', isComposing: false, keyCode: 27 })).toBe(true)
  expect(closesOnKey({ key: 'Escape', isComposing: true, keyCode: 27 })).toBe(false)
  expect(closesOnKey({ key: 'Escape', isComposing: false, keyCode: 229 })).toBe(false)
  expect(closesOnKey({ key: 'Enter', isComposing: false, keyCode: 13 })).toBe(false)
})
