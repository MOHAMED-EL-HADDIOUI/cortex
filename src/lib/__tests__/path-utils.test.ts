import { describe, it, expect } from 'vitest'
import { normalizePath, getFileName, getRelativePath } from '../path-utils'

describe('path utilities', () => {
  describe('normalizePath', () => {
    it('should convert backslashes to forward slashes', () => {
      expect(normalizePath('C:\\Users\\test\\file.txt')).toBe('C:/Users/test/file.txt')
    })

    it('should handle already normalized paths', () => {
      expect(normalizePath('/home/user/file.txt')).toBe('/home/user/file.txt')
    })

    it('should handle mixed slashes', () => {
      expect(normalizePath('C:\\Users/test\\file.txt')).toBe('C:/Users/test/file.txt')
    })
  })

  describe('getFileName', () => {
    it('should extract filename from Windows path', () => {
      expect(getFileName('C:\\Users\\test\\document.pdf')).toBe('document.pdf')
    })

    it('should extract filename from Unix path', () => {
      expect(getFileName('/home/user/document.pdf')).toBe('document.pdf')
    })

    it('should handle path without directory', () => {
      expect(getFileName('document.pdf')).toBe('document.pdf')
    })
  })

  describe('getRelativePath', () => {
    it('should compute relative path', () => {
      const base = 'C:/project'
      const full = 'C:/project/cortex/entities/test.md'
      expect(getRelativePath(full, base)).toBe('cortex/entities/test.md')
    })

    it('should handle same path', () => {
      const path = 'C:/project'
      expect(getRelativePath(path, path)).toBe(path)
    })
  })
})
