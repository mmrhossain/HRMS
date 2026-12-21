# HRMS Server

Phase 1 backend foundation for the HRMS API.

## Requirements

- Node.js 24 LTS or a compatible supported release
- PostgreSQL

## Setup

1. Copy `.env.example` to `.env` and provide real local configuration.
2. Install dependencies with `npm install`.
3. Run `npm run prisma:generate`.
4. Start development with `npm run dev`.

The API is served under `/api/v1`; the health endpoint is `GET /api/v1/health`.

## Commands

- `npm run dev` - start in watch mode
- `npm run build` - type-check and compile
- `npm test` - run tests
- `npm run lint` - lint source
- `npm run format:check` - check formatting
- `npm run prisma:validate` - validate Prisma schema
