# Architecture

The backend is structured as a modular monolith. The application entry points, configuration, shared error handling, Prisma/PostgreSQL setup, routing, logging, and health endpoint live under `src/`. Database access is initialized in `src/database/prisma.ts`.

Business modules will be added under `src/modules/` with routes, controllers, services, validation, and module types separated by responsibility. Phase 1 currently contains only the foundation and health endpoint; business modules are not implemented yet.
