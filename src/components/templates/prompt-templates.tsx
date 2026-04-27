import { useState } from "react"
import { BookTemplate, Plus, Copy, Pencil, Trash2, Search, Star, StarOff, Tag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface PromptTemplate {
  id: string
  title: string
  category: string
  prompt: string
  variables: string[]
  starred: boolean
  usageCount: number
  createdAt: number
}

const DEFAULT_TEMPLATES: PromptTemplate[] = [
  {
    id: "summarize", title: "Summarize Document", category: "Analysis",
    prompt: "Please provide a comprehensive summary of the following document, highlighting:\n1. Key findings and main arguments\n2. Important data points or statistics\n3. Conclusions and recommendations\n\nDocument:\n{{content}}",
    variables: ["content"], starred: true, usageCount: 0, createdAt: Date.now(),
  },
  {
    id: "compare", title: "Compare & Contrast", category: "Analysis",
    prompt: "Compare and contrast the following two items:\n\nItem A: {{item_a}}\nItem B: {{item_b}}\n\nPlease analyze:\n- Similarities\n- Key differences\n- Strengths and weaknesses of each\n- Your recommendation",
    variables: ["item_a", "item_b"], starred: false, usageCount: 0, createdAt: Date.now(),
  },
  {
    id: "explain", title: "Explain Like I'm 5", category: "Learning",
    prompt: "Explain the following concept in simple terms that a 5-year-old could understand. Use analogies and examples:\n\n{{concept}}",
    variables: ["concept"], starred: true, usageCount: 0, createdAt: Date.now(),
  },
  {
    id: "code-review", title: "Code Review", category: "Development",
    prompt: "Please review the following code for:\n1. Bugs or potential issues\n2. Performance improvements\n3. Code style and best practices\n4. Security vulnerabilities\n\n```{{language}}\n{{code}}\n```",
    variables: ["language", "code"], starred: false, usageCount: 0, createdAt: Date.now(),
  },
  {
    id: "brainstorm", title: "Brainstorm Ideas", category: "Creative",
    prompt: "Generate 10 creative and innovative ideas for: {{topic}}\n\nFor each idea, provide:\n- A catchy title\n- A brief description (2-3 sentences)\n- Potential challenges\n- Why it could succeed",
    variables: ["topic"], starred: false, usageCount: 0, createdAt: Date.now(),
  },
  {
    id: "extract-entities", title: "Entity Extraction", category: "Analysis",
    prompt: "Extract all named entities from the following text and categorize them:\n- People\n- Organizations\n- Locations\n- Dates/Times\n- Key Terms/Concepts\n\nText:\n{{text}}",
    variables: ["text"], starred: false, usageCount: 0, createdAt: Date.now(),
  },
  {
    id: "rewrite", title: "Rewrite for Audience", category: "Writing",
    prompt: "Rewrite the following text for a {{audience}} audience. Maintain the core message but adjust tone, complexity, and vocabulary accordingly.\n\nOriginal:\n{{text}}",
    variables: ["audience", "text"], starred: false, usageCount: 0, createdAt: Date.now(),
  },
  {
    id: "action-items", title: "Extract Action Items", category: "Productivity",
    prompt: "Extract all action items, tasks, and to-dos from the following meeting notes or document. For each item, identify:\n- The task\n- Who is responsible (if mentioned)\n- Deadline (if mentioned)\n- Priority (High/Medium/Low)\n\n{{notes}}",
    variables: ["notes"], starred: true, usageCount: 0, createdAt: Date.now(),
  },
  {
    id: "translate", title: "Translate & Localize", category: "Writing",
    prompt: "Translate the following text to {{language}}. Don't just translate literally — localize it for the target audience:\n\n{{text}}",
    variables: ["language", "text"], starred: false, usageCount: 0, createdAt: Date.now(),
  },
  {
    id: "research-plan", title: "Research Plan", category: "Research",
    prompt: "Create a structured research plan for investigating: {{topic}}\n\nInclude:\n1. Research questions (5-7)\n2. Methodology\n3. Key sources to consult\n4. Timeline estimate\n5. Expected deliverables",
    variables: ["topic"], starred: false, usageCount: 0, createdAt: Date.now(),
  },
]

export function PromptTemplates() {
  const [templates, setTemplates] = useState<PromptTemplate[]>(DEFAULT_TEMPLATES)
  const [filter, setFilter] = useState("")
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [newTitle, setNewTitle] = useState("")
  const [newCategory, setNewCategory] = useState("")
  const [newPrompt, setNewPrompt] = useState("")

  const categories = [...new Set(templates.map(t => t.category))]

  const filtered = templates.filter(t => {
    if (filter && !t.title.toLowerCase().includes(filter.toLowerCase()) && !t.prompt.toLowerCase().includes(filter.toLowerCase())) return false
    if (selectedCategory && t.category !== selectedCategory) return false
    return true
  }).sort((a, b) => {
    if (a.starred !== b.starred) return a.starred ? -1 : 1
    return b.usageCount - a.usageCount
  })

  const handleCopy = (template: PromptTemplate) => {
    navigator.clipboard.writeText(template.prompt)
    setTemplates(prev => prev.map(t => t.id === template.id ? { ...t, usageCount: t.usageCount + 1 } : t))
  }

  const handleToggleStar = (id: string) => {
    setTemplates(prev => prev.map(t => t.id === id ? { ...t, starred: !t.starred } : t))
  }

  const handleDelete = (id: string) => {
    setTemplates(prev => prev.filter(t => t.id !== id))
  }

  const handleCreate = () => {
    if (!newTitle || !newPrompt) return
    const variables = (newPrompt.match(/\{\{(\w+)\}\}/g) || []).map(v => v.replace(/\{\{|\}\}/g, ""))
    const template: PromptTemplate = {
      id: crypto.randomUUID(),
      title: newTitle,
      category: newCategory || "Custom",
      prompt: newPrompt,
      variables,
      starred: false,
      usageCount: 0,
      createdAt: Date.now(),
    }
    setTemplates(prev => [template, ...prev])
    setNewTitle("")
    setNewCategory("")
    setNewPrompt("")
    setShowCreateForm(false)
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <BookTemplate className="h-5 w-5 text-primary" />
            Prompt Templates
          </h2>
          <p className="text-xs text-muted-foreground mt-1">{templates.length} templates available</p>
        </div>
        <Button size="sm" className="gap-1" onClick={() => setShowCreateForm(!showCreateForm)}>
          <Plus className="h-3.5 w-3.5" />
          New Template
        </Button>
      </div>

      {/* Create form */}
      {showCreateForm && (
        <div className="border-b p-4 bg-muted/20 space-y-3">
          <Input placeholder="Template title..." value={newTitle} onChange={e => setNewTitle(e.target.value)} />
          <Input placeholder="Category (e.g., Analysis, Writing)..." value={newCategory} onChange={e => setNewCategory(e.target.value)} />
          <textarea
            className="w-full h-32 bg-background border rounded-md p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="Prompt template... Use {{variable}} for dynamic parts"
            value={newPrompt}
            onChange={e => setNewPrompt(e.target.value)}
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={handleCreate}>Create</Button>
            <Button size="sm" variant="ghost" onClick={() => setShowCreateForm(false)}>Cancel</Button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="p-4 flex gap-2 items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search templates..." value={filter} onChange={e => setFilter(e.target.value)} />
        </div>
      </div>

      <div className="px-4 flex gap-1.5 mb-3 flex-wrap">
        <button
          onClick={() => setSelectedCategory(null)}
          className={`px-2.5 py-1 rounded-full text-xs transition-colors ${
            !selectedCategory ? "bg-primary text-primary-foreground" : "bg-muted/50 hover:bg-muted text-muted-foreground"
          }`}
        >
          All
        </button>
        {categories.map(cat => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat === selectedCategory ? null : cat)}
            className={`px-2.5 py-1 rounded-full text-xs transition-colors ${
              selectedCategory === cat ? "bg-primary text-primary-foreground" : "bg-muted/50 hover:bg-muted text-muted-foreground"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Template list */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2">
        {filtered.map(t => (
          <div
            key={t.id}
            className="bg-muted/20 border rounded-xl overflow-hidden hover:border-primary/30 transition-colors"
          >
            <div
              className="p-3 cursor-pointer flex items-center gap-3"
              onClick={() => setExpandedId(expandedId === t.id ? null : t.id)}
            >
              <button onClick={e => { e.stopPropagation(); handleToggleStar(t.id) }} className="text-yellow-400 hover:scale-110 transition-transform">
                {t.starred ? <Star className="h-4 w-4 fill-current" /> : <StarOff className="h-4 w-4" />}
              </button>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm">{t.title}</div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded-full">{t.category}</span>
                  {t.variables.length > 0 && (
                    <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                      <Tag className="h-2.5 w-2.5" />
                      {t.variables.length} var{t.variables.length > 1 ? "s" : ""}
                    </span>
                  )}
                  {t.usageCount > 0 && (
                    <span className="text-[10px] text-muted-foreground">{t.usageCount} uses</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={e => { e.stopPropagation(); handleCopy(t) }} className="p-1.5 rounded hover:bg-accent" title="Copy prompt">
                  <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
                <button onClick={e => { e.stopPropagation(); handleDelete(t.id) }} className="p-1.5 rounded hover:bg-destructive/20" title="Delete">
                  <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </div>
            </div>

            {expandedId === t.id && (
              <div className="border-t p-3 bg-background/50">
                <pre className="text-xs text-muted-foreground whitespace-pre-wrap font-mono leading-relaxed">
                  {t.prompt}
                </pre>
                {t.variables.length > 0 && (
                  <div className="mt-2 flex items-center gap-1.5">
                    <span className="text-[10px] text-muted-foreground">Variables:</span>
                    {t.variables.map(v => (
                      <code key={v} className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded">{`{{${v}}}`}</code>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
