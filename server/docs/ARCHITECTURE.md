# Architecture

The backend is structured as a modular monolith. Phase 1 provides the application entry points, configuration, shared error handling, Prisma/PostgreSQL setup, routing, logging, and health endpoint.

Business modules will be added under `src/modules/` with routes, controllers, services, validation, and module types separated by responsibility.
