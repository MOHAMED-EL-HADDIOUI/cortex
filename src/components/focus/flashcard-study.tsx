import { useState, useCallback, useMemo, useEffect } from "react"
import { GraduationCap, RotateCcw, CheckCircle2, XCircle, Shuffle, ChevronLeft, ChevronRight, Plus, Trash2, Brain } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface Flashcard {
  id: string
  front: string
  back: string
  mastered: boolean
  lastReviewed: number | null
  reviewCount: number
}

const DEMO_CARDS: Flashcard[] = [
  { id: "fc1", front: "What is RAG?", back: "Retrieval-Augmented Generation — a technique that combines search/retrieval with LLM generation to produce grounded, factual responses.", mastered: false, lastReviewed: null, reviewCount: 0 },
  { id: "fc2", front: "What is a Knowledge Graph?", back: "A structured representation of information using nodes (entities) and edges (relationships) to model how concepts connect.", mastered: false, lastReviewed: null, reviewCount: 0 },
  { id: "fc3", front: "What is TF-IDF?", back: "Term Frequency–Inverse Document Frequency. A statistical measure of how important a word is to a document in a corpus.", mastered: false, lastReviewed: null, reviewCount: 0 },
  { id: "fc4", front: "What is Vector Embedding?", back: "A dense numerical representation of text in high-dimensional space, capturing semantic meaning so that similar concepts are close together.", mastered: false, lastReviewed: null, reviewCount: 0 },
  { id: "fc5", front: "Define 'Semantic Search'", back: "Search that understands the meaning/intent behind a query rather than just matching keywords, typically powered by vector embeddings.", mastered: false, lastReviewed: null, reviewCount: 0 },
]

export function FlashcardStudy() {
  const [cards, setCards] = useState<Flashcard[]>(DEMO_CARDS)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [isCreating, setIsCreating] = useState(false)
  const [newFront, setNewFront] = useState("")
  const [newBack, setNewBack] = useState("")
  const [studyOnly, setStudyOnly] = useState(false)

  const activeCards = useMemo(() =>
    studyOnly ? cards.filter((c) => !c.mastered) : cards,
    [cards, studyOnly]
  )

  const current = activeCards[currentIndex] || null

  const goNext = useCallback(() => {
    setFlipped(false)
    setCurrentIndex((i) => (i + 1) % Math.max(1, activeCards.length))
  }, [activeCards.length])

  const goPrev = useCallback(() => {
    setFlipped(false)
    setCurrentIndex((i) => (i - 1 + activeCards.length) % Math.max(1, activeCards.length))
  }, [activeCards.length])

  const shuffleDeck = useCallback(() => {
    setCards((prev) => [...prev].sort(() => Math.random() - 0.5))
    setCurrentIndex(0)
    setFlipped(false)
  }, [])

  const markMastered = useCallback((id: string) => {
    setCards((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, mastered: !c.mastered, lastReviewed: Date.now(), reviewCount: c.reviewCount + 1 }
          : c
      )
    )
    goNext()
  }, [goNext])

  const markReviewed = useCallback((id: string) => {
    setCards((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, lastReviewed: Date.now(), reviewCount: c.reviewCount + 1 } : c
      )
    )
    goNext()
  }, [goNext])

  const addCard = useCallback(() => {
    if (!newFront.trim() || !newBack.trim()) return
    setCards((prev) => [
      ...prev,
      { id: `fc_${Date.now()}`, front: newFront, back: newBack, mastered: false, lastReviewed: null, reviewCount: 0 },
    ])
    setNewFront("")
    setNewBack("")
    setIsCreating(false)
  }, [newFront, newBack])

  const deleteCard = useCallback((id: string) => {
    setCards((prev) => prev.filter((c) => c.id !== id))
    setCurrentIndex(0)
    setFlipped(false)
  }, [])

  const masteredCount = cards.filter((c) => c.mastered).length
  const progress = cards.length > 0 ? (masteredCount / cards.length) * 100 : 0

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") goNext()
      else if (e.key === "ArrowLeft") goPrev()
      else if (e.key === " " || e.key === "Enter") { e.preventDefault(); setFlipped((f) => !f) }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [goNext, goPrev])

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <GraduationCap className="h-5 w-5 text-primary" />
          Flashcard Study Mode
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Review key concepts from your knowledge base — use arrow keys to navigate, space to flip
        </p>
      </div>

      {/* Progress Bar */}
      <div className="px-4 py-2 border-b">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] text-muted-foreground">{masteredCount} of {cards.length} mastered</span>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1 text-[10px] text-muted-foreground cursor-pointer">
              <input type="checkbox" checked={studyOnly} onChange={(e) => { setStudyOnly(e.target.checked); setCurrentIndex(0) }} className="h-3 w-3" />
              Study unmastered only
            </label>
            <Button size="sm" variant="ghost" className="h-6 text-[10px] px-2" onClick={shuffleDeck}>
              <Shuffle className="h-3 w-3 mr-1" /> Shuffle
            </Button>
            <Button size="sm" variant="ghost" className="h-6 text-[10px] px-2" onClick={() => setIsCreating(true)}>
              <Plus className="h-3 w-3 mr-1" /> Add
            </Button>
          </div>
        </div>
        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
          <div className="h-full bg-gradient-to-r from-primary to-emerald-500 rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {/* Card Area */}
      <div className="flex-1 flex flex-col items-center justify-center p-8">
        {isCreating ? (
          <div className="w-full max-w-md space-y-3">
            <h3 className="font-semibold text-sm flex items-center gap-1.5">
              <Plus className="h-4 w-4 text-primary" /> New Flashcard
            </h3>
            <Input placeholder="Front (question)..." value={newFront} onChange={(e) => setNewFront(e.target.value)} className="text-xs" />
            <textarea
              placeholder="Back (answer)..."
              value={newBack}
              onChange={(e) => setNewBack(e.target.value)}
              className="w-full h-24 rounded-lg border bg-background px-3 py-2 text-xs resize-none focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <div className="flex gap-2">
              <Button size="sm" className="text-xs" onClick={addCard}><Plus className="h-3.5 w-3.5 mr-1" /> Create</Button>
              <Button size="sm" variant="ghost" className="text-xs" onClick={() => setIsCreating(false)}>Cancel</Button>
            </div>
          </div>
        ) : current ? (
          <>
            <div className="text-[10px] text-muted-foreground mb-4">
              Card {currentIndex + 1} of {activeCards.length}
            </div>

            {/* The Card */}
            <button
              onClick={() => setFlipped((f) => !f)}
              className="w-full max-w-lg aspect-[3/2] perspective-1000 group cursor-pointer"
            >
              <div className={`relative w-full h-full transition-transform duration-500 preserve-3d ${flipped ? "[transform:rotateY(180deg)]" : ""}`}>
                {/* Front */}
                <div className="absolute inset-0 backface-hidden rounded-3xl border-2 bg-gradient-to-br from-card to-card/80 shadow-2xl flex flex-col items-center justify-center p-8">
                  <Brain className="h-8 w-8 text-primary/30 mb-4" />
                  <p className="text-lg font-semibold text-center leading-relaxed">{current.front}</p>
                  <p className="text-[10px] text-muted-foreground/50 mt-4">Click or press Space to reveal answer</p>
                </div>
                {/* Back */}
                <div className="absolute inset-0 backface-hidden [transform:rotateY(180deg)] rounded-3xl border-2 border-primary/30 bg-gradient-to-br from-primary/5 to-primary/10 shadow-2xl flex flex-col items-center justify-center p-8">
                  <p className="text-sm text-center leading-relaxed">{current.back}</p>
                </div>
              </div>
            </button>

            {/* Controls */}
            <div className="flex items-center gap-3 mt-6">
              <Button size="sm" variant="outline" onClick={goPrev} className="gap-1">
                <ChevronLeft className="h-4 w-4" /> Prev
              </Button>

              {flipped && (
                <>
                  <Button size="sm" variant="outline" className="gap-1 text-rose-500 border-rose-500/30 hover:bg-rose-500/10" onClick={() => markReviewed(current.id)}>
                    <XCircle className="h-4 w-4" /> Still Learning
                  </Button>
                  <Button size="sm" className="gap-1 bg-emerald-600 hover:bg-emerald-700" onClick={() => markMastered(current.id)}>
                    <CheckCircle2 className="h-4 w-4" /> {current.mastered ? "Unmaster" : "Mastered"}
                  </Button>
                </>
              )}

              <Button size="sm" variant="outline" onClick={goNext} className="gap-1">
                Next <ChevronRight className="h-4 w-4" />
              </Button>

              <Button size="sm" variant="ghost" className="text-muted-foreground ml-2" onClick={() => deleteCard(current.id)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center text-muted-foreground">
            <GraduationCap className="h-12 w-12 mb-3 opacity-20" />
            <p className="text-sm font-medium">All cards mastered! 🎉</p>
            <p className="text-xs mt-1">Add more cards or uncheck "Study unmastered only"</p>
          </div>
        )}
      </div>
    </div>
  )
}
