import { afterEach, describe, expect, it, vi } from 'vitest'
import { cachedApi } from './api'

afterEach(() => vi.unstubAllGlobals())

describe('cachedApi', () => {
  it('waits for an async handler of the fresh data before resolving', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([1, 2]), { status: 200 })))
    let done = false
    await cachedApi<number[]>('/x', async (_d, fromCache) => {
      if (fromCache) return
      await new Promise((r) => setTimeout(r, 30))
      done = true
    })
    expect(done).toBe(true)
  })

  it('throws when offline with nothing saved', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network') }))
    await expect(cachedApi('/y', () => {})).rejects.toThrow()
  })
})
