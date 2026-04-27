import { useState, useCallback } from "react"
import { Table, Plus, Minus, Copy, Download, CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function TableGenerator() {
  const [rows, setRows] = useState(3)
  const [cols, setCols] = useState(3)
  const [data, setData] = useState<string[][]>(() =>
    Array.from({ length: 4 }, () => Array.from({ length: 3 }, () => ""))
  )
  const [copied, setCopied] = useState(false)

  const updateCell = useCallback((row: number, col: number, value: string) => {
    setData((prev) => {
      const next = prev.map((r) => [...r])
      next[row][col] = value
      return next
    })
  }, [])

  const addRow = useCallback(() => {
    setRows((r) => r + 1)
    setData((prev) => [...prev, Array.from({ length: cols }, () => "")])
  }, [cols])

  const removeRow = useCallback(() => {
    if (rows <= 1) return
    setRows((r) => r - 1)
    setData((prev) => prev.slice(0, -1))
  }, [rows])

  const addCol = useCallback(() => {
    setCols((c) => c + 1)
    setData((prev) => prev.map((row) => [...row, ""]))
  }, [])

  const removeCol = useCallback(() => {
    if (cols <= 1) return
    setCols((c) => c - 1)
    setData((prev) => prev.map((row) => row.slice(0, -1)))
  }, [cols])

  const generateMarkdown = useCallback(() => {
    const header = data[0] || []
    const bodyRows = data.slice(1)

    const colWidths = Array.from({ length: cols }, (_, ci) => {
      return Math.max(3, ...data.map((row) => (row[ci] || "").length))
    })

    const pad = (s: string, w: number) => s.padEnd(w, " ")

    const headerLine = "| " + header.map((c, i) => pad(c || `Col ${i + 1}`, colWidths[i])).join(" | ") + " |"
    const separator = "| " + colWidths.map((w) => "-".repeat(w)).join(" | ") + " |"
    const bodyLines = bodyRows.map(
      (row) => "| " + row.map((c, i) => pad(c, colWidths[i])).join(" | ") + " |"
    )

    return [headerLine, separator, ...bodyLines].join("\n")
  }, [data, cols])

  const handleCopy = useCallback(async () => {
    const md = generateMarkdown()
    await navigator.clipboard.writeText(md)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }, [generateMarkdown])

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Table className="h-5 w-5 text-primary" />
          Markdown Table Generator
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Visually build markdown tables — edit cells and copy the result
        </p>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-4 px-4 py-3 border-b">
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Rows:</span>
          <Button size="icon" variant="outline" className="h-6 w-6" onClick={removeRow} disabled={rows <= 1}>
            <Minus className="h-3 w-3" />
          </Button>
          <span className="text-xs font-mono w-6 text-center">{rows}</span>
          <Button size="icon" variant="outline" className="h-6 w-6" onClick={addRow}>
            <Plus className="h-3 w-3" />
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Cols:</span>
          <Button size="icon" variant="outline" className="h-6 w-6" onClick={removeCol} disabled={cols <= 1}>
            <Minus className="h-3 w-3" />
          </Button>
          <span className="text-xs font-mono w-6 text-center">{cols}</span>
          <Button size="icon" variant="outline" className="h-6 w-6" onClick={addCol}>
            <Plus className="h-3 w-3" />
          </Button>
        </div>
        <div className="flex-1" />
        <Button size="sm" className="h-7 text-xs gap-1" onClick={handleCopy}>
          {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied!" : "Copy Markdown"}
        </Button>
      </div>

      <div className="flex-1 overflow-auto p-4">
        {/* Editable Grid */}
        <div className="overflow-x-auto">
          <table className="border-collapse w-full">
            <thead>
              <tr>
                <th className="w-8 text-[9px] text-muted-foreground/40 font-normal p-1" />
                {Array.from({ length: cols }, (_, ci) => (
                  <th key={ci} className="text-[9px] text-muted-foreground/50 font-normal pb-1 px-1">
                    {String.fromCharCode(65 + ci)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row, ri) => (
                <tr key={ri}>
                  <td className="text-[9px] text-muted-foreground/40 pr-2 text-right align-middle">
                    {ri === 0 ? "H" : ri}
                  </td>
                  {row.map((cell, ci) => (
                    <td key={ci} className="p-0.5">
                      <Input
                        value={cell}
                        onChange={(e) => updateCell(ri, ci, e.target.value)}
                        className={`h-8 text-xs px-2 ${
                          ri === 0
                            ? "bg-primary/5 border-primary/20 font-semibold"
                            : "bg-background"
                        }`}
                        placeholder={ri === 0 ? `Header ${ci + 1}` : ""}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Preview */}
        <div className="mt-6">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            Markdown Output
          </h3>
          <pre className="bg-muted/50 border rounded-xl p-4 text-xs font-mono whitespace-pre overflow-x-auto leading-relaxed">
            {generateMarkdown()}
          </pre>
        </div>
      </div>
    </div>
  )
}
