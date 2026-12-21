# API

Current namespace: `/api/v1`

Errors use a consistent envelope with a top-level message and machine-readable
code. Validation details are only returned in development mode.

```json
{
  "success": false,
  "message": "Resource not found",
  "error": {
    "code": "NOT_FOUND"
  }
}
```

## Health

`GET /api/v1/health`

Response:

```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "timestamp": "ISO-8601 timestamp"
  }
}
```
