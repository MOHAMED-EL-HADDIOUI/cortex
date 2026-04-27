import { describe, it, expect } from 'vitest'
import { tokenizeQuery } from '../search'

describe('search utilities', () => {
  describe('tokenizeQuery', () => {
    it('should tokenize English query', () => {
      const result = tokenizeQuery('machine learning algorithms')
      expect(result).toEqual(['machine', 'learning', 'algorithms'])
    })

    it('should remove stop words', () => {
      const result = tokenizeQuery('what is the best approach')
      expect(result).toEqual(['best', 'approach'])
    })

    it('should handle French stop words', () => {
      const result = tokenizeQuery('le document de recherche')
      expect(result).toEqual(['document', 'recherche'])
    })

    it('should deduplicate tokens', () => {
      const result = tokenizeQuery('test test testing')
      expect(result).toEqual(['test', 'testing'])
    })

    it('should handle punctuation', () => {
      const result = tokenizeQuery('hello, world! how are you?')
      expect(result).toEqual(['hello', 'world', 'you'])
    })

    it('should filter out single character tokens', () => {
      const result = tokenizeQuery('a b c test')
      expect(result).toEqual(['test'])
    })

    it('should handle empty query', () => {
      const result = tokenizeQuery('')
      expect(result).toEqual([])
    })
  })
})
