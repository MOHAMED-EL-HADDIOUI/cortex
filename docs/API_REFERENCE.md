# Cortex REST API Reference
## Version 0.3.0-alpha

**Base URL**: `http://localhost:19828/api`  
**Authentication**: Bearer token  
**Content-Type**: `application/json`

---

## Authentication

All API requests require authentication via Bearer token in the Authorization header.

```http
Authorization: Bearer <your_api_key>
```

### Generate API Key

API keys are managed through the Cortex desktop application:
1. Settings → API Keys → Generate New Key
2. Copy the key (shown only once)
3. Store securely

**Key Format**: `cortex_<random_64_chars>`

---

## Endpoints

### Health Check

**GET** `/api/health`

Check API server status.

**Response**:
```json
{
  "status": "ok",
  "version": "0.3.0",
  "timestamp": 1713715200000
}
```

---

### Projects

#### List Projects

**GET** `/api/projects`

List all accessible projects for the authenticated user.

**Query Parameters**:
- `limit` (optional): Max results (default: 50, max: 100)
- `offset` (optional): Pagination offset (default: 0)
- `sort` (optional): Sort field (`name`, `created_at`, `updated_at`)
- `order` (optional): Sort order (`asc`, `desc`)

**Response**:
```json
{
  "success": true,
  "data": {
    "projects": [
      {
        "id": "proj_abc123",
        "name": "Research Project",
        "path": "/path/to/project",
        "template": "research",
        "created_at": 1713715200000,
        "updated_at": 1713715200000,
        "page_count": 156,
        "source_count": 23,
        "owner": "user_xyz789"
      }
    ],
    "total": 1,
    "limit": 50,
    "offset": 0
  },
  "timestamp": 1713715200000
}
```

#### Get Project

**GET** `/api/projects/:projectId`

Get detailed information about a specific project.

**Response**:
```json
{
  "success": true,
  "data": {
    "id": "proj_abc123",
    "name": "Research Project",
    "path": "/path/to/project",
    "template": "research",
    "created_at": 1713715200000,
    "updated_at": 1713715200000,
    "stats": {
      "page_count": 156,
      "source_count": 23,
      "entity_count": 45,
      "concept_count": 67,
      "total_tokens": 1234567,
      "total_cost": 12.34
    },
    "settings": {
      "llm_provider": "anthropic",
      "llm_model": "claude-3-opus-20240229",
      "context_window": 200000,
      "language": "en"
    }
  },
  "timestamp": 1713715200000
}
```

#### Create Project

**POST** `/api/projects`

Create a new project.

**Request Body**:
```json
{
  "name": "New Project",
  "path": "/path/to/new/project",
  "template": "research",
  "settings": {
    "llm_provider": "anthropic",
    "llm_model": "claude-3-opus-20240229"
  }
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "id": "proj_def456",
    "name": "New Project",
    "path": "/path/to/new/project",
    "created_at": 1713715200000
  },
  "timestamp": 1713715200000
}
```

---

### Ingest

#### Trigger Ingest

**POST** `/api/ingest`

Ingest a document into the knowledge base.

**Request Body**:
```json
{
  "project_id": "proj_abc123",
  "source_path": "/path/to/document.pdf",
  "options": {
    "force": false,
    "skip_cache": false,
    "language": "auto"
  }
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "job_id": "job_ghi789",
    "status": "queued",
    "estimated_time": 120,
    "estimated_cost": 0.15
  },
  "timestamp": 1713715200000
}
```

#### Get Ingest Status

**GET** `/api/ingest/:jobId`

Check the status of an ingest job.

**Response**:
```json
{
  "success": true,
  "data": {
    "job_id": "job_ghi789",
    "status": "processing",
    "progress": 0.65,
    "current_step": "Step 2: Generating wiki files",
    "files_written": [
      "wiki/sources/document.md",
      "wiki/entities/entity-1.md",
      "wiki/concepts/concept-1.md"
    ],
    "tokens_used": 12345,
    "cost": 0.12,
    "started_at": 1713715200000,
    "estimated_completion": 1713715320000
  },
  "timestamp": 1713715200000
}
```

**Status Values**:
- `queued`: Job is waiting to start
- `processing`: Job is currently running
- `completed`: Job finished successfully
- `failed`: Job encountered an error
- `cancelled`: Job was cancelled by user

---

### Query

#### Query Knowledge Base

**POST** `/api/query`

Query the knowledge base and get an AI-generated answer.

**Request Body**:
```json
{
  "project_id": "proj_abc123",
  "query": "What are the main concepts in machine learning?",
  "options": {
    "max_results": 10,
    "include_sources": true,
    "stream": false,
    "conversation_id": "conv_jkl012"
  }
}
```

**Response (Non-Streaming)**:
```json
{
  "success": true,
  "data": {
    "answer": "Machine learning encompasses several key concepts:\n\n1. **Supervised Learning** [1]: Training models on labeled data...",
    "sources": [
      {
        "page_number": 1,
        "title": "Supervised Learning",
        "path": "wiki/concepts/supervised-learning.md",
        "relevance": 0.95,
        "excerpt": "Supervised learning is a type of machine learning..."
      }
    ],
    "tokens_used": 2345,
    "cost": 0.023,
    "conversation_id": "conv_jkl012",
    "message_id": "msg_mno345"
  },
  "timestamp": 1713715200000
}
```

**Response (Streaming)**:

When `stream: true`, the response is sent as Server-Sent Events (SSE):

```
event: token
data: {"token": "Machine"}

event: token
data: {"token": " learning"}

event: done
data: {"tokens_used": 2345, "cost": 0.023}
```

---

### Files

#### Get File

**GET** `/api/files/:projectId/*path`

Retrieve a file from the project.

**Example**: `/api/files/proj_abc123/wiki/concepts/machine-learning.md`

**Response**:
```json
{
  "success": true,
  "data": {
    "path": "wiki/concepts/machine-learning.md",
    "content": "---\ntitle: Machine Learning\ntype: concept\n---\n\n# Machine Learning\n\n...",
    "size": 4567,
    "modified_at": 1713715200000,
    "frontmatter": {
      "title": "Machine Learning",
      "type": "concept",
      "tags": ["ai", "ml"],
      "sources": ["raw/sources/ml-book.pdf"]
    }
  },
  "timestamp": 1713715200000
}
```

#### Update File

**PUT** `/api/files/:projectId/*path`

Update a file in the project.

**Request Body**:
```json
{
  "content": "---\ntitle: Machine Learning\n---\n\nUpdated content...",
  "commit_message": "Updated ML concept page"
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "path": "wiki/concepts/machine-learning.md",
    "updated_at": 1713715200000,
    "commit_hash": "abc123def456"
  },
  "timestamp": 1713715200000
}
```

#### Delete File

**DELETE** `/api/files/:projectId/*path`

Delete a file from the project.

**Response**:
```json
{
  "success": true,
  "data": {
    "path": "wiki/concepts/machine-learning.md",
    "deleted_at": 1713715200000
  },
  "timestamp": 1713715200000
}
```

---

### Search

#### Search Wiki

**POST** `/api/search`

Search the wiki with advanced filters.

**Request Body**:
```json
{
  "project_id": "proj_abc123",
  "query": "machine learning AND neural networks",
  "filters": {
    "type": ["concept", "entity"],
    "tags": ["ai"],
    "date_from": "2024-01-01",
    "date_to": "2024-12-31"
  },
  "options": {
    "limit": 20,
    "offset": 0,
    "highlight": true,
    "fuzzy": false
  }
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "results": [
      {
        "path": "wiki/concepts/neural-networks.md",
        "title": "Neural Networks",
        "type": "concept",
        "score": 0.95,
        "highlights": [
          "...machine learning technique using <mark>neural networks</mark>..."
        ],
        "excerpt": "Neural networks are a fundamental concept in machine learning...",
        "modified_at": 1713715200000
      }
    ],
    "total": 15,
    "limit": 20,
    "offset": 0,
    "search_time_ms": 45
  },
  "timestamp": 1713715200000
}
```

---

### Webhooks

#### Register Webhook

**POST** `/api/webhooks`

Register a webhook to receive events.

**Request Body**:
```json
{
  "url": "https://your-server.com/webhook",
  "events": ["ingest.completed", "query.created", "file.updated"],
  "secret": "your_webhook_secret",
  "active": true
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "webhook_id": "wh_pqr678",
    "url": "https://your-server.com/webhook",
    "events": ["ingest.completed", "query.created", "file.updated"],
    "created_at": 1713715200000
  },
  "timestamp": 1713715200000
}
```

#### Webhook Events

When an event occurs, Cortex sends a POST request to your webhook URL:

```json
{
  "event": "ingest.completed",
  "timestamp": 1713715200000,
  "data": {
    "job_id": "job_ghi789",
    "project_id": "proj_abc123",
    "source_path": "/path/to/document.pdf",
    "files_written": ["wiki/sources/document.md"],
    "tokens_used": 12345,
    "cost": 0.12
  },
  "signature": "sha256=abc123..."
}
```

**Webhook Signature Verification**:

```javascript
const crypto = require('crypto')

function verifyWebhook(payload, signature, secret) {
  const hmac = crypto.createHmac('sha256', secret)
  const digest = 'sha256=' + hmac.update(payload).digest('hex')
  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(digest)
  )
}
```

**Available Events**:
- `ingest.queued`: Ingest job queued
- `ingest.started`: Ingest job started
- `ingest.completed`: Ingest job completed
- `ingest.failed`: Ingest job failed
- `query.created`: Query executed
- `file.created`: File created
- `file.updated`: File updated
- `file.deleted`: File deleted
- `project.created`: Project created
- `project.deleted`: Project deleted

---

### Analytics

#### Get Analytics

**GET** `/api/analytics/:projectId`

Get analytics data for a project.

**Query Parameters**:
- `from`: Start date (ISO 8601)
- `to`: End date (ISO 8601)
- `metrics`: Comma-separated metrics (e.g., `queries,ingests,tokens`)

**Response**:
```json
{
  "success": true,
  "data": {
    "period": {
      "from": "2024-01-01T00:00:00Z",
      "to": "2024-01-31T23:59:59Z"
    },
    "metrics": {
      "queries": {
        "total": 1234,
        "daily_average": 40,
        "trend": "+15%"
      },
      "ingests": {
        "total": 56,
        "daily_average": 2,
        "trend": "+5%"
      },
      "tokens": {
        "total": 5678901,
        "daily_average": 183000,
        "cost": 56.78
      },
      "active_users": {
        "total": 12,
        "daily_average": 8
      }
    },
    "top_pages": [
      {
        "path": "wiki/concepts/machine-learning.md",
        "title": "Machine Learning",
        "views": 234
      }
    ],
    "top_queries": [
      {
        "query": "What is machine learning?",
        "count": 45
      }
    ]
  },
  "timestamp": 1713715200000
}
```

---

## Error Responses

All errors follow this format:

```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Invalid or expired API key",
    "details": {
      "key_id": "key_abc123",
      "expired_at": 1713715200000
    }
  },
  "timestamp": 1713715200000
}
```

**Error Codes**:

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `UNAUTHORIZED` | 401 | Invalid or expired API key |
| `FORBIDDEN` | 403 | Insufficient permissions |
| `NOT_FOUND` | 404 | Resource not found |
| `VALIDATION_ERROR` | 400 | Invalid request parameters |
| `RATE_LIMIT_EXCEEDED` | 429 | Too many requests |
| `INTERNAL_ERROR` | 500 | Server error |
| `SERVICE_UNAVAILABLE` | 503 | Service temporarily unavailable |

---

## Rate Limiting

**Limits**:
- Free tier: 100 requests/hour
- Pro tier: 1000 requests/hour
- Team tier: 10000 requests/hour
- Enterprise: Custom limits

**Headers**:
```http
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 950
X-RateLimit-Reset: 1713715200
```

When rate limit is exceeded:
```json
{
  "success": false,
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "Rate limit exceeded. Try again in 3600 seconds.",
    "details": {
      "limit": 1000,
      "reset_at": 1713715200000
    }
  },
  "timestamp": 1713715200000
}
```

---

## Pagination

List endpoints support pagination:

**Request**:
```http
GET /api/projects?limit=50&offset=100
```

**Response**:
```json
{
  "success": true,
  "data": {
    "projects": [...],
    "total": 250,
    "limit": 50,
    "offset": 100,
    "has_more": true
  }
}
```

**Link Header** (RFC 5988):
```http
Link: </api/projects?limit=50&offset=150>; rel="next",
      </api/projects?limit=50&offset=50>; rel="prev",
      </api/projects?limit=50&offset=0>; rel="first",
      </api/projects?limit=50&offset=200>; rel="last"
```

---

## SDK Examples

### JavaScript/TypeScript

```typescript
import { CortexClient } from '@cortex/sdk'

const client = new CortexClient({
  apiKey: 'cortex_your_api_key',
  baseUrl: 'http://localhost:19828/api'
})

// Query knowledge base
const result = await client.query({
  projectId: 'proj_abc123',
  query: 'What is machine learning?',
  options: { includeSource: true }
})

console.log(result.answer)
```

### Python

```python
from cortex import CortexClient

client = CortexClient(
    api_key='cortex_your_api_key',
    base_url='http://localhost:19828/api'
)

# Query knowledge base
result = client.query(
    project_id='proj_abc123',
    query='What is machine learning?',
    options={'include_sources': True}
)

print(result['answer'])
```

### cURL

```bash
# Query knowledge base
curl -X POST http://localhost:19828/api/query \
  -H "Authorization: Bearer cortex_your_api_key" \
  -H "Content-Type: application/json" \
  -d '{
    "project_id": "proj_abc123",
    "query": "What is machine learning?",
    "options": {
      "include_sources": true
    }
  }'
```

---

## Changelog

### v0.3.0-alpha (2026-04-21)
- Initial REST API release
- Authentication with Bearer tokens
- Project management endpoints
- Ingest and query endpoints
- File operations
- Search with advanced filters
- Webhooks
- Analytics

---

## Support

- **Documentation**: https://docs.cortex.ai
- **API Status**: https://status.cortex.ai
- **GitHub Issues**: https://github.com/MOHAMED-EL-HADDIOUI/cortex/issues
- **Email**: api-support@cortex.ai
