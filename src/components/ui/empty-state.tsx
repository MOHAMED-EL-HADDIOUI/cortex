import { FileQuestion, Search, AlertCircle, Inbox } from "lucide-react"
import { Button } from "@/components/ui/button"

interface EmptyStateProps {
  icon?: React.ReactNode
  title: string
  description: string
  action?: {
    label: string
    onClick: () => void
  }
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
          {icon || <Inbox className="h-8 w-8 text-muted-foreground" aria-hidden="true" />}
        </div>
        <h3 className="mb-2 text-lg font-semibold">{title}</h3>
        <p className="mb-4 text-sm text-muted-foreground max-w-md">
          {description}
        </p>
        {action && (
          <Button onClick={action.onClick}>
            {action.label}
          </Button>
        )}
      </div>
    </div>
  )
}

export function NoFilesEmptyState({ onImport }: { onImport: () => void }) {
  return (
    <EmptyState
      icon={<FileQuestion className="h-8 w-8 text-muted-foreground" aria-hidden="true" />}
      title="No files yet"
      description="Import documents to start building your knowledge base. Supported formats: PDF, DOCX, Markdown, and more."
      action={{
        label: "Import Files",
        onClick: onImport,
      }}
    />
  )
}

export function NoSearchResultsEmptyState() {
  return (
    <EmptyState
      icon={<Search className="h-8 w-8 text-muted-foreground" aria-hidden="true" />}
      title="No results found"
      description="Try different keywords or check your spelling. You can also browse the file tree to explore your knowledge base."
    />
  )
}

export function NoReviewItemsEmptyState() {
  return (
    <EmptyState
      icon={<Inbox className="h-8 w-8 text-muted-foreground" aria-hidden="true" />}
      title="All caught up!"
      description="No items need your review right now. The AI will flag items here when it needs your input during document processing."
    />
  )
}

export function ErrorEmptyState({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <EmptyState
      icon={<AlertCircle className="h-8 w-8 text-destructive" aria-hidden="true" />}
      title="Something went wrong"
      description={error}
      action={onRetry ? {
        label: "Try Again",
        onClick: onRetry,
      } : undefined}
    />
  )
}
