import { expect, it } from 'vitest'

it('App 模组载入不出错', async () => {
  const { SCHEMA_VERSION } = await import('./lib/version')
  expect(SCHEMA_VERSION).toBe(1)
})
