import React, { useState, useEffect } from "react"
import { useCortexStore } from "@/stores/cortex-store"
import { advancedSearch, type SearchFilters, type SearchResult } from "@/lib/advanced-search"
import { saveSearch, loadSavedSearches, type SavedSearch } from "@/lib/saved-searches"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Search, Save, Star, Clock } from "lucide-react"

export function AdvancedSearch() {
  const { project } = useCortexStore()
  const [query, setQuery] = useState("")
  const [filters, setFilters] = useState<SearchFilters>({})
  const [booleanMode, setBooleanMode] = useState(false)
  const [regex, setRegex] = useState(false)
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [wholeWord, setWholeWord] = useState(false)
  const [results, setResults] = useState<SearchResult[]>([])
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([])
  const [isSearching, setIsSearching] = useState(false)

  useEffect(() => {
    if (project) {
      loadSavedSearches(project.path).then(setSavedSearches)
    }
  }, [project])

  const handleSearch = async () => {
    if (!project || !query.trim()) return

    setIsSearching(true)
    try {
      const searchResults = await advancedSearch(project.path, {
        query,
        filters,
        booleanMode,
        regex,
        caseSensitive,
        wholeWord,
        maxResults: 50,
      })
      setResults(searchResults)
    } catch (error) {
      console.error("Search failed:", error)
      alert(`Search failed: ${error.message}`)
    } finally {
      setIsSearching(false)
    }
  }

  const handleSaveSearch = async () => {
    if (!project || !query.trim()) return

    const name = prompt("Enter a name for this search:")
    if (!name) return

    try {
      await saveSearch(project.path, {
        name,
        query,
        filters,
        booleanMode,
        regex,
        caseSensitive,
        wholeWord,
      })

      const updated = await loadSavedSearches(project.path)
      setSavedSearches(updated)
      alert("Search saved successfully!")
    } catch (error) {
      alert(`Failed to save search: ${error.message}`)
    }
  }

  const loadSavedSearch = (search: SavedSearch) => {
    setQuery(search.query)
    setFilters(search.filters || {})
    setBooleanMode(search.booleanMode || false)
    setRegex(search.regex || false)
    setCaseSensitive(search.caseSensitive || false)
    setWholeWord(search.wholeWord || false)
  }

  return (
    <div className="flex h-full">
      {/* Search Panel */}
      <div className="w-1/3 border-r flex flex-col">
        <div className="p-4 border-b">
          <h2 className="text-lg font-semibold mb-4">Advanced Search</h2>

          {/* Search Input */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="search-query">Search Query</Label>
              <Input
                id="search-query"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter search query..."
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              />
            </div>

            {/* Options */}
            <div className="space-y-2">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="boolean-mode"
                  checked={booleanMode}
                  onCheckedChange={(checked) => setBooleanMode(checked as boolean)}
                />
                <Label htmlFor="boolean-mode" className="text-sm">
                  Boolean mode (AND/OR/NOT)
                </Label>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="regex"
                  checked={regex}
                  onCheckedChange={(checked) => setRegex(checked as boolean)}
                />
                <Label htmlFor="regex" className="text-sm">
                  Regular expression
                </Label>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="case-sensitive"
                  checked={caseSensitive}
                  onCheckedChange={(checked) => setCaseSensitive(checked as boolean)}
                />
                <Label htmlFor="case-sensitive" className="text-sm">
                  Case sensitive
                </Label>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="whole-word"
                  checked={wholeWord}
                  onCheckedChange={(checked) => setWholeWord(checked as boolean)}
                />
                <Label htmlFor="whole-word" className="text-sm">
                  Whole word
                </Label>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2">
              <Button
                onClick={handleSearch}
                disabled={isSearching || !query.trim()}
                className="flex-1"
              >
                <Search className="w-4 h-4 mr-2" />
                {isSearching ? "Searching..." : "Search"}
              </Button>
              <Button
                variant="outline"
                onClick={handleSaveSearch}
                disabled={!query.trim()}
              >
                <Save className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Saved Searches */}
        <div className="flex-1 overflow-hidden">
          <div className="p-4 border-b">
            <h3 className="text-sm font-semibold">Saved Searches</h3>
          </div>
          <ScrollArea className="h-full">
            <div className="p-2 space-y-1">
              {savedSearches.map((search) => (
                <div
                  key={search.id}
                  className="p-3 rounded-lg hover:bg-muted cursor-pointer transition-colors"
                  onClick={() => loadSavedSearch(search)}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">
                        {search.name}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {search.query}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-xs text-muted-foreground flex items-center">
                          <Clock className="w-3 h-3 mr-1" />
                          Used {search.useCount} times
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      </div>

      {/* Results Panel */}
      <div className="flex-1 flex flex-col">
        <div className="p-4 border-b">
          <h3 className="text-lg font-semibold">
            Results {results.length > 0 && `(${results.length})`}
          </h3>
        </div>

        <ScrollArea className="flex-1">
          {results.length === 0 ? (
            <div className="flex items-center justify-center h-64 text-muted-foreground">
              {isSearching ? "Searching..." : "No results yet"}
            </div>
          ) : (
            <div className="p-4 space-y-4">
              {results.map((result, index) => (
                <div
                  key={index}
                  className="p-4 border rounded-lg hover:bg-muted/50 cursor-pointer transition-colors"
                >
                  <div className="flex items-start justify-between mb-2">
                    <h4 className="font-medium">{result.title}</h4>
                    <span className="text-xs text-muted-foreground">
                      Score: {result.score}
                    </span>
                  </div>

                  <p className="text-sm text-muted-foreground mb-2">
                    {result.excerpt}
                  </p>

                  {result.highlights.length > 0 && (
                    <div className="space-y-1">
                      {result.highlights.map((highlight, i) => (
                        <div
                          key={i}
                          className="text-xs bg-yellow-100 dark:bg-yellow-900/30 p-2 rounded"
                        >
                          {highlight}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                    <span>{result.type}</span>
                    <span>•</span>
                    <span>{(result.metadata.size / 1024).toFixed(1)} KB</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>
    </div>
  )
}
