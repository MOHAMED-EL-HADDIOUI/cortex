-- Cortex pages metadata and content
CREATE TABLE IF NOT EXISTS cortex_pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    path TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    type TEXT NOT NULL,
    content TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    sources TEXT,
    tags TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    word_count INTEGER DEFAULT 0,
    token_count INTEGER DEFAULT 0
);

-- Full-text search index (FTS5)
CREATE VIRTUAL TABLE IF NOT EXISTS cortex_pages_fts USING fts5(
    title, content, tags,
    content='cortex_pages',
    content_rowid='id'
);

-- Triggers to keep FTS in sync
CREATE TRIGGER IF NOT EXISTS cortex_pages_ai AFTER INSERT ON cortex_pages BEGIN
    INSERT INTO cortex_pages_fts(rowid, title, content, tags)
    VALUES (new.id, new.title, new.content, new.tags);
END;

CREATE TRIGGER IF NOT EXISTS cortex_pages_ad AFTER DELETE ON cortex_pages BEGIN
    DELETE FROM cortex_pages_fts WHERE rowid = old.id;
END;

CREATE TRIGGER IF NOT EXISTS cortex_pages_au AFTER UPDATE ON cortex_pages BEGIN
    UPDATE cortex_pages_fts
    SET title = new.title, content = new.content, tags = new.tags
    WHERE rowid = new.id;
END;

-- Cortex links (graph edges)
CREATE TABLE IF NOT EXISTS cortex_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_page_id INTEGER NOT NULL,
    target_page_id INTEGER NOT NULL,
    link_text TEXT,
    context TEXT,
    FOREIGN KEY (source_page_id) REFERENCES cortex_pages(id) ON DELETE CASCADE,
    FOREIGN KEY (target_page_id) REFERENCES cortex_pages(id) ON DELETE CASCADE,
    UNIQUE(source_page_id, target_page_id)
);

CREATE INDEX IF NOT EXISTS idx_cortex_links_source ON cortex_links(source_page_id);
CREATE INDEX IF NOT EXISTS idx_cortex_links_target ON cortex_links(target_page_id);

-- Chat conversations
CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    message_count INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    thinking TEXT,
    cited_pages TEXT,
    token_count INTEGER DEFAULT 0,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id);

-- Review queue
CREATE TABLE IF NOT EXISTS review_items (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    source_file TEXT,
    search_queries TEXT,
    status TEXT DEFAULT 'pending',
    created_at INTEGER NOT NULL,
    completed_at INTEGER
);

-- Activity log
CREATE TABLE IF NOT EXISTS activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    status TEXT NOT NULL,
    file_path TEXT,
    message TEXT,
    progress REAL DEFAULT 0.0,
    started_at INTEGER NOT NULL,
    completed_at INTEGER
);

-- Token usage tracking
CREATE TABLE IF NOT EXISTS usage_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    operation TEXT NOT NULL,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    cost_usd REAL NOT NULL,
    file_path TEXT,
    timestamp INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_usage_timestamp ON usage_records(timestamp);
CREATE INDEX IF NOT EXISTS idx_usage_operation ON usage_records(operation);

-- Graph communities (Louvain clustering cache)
CREATE TABLE IF NOT EXISTS graph_communities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    page_id INTEGER NOT NULL,
    community_id INTEGER NOT NULL,
    cohesion REAL,
    computed_at INTEGER NOT NULL,
    FOREIGN KEY (page_id) REFERENCES cortex_pages(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_communities_page ON graph_communities(page_id);
CREATE INDEX IF NOT EXISTS idx_communities_community ON graph_communities(community_id);

-- Additional indexes for common queries
CREATE INDEX IF NOT EXISTS idx_cortex_pages_type ON cortex_pages(type);
CREATE INDEX IF NOT EXISTS idx_cortex_pages_updated ON cortex_pages(updated_at);
CREATE INDEX IF NOT EXISTS idx_cortex_pages_hash ON cortex_pages(content_hash);
