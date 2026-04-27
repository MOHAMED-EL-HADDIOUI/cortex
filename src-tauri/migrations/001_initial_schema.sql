-- Database Schema for Cortex Multi-User Support
-- PostgreSQL schema for collaboration, permissions, and analytics

-- Users table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'editor', -- admin, editor, viewer
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT true,
    settings JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role ON users(role);

-- Projects table
CREATE TABLE projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    template VARCHAR(50) NOT NULL, -- research, reading, personal_growth, business, general
    storage_path TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_accessed TIMESTAMPTZ,
    is_archived BOOLEAN NOT NULL DEFAULT false,
    settings JSONB DEFAULT '{}'::jsonb
);

CREATE INDEX idx_projects_owner ON projects(owner_id);
CREATE INDEX idx_projects_created ON projects(created_at DESC);

-- Project collaborators (many-to-many)
CREATE TABLE project_collaborators (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL DEFAULT 'editor', -- admin, editor, viewer
    invited_by UUID REFERENCES users(id),
    invited_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    accepted_at TIMESTAMPTZ,
    last_accessed TIMESTAMPTZ,
    UNIQUE(project_id, user_id)
);

CREATE INDEX idx_collaborators_project ON project_collaborators(project_id);
CREATE INDEX idx_collaborators_user ON project_collaborators(user_id);

-- Wiki pages table
CREATE TABLE wiki_pages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    path TEXT NOT NULL, -- Relative path within project
    title VARCHAR(500) NOT NULL,
    content TEXT NOT NULL,
    type VARCHAR(50) NOT NULL, -- entity, concept, source, query, synthesis, comparison
    created_by UUID REFERENCES users(id),
    updated_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version INTEGER NOT NULL DEFAULT 1,
    metadata JSONB DEFAULT '{}'::jsonb,
    UNIQUE(project_id, path)
);

CREATE INDEX idx_pages_project ON wiki_pages(project_id);
CREATE INDEX idx_pages_type ON wiki_pages(type);
CREATE INDEX idx_pages_updated ON wiki_pages(updated_at DESC);
CREATE INDEX idx_pages_metadata ON wiki_pages USING gin(metadata);

-- Page versions (for version control)
CREATE TABLE page_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    page_id UUID NOT NULL REFERENCES wiki_pages(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    content TEXT NOT NULL,
    content_hash VARCHAR(64) NOT NULL,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    message TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    UNIQUE(page_id, version)
);

CREATE INDEX idx_versions_page ON page_versions(page_id, version DESC);

-- Comments on pages
CREATE TABLE page_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    page_id UUID NOT NULL REFERENCES wiki_pages(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    position JSONB, -- {line: 10, column: 5}
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_resolved BOOLEAN NOT NULL DEFAULT false,
    resolved_by UUID REFERENCES users(id),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_comments_page ON page_comments(page_id, created_at DESC);
CREATE INDEX idx_comments_user ON page_comments(user_id);

-- Audit log
CREATE TABLE audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id),
    project_id UUID REFERENCES projects(id),
    action VARCHAR(100) NOT NULL, -- project.create, file.update, ingest.start, etc.
    resource_type VARCHAR(50), -- project, page, file
    resource_id UUID,
    details JSONB DEFAULT '{}'::jsonb,
    ip_address INET,
    user_agent TEXT,
    success BOOLEAN NOT NULL DEFAULT true,
    error_message TEXT,
    duration_ms INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_user ON audit_log(user_id, created_at DESC);
CREATE INDEX idx_audit_project ON audit_log(project_id, created_at DESC);
CREATE INDEX idx_audit_action ON audit_log(action, created_at DESC);

-- Webhooks
CREATE TABLE webhooks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    events TEXT[] NOT NULL, -- ['ingest.complete', 'page.update', etc.]
    secret VARCHAR(255) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_triggered TIMESTAMPTZ,
    failure_count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_webhooks_project ON webhooks(project_id);
CREATE INDEX idx_webhooks_active ON webhooks(is_active);

-- Webhook deliveries (for debugging)
CREATE TABLE webhook_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    webhook_id UUID NOT NULL REFERENCES webhooks(id) ON DELETE CASCADE,
    event VARCHAR(100) NOT NULL,
    payload JSONB NOT NULL,
    response_status INTEGER,
    response_body TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    delivered_at TIMESTAMPTZ,
    error_message TEXT
);

CREATE INDEX idx_deliveries_webhook ON webhook_deliveries(webhook_id, created_at DESC);

-- Saved searches
CREATE TABLE saved_searches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    query TEXT NOT NULL,
    filters JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used TIMESTAMPTZ,
    use_count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_searches_project ON saved_searches(project_id);
CREATE INDEX idx_searches_user ON saved_searches(user_id);

-- Usage analytics
CREATE TABLE usage_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    operation VARCHAR(100) NOT NULL, -- ingest, query, research, export
    provider VARCHAR(50), -- openai, anthropic, google
    model VARCHAR(100),
    input_tokens INTEGER,
    output_tokens INTEGER,
    cost_usd DECIMAL(10, 6),
    duration_ms INTEGER,
    success BOOLEAN NOT NULL DEFAULT true,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_analytics_user ON usage_analytics(user_id, created_at DESC);
CREATE INDEX idx_analytics_project ON usage_analytics(project_id, created_at DESC);
CREATE INDEX idx_analytics_operation ON usage_analytics(operation, created_at DESC);

-- Backups
CREATE TABLE backups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    created_by UUID REFERENCES users(id),
    type VARCHAR(50) NOT NULL, -- full, incremental
    storage_path TEXT NOT NULL,
    size_bytes BIGINT NOT NULL,
    file_count INTEGER NOT NULL,
    description TEXT,
    is_automatic BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_backups_project ON backups(project_id, created_at DESC);

-- Integrations (Slack, Teams, etc.)
CREATE TABLE integrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL, -- slack, teams, zapier
    config JSONB NOT NULL, -- API keys, webhook URLs, etc.
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used TIMESTAMPTZ
);

CREATE INDEX idx_integrations_project ON integrations(project_id);
CREATE INDEX idx_integrations_type ON integrations(type);

-- Functions and triggers

-- Update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON projects
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_wiki_pages_updated_at BEFORE UPDATE ON wiki_pages
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Increment page version on update
CREATE OR REPLACE FUNCTION increment_page_version()
RETURNS TRIGGER AS $$
BEGIN
    NEW.version = OLD.version + 1;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER increment_wiki_page_version BEFORE UPDATE ON wiki_pages
    FOR EACH ROW EXECUTE FUNCTION increment_page_version();

-- Create page version on update
CREATE OR REPLACE FUNCTION create_page_version()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO page_versions (page_id, version, content, content_hash, created_by)
    VALUES (
        NEW.id,
        NEW.version,
        NEW.content,
        encode(sha256(NEW.content::bytea), 'hex'),
        NEW.updated_by
    );
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER create_wiki_page_version AFTER UPDATE ON wiki_pages
    FOR EACH ROW EXECUTE FUNCTION create_page_version();

-- Views for common queries

-- Active collaborators per project
CREATE VIEW active_collaborators AS
SELECT
    pc.project_id,
    pc.user_id,
    u.name,
    u.email,
    pc.role,
    pc.last_accessed
FROM project_collaborators pc
JOIN users u ON pc.user_id = u.id
WHERE pc.accepted_at IS NOT NULL
ORDER BY pc.last_accessed DESC;

-- Project statistics
CREATE VIEW project_stats AS
SELECT
    p.id AS project_id,
    p.name,
    COUNT(DISTINCT wp.id) AS page_count,
    COUNT(DISTINCT pc.user_id) AS collaborator_count,
    MAX(wp.updated_at) AS last_page_update,
    SUM(LENGTH(wp.content)) AS total_content_size
FROM projects p
LEFT JOIN wiki_pages wp ON p.id = wp.project_id
LEFT JOIN project_collaborators pc ON p.id = pc.project_id
GROUP BY p.id, p.name;

-- User activity summary
CREATE VIEW user_activity AS
SELECT
    u.id AS user_id,
    u.name,
    u.email,
    COUNT(DISTINCT wp.id) AS pages_created,
    COUNT(DISTINCT pc.id) AS comments_made,
    MAX(al.created_at) AS last_activity
FROM users u
LEFT JOIN wiki_pages wp ON u.id = wp.created_by
LEFT JOIN page_comments pc ON u.id = pc.user_id
LEFT JOIN audit_log al ON u.id = al.user_id
GROUP BY u.id, u.name, u.email;

-- Grant permissions (adjust as needed)
-- GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO cortex_app;
-- GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO cortex_app;
