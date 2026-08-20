# PROJECT_MAP - Smart Business Management App (Supabase Migration)

## [TECH_STACK]
- **Frontend**: React 19 (Vite), Tailwind CSS, Motion (Animations)
- **Backend/Database**: Supabase (PostreSQL + Auth + Realtime)
- **State Management**: React Hooks + Supabase Realtime Subscriptions
- **Utilities**: Lucide Icons, Recharts, ExcelJS, html2pdf.js

## [SYSTEM_FLOW]
- **Authentication**: Migrating from insecure `x-user-id` headers to Supabase Auth (JWT).
- **Data Synchronization**: Transitioning from REST polling to bidirectional Realtime streams.
- **Concurrency**: PostgreSQL ensures ACID compliance; Supabase Row Level Security (RLS) secures data.
- **Auto-Save**: Mutation hooks trigger immediate upserts to Supabase.

## [ARCHITECTURE]
- **Client Tier**: `src/lib/supabase.ts` (Core Client).
- **Domain Tier**: `src/services/` (Data schemas and specific logic).
- **Security**: Supabase RLS policies replacing manual Express middleware.
- **Deployment**: Migrating logic from `server.ts` (Node/SQLite) to a serverless model where the frontend communicates directly with Supabase, keeping the server only as a static asset host if needed.

## [ORPHANS & PENDING]
- [x] Define PostgreSQL schema matching existing SQLite tables (`orders`, `users`, `logs`, `bank_accounts`, `config`, `notifications`).
- [x] Implement robust Supabase Auth proxy for user session management.
- [x] Refactor `api.ts` to support dual-mode (Hybrid Local + Cloud) querying based on custom client configuration.
- [x] Setup `.env.example` for Supabase credentials.

## [MILESTONES]
1. [✓] **Infra-Gate**: Completed! Initialized dynamic client proxy, custom credentials setup, and health check.
2. [✓] **Identity-Gate**: Completed! Auth, profiles, and permission systems migrate seamlessly to Supabase with instant local SQLite fallback.
3. [✓] **Realtime-Gate**: Completed! Configured instant Postgres Realtime channel subscriptions on both Orders and Notifications.
4. [✓] **Cleanup-Gate**: Completed! Implemented smart SQLite-to-Cloud sync engine to safely batch migrate static local SQLite databases directly to Supabase tables on active settings page panels.
