// Structured logging utility for Cortex

export type LogLevel = "debug" | "info" | "warn" | "error"

export interface LogContext {
  [key: string]: unknown
}

interface LogEntry {
  timestamp: string
  level: LogLevel
  message: string
  context?: LogContext
  error?: {
    name: string
    message: string
    stack?: string
  }
}

class Logger {
  private isDevelopment = import.meta.env.DEV

  private formatLog(entry: LogEntry): string {
    return JSON.stringify(entry)
  }

  private log(level: LogLevel, message: string, context?: LogContext, error?: Error) {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      context,
    }

    if (error) {
      entry.error = {
        name: error.name,
        message: error.message,
        stack: this.isDevelopment ? error.stack : undefined,
      }
    }

    const formatted = this.formatLog(entry)

    // In development, also log to console for easier debugging
    if (this.isDevelopment) {
      const consoleMethod = level === "error" ? console.error : level === "warn" ? console.warn : console.log
      consoleMethod(`[${level.toUpperCase()}]`, message, context || "", error || "")
    }

    // In production, send to logging service (e.g., Sentry, LogRocket)
    if (!this.isDevelopment && (level === "error" || level === "warn")) {
      this.sendToLoggingService(entry)
    }

    return formatted
  }

  private sendToLoggingService(entry: LogEntry) {
    // Persist to localStorage ring buffer for production debugging
    // This survives page refreshes unlike sessionStorage
    try {
      const key = "cortex_logs"
      const logs: LogEntry[] = JSON.parse(localStorage.getItem(key) || "[]")
      logs.push(entry)
      // Keep last 500 logs as a ring buffer
      while (logs.length > 500) {
        logs.shift()
      }
      localStorage.setItem(key, JSON.stringify(logs))
    } catch {
      // Storage full or unavailable — silently ignore
    }
  }

  debug(message: string, context?: LogContext) {
    if (this.isDevelopment) {
      this.log("debug", message, context)
    }
  }

  info(message: string, context?: LogContext) {
    this.log("info", message, context)
  }

  warn(message: string, context?: LogContext) {
    this.log("warn", message, context)
  }

  error(message: string, error?: Error, context?: LogContext) {
    this.log("error", message, context, error)
  }

  // Specialized logging methods for common operations
  llmRequest(operation: string, provider: string, model: string, context?: LogContext) {
    this.info(`LLM request: ${operation}`, {
      operation,
      provider,
      model,
      ...context,
    })
  }

  llmError(operation: string, error: Error, context?: LogContext) {
    this.error(`LLM error: ${operation}`, error, {
      operation,
      ...context,
    })
  }

  fileOperation(operation: string, path: string, context?: LogContext) {
    this.debug(`File operation: ${operation}`, {
      operation,
      path,
      ...context,
    })
  }

  userAction(action: string, context?: LogContext) {
    this.info(`User action: ${action}`, {
      action,
      ...context,
    })
  }

  performance(operation: string, duration: number, context?: LogContext) {
    this.info(`Performance: ${operation}`, {
      operation,
      duration,
      ...context,
    })
  }

  // Export logs for debugging
  exportLogs(): LogEntry[] {
    try {
      return JSON.parse(localStorage.getItem("cortex_logs") || "[]")
    } catch {
      return []
    }
  }

  clearLogs() {
    localStorage.removeItem("cortex_logs")
  }
}

export const logger = new Logger()

// Error boundary logger
export function logErrorBoundary(error: Error, errorInfo: React.ErrorInfo) {
  logger.error("React error boundary caught error", error, {
    componentStack: errorInfo.componentStack,
  })
}

// Unhandled error logger
if (typeof window !== "undefined") {
  window.addEventListener("error", (event) => {
    logger.error("Unhandled error", event.error, {
      message: event.message,
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
    })
  })

  window.addEventListener("unhandledrejection", (event) => {
    logger.error("Unhandled promise rejection", event.reason instanceof Error ? event.reason : new Error(String(event.reason)), {
      reason: String(event.reason),
    })
  })
}
