# ARMIN_MARKET Owner and AI Command Center API

Dedicated product-owned API service. It does not share databases or control planes with other products.

Required environment: `DATABASE_URL`, `OWNER_JWT_SECRET`, `OWNER_USER_IDS`, optional `PORT`. JWT must be signed by the product's trusted identity issuer with issuer `armin_market-auth` and audience `armin_market-owner`. Subject must match the owner allowlist. No login or token-minting endpoint is exposed.

Routes: `GET /health`, `GET /api/owner/profile`, `GET|POST /api/owner/modules`, `PATCH /api/owner/modules/:key`, `GET|POST /api/owner/revenue-engines`, `POST /api/ai-command/analyze`, `GET /api/owner/audit`.

New entries are drafts. Activation requires explicit owner approval. AI performs dependency-integrity analysis only; no production deployment, data deletion, payments, or business mutations. Deploy only after connecting the existing app authentication, dedicated PostgreSQL, TLS, backups/restore, monitoring, rate limiting and integration tests.

Run: `npm install && npm run check && npm start`.
