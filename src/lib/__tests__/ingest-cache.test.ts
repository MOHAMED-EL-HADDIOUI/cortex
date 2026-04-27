import { describe, it, expect, beforeEach, vi } from 'vitest'
import { checkIngestCache, saveIngestCache } from '../ingest-cache'

// Mock file system operations
vi.mock('@/commands/fs', () => ({
  readFile: vi.fn(),
  writeFile: vi.fn(),
}))

describe('ingest cache', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('checkIngestCache', () => {
    it('should return null for new file', async () => {
      const { readFile } = await import('@/commands/fs')
      vi.mocked(readFile).mockRejectedValue(new Error('File not found'))

      const result = await checkIngestCache('/project', 'test.pdf', 'content')
      expect(result).toBeNull()
    })

    it('should return cached files if content unchanged', async () => {
      const { readFile } = await import('@/commands/fs')
      const cacheData = {
        entries: {
          'test.pdf': {
            hash: 'ed7002b439e9ac845f22357d822bac1444730fbdb6016d3ec9432297b9ec9f73',
            timestamp: Date.now(),
            filesWritten: ['cortex/sources/test.md', 'cortex/entities/entity1.md'],
          },
        },
      }
      vi.mocked(readFile).mockResolvedValue(JSON.stringify(cacheData))

      // Mock crypto.subtle for hash computation
      // Convert hex string to bytes
      const hexString = 'ed7002b439e9ac845f22357d822bac1444730fbdb6016d3ec9432297b9ec9f73'
      const bytes = new Uint8Array(hexString.match(/.{1,2}/g)!.map(byte => parseInt(byte, 16)))
      vi.stubGlobal('crypto', {
        subtle: {
          digest: vi.fn().mockResolvedValue(bytes.buffer),
        },
      })

      const result = await checkIngestCache('/project', 'test.pdf', 'content')
      expect(readFile).toHaveBeenCalled()
      expect(result).toEqual(['cortex/sources/test.md', 'cortex/entities/entity1.md'])

      vi.unstubAllGlobals()
    })
  })

  describe('saveIngestCache', () => {
    it('should save cache with file hash', async () => {
      const { writeFile, readFile } = await import('@/commands/fs')
      vi.mocked(readFile).mockResolvedValue('{}')
      vi.mocked(writeFile).mockResolvedValue(undefined)

      // Mock crypto.subtle
      const mockDigest = new TextEncoder().encode('abcdef123456')
      vi.stubGlobal('crypto', {
        subtle: {
          digest: vi.fn().mockResolvedValue(mockDigest.buffer),
        },
      })

      await saveIngestCache('/project', 'test.pdf', 'content', ['cortex/sources/test.md'])

      expect(writeFile).toHaveBeenCalled()
      const writeCall = vi.mocked(writeFile).mock.calls[0]
      expect(writeCall[0]).toContain('ingest-cache.json')

      vi.unstubAllGlobals()
    })
  })
})
