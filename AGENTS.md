# AGENTS.md - AI Coding Agent Reference

This file provides essential information for AI coding agents working on this project. It contains project-specific details, conventions, and guidelines that complement the README.

---

## Project Overview

**Portfolio Manager** is a local-first investment tracking app built with:

- **Framework**: Next.js 16 (App Router)
- **Language**: TypeScript 7
- **Styling**: Tailwind CSS v4
- **UI Components**: shadcn/ui (base-nova style, Base UI primitives)
- **Authentication**: none; the portfolio is stored locally in the browser
- **Error Tracking**: Sentry
- **Charts**: Recharts
- **Containerization**: Docker (Node.js & Bun Dockerfiles)
- **Package Manager**: Bun (preferred) or npm

The app has one page at `/`. Portfolio settings are stored in browser localStorage; market history is loaded from local CSV files in `data/prices/`.

---

## Technology Stack Details

### Core Framework & Runtime

- Next.js 16.4 with App Router
- React 19.3
- TypeScript 7 (native compiler) with strict mode enabled

### Styling & UI

- Tailwind CSS v4 (using `@import 'tailwindcss'` syntax)
- PostCSS with `@tailwindcss/postcss` plugin
- shadcn/ui component library (Base UI primitives)
- CSS custom properties for theming (OKLCH color format)

### State Management

- Zustand 5.x for local UI state in the stateful demo features
- Nuqs for URL search params state management
- TanStack Form + Zod for form handling (`createFormHook` + shadcn `Field`-anatomy components)

### Data Fetching & Caching

- TanStack React Query for data fetching, caching, and mutations
- Server-side prefetching with `HydrationBoundary` + `dehydrate`
- Client-side `useQuery` + nuqs `shallow: true` for tables (no RSC round-trips on pagination/filter)
- `useMutation` for writes; the component invalidates in `onSettled`
- Query client in `src/lib/query-client.ts` (mirrors TanStack's official Next.js example)

### Authentication & Authorization

- No authentication is configured or required.
- Do not add server-side APIs for portfolio settings; the current app stores them in browser localStorage.

### Portfolio Data

- Portfolio types and storage validation: `src/features/portfolio/types.ts` and `schemas/position.ts`
- Price history and risk calculations: `src/features/portfolio/lib/analytics.ts`
- Local CSV reader: `src/lib/portfolio-price-data.ts`
- Manual price downloader: `scripts/update_portfolio_prices.py`
- Local price files in `data/prices/` are ignored by Git.

### Data & APIs

- TanStack Table for data tables
- Recharts for analytics/charts
- No market data API is called by the app; refresh prices with the local script and reload `/`.

### Development Tools

- ESLint 8.x with Next.js core-web-vitals config
- Prettier 3.x with prettier-plugin-tailwindcss
- Husky for git hooks
- lint-staged for pre-commit formatting

---

## Project Structure

```
/src
├── app/                    # Next.js App Router
│   ├── page.tsx           # The portfolio manager screen
│   ├── layout.tsx         # Root layout and providers
│   ├── global-error.tsx   # Global error boundary
│   └── not-found.tsx      # 404 page
│
├── components/             # Shared shadcn/ui, form, theme, and icon components
├── features/portfolio/     # Portfolio dashboard, form, schemas, types, and analytics
├── lib/                    # Shared utilities and local price file reader
└── styles/                 # Global CSS and theme files

scripts/update_portfolio_prices.py # Manually download CSV history
data/prices/                       # Local price files (Git-ignored)
```

---

## Build & Development Commands

```bash
# Install dependencies
bun install

# Development server
bun run dev          # Starts at http://localhost:3000

# Build for production
bun run build

# Start production server
bun run start

# Linting
bun run lint            # oxlint + lint:deprecated
bun run lint:deprecated # Fails on any use of a @deprecated API (type-aware oxlint)
bun run lint:fix        # Fix oxlint issues and format
bun run lint:strict     # Zero warnings tolerance

bun run typecheck       # tsc --noEmit

# Formatting
bun run format          # Format with oxfmt
bun run format:check    # Check formatting

# Git hooks
bun run prepare      # Install Husky hooks
```

`lint:deprecated` skips `src/components/ui/**`, `src/components/data-table/**` and `src/hooks/use-data-table.ts`: those are kept identical to upstream shadcn/DiceUI and pick up fixes when re-pulled from their registries (today `ui/chart.tsx` still uses Recharts' deprecated `verticalAlign` and `use-data-table.ts` uses nuqs' deprecated `throttleMs`, both exactly as upstream).

`bun run lint` also runs two design-system rules from [`@shadcn/lint`](https://github.com/shadcn-ui/lint) (an Oxlint JS plugin, configured in `.oxlintrc.json`). After changing UI code, run `bun run lint` and fix every error:

- `shadcn/no-raw-colors`: no raw palette colors like `bg-sky-500`. Use theme tokens (`bg-primary`, `text-muted-foreground`, `bg-chart-1`...) so every theme in `src/styles/themes/` applies. For a new color, declare `--color-<name>` in the theme instead.
- `shadcn/no-unknown-classes`: flags classes Tailwind can't generate (typos, undefined utilities or variants). Define custom utilities with `@utility` in `src/styles/globals.css`.

For an intentional exception, disable the rule next to the code and give a reason, e.g. `/* oxlint-disable shadcn/no-raw-colors -- reason */` (see `ui/file-preview.tsx`). Stricter rules such as `shadcn/no-restyle` (blocks restyling components through `className`) are available but not enabled. See the [rules list](https://github.com/shadcn-ui/lint#rules).

---

## Environment Configuration

Copy `env.example.txt` to `.env.local` only when configuring optional services:

The app requires no authentication environment variables. `/` loads the portfolio manager.

### Optional for Error Tracking (Sentry)

```env
NEXT_PUBLIC_SENTRY_DSN=https://...@....ingest.sentry.io/...
NEXT_PUBLIC_SENTRY_ORG=your-org
NEXT_PUBLIC_SENTRY_PROJECT=your-project
SENTRY_AUTH_TOKEN=sntrys_...
NEXT_PUBLIC_SENTRY_DISABLED="false"  # Set to "true" to disable in dev
```

---

## Code Style Guidelines

### TypeScript

- Strict mode enabled
- Use explicit return types for public functions
- Prefer interface over type for object definitions
- Use `@/*` alias for imports from src

### Formatting (Prettier)

```json
{
  "singleQuote": true,
  "jsxSingleQuote": true,
  "semi": true,
  "trailingComma": "none",
  "tabWidth": 2,
  "arrowParens": "always"
}
```

### ESLint Rules

- `@typescript-eslint/no-unused-vars`: warn
- `no-console`: warn
- `react-hooks/exhaustive-deps`: warn
- `import/no-unresolved`: off (handled by TypeScript)

### Component Conventions

- Use function declarations for components: `function ComponentName() {}`
- Props interface named `{ComponentName}Props`
- shadcn/ui components use `cn()` utility for class merging
- Server components by default, `'use client'` only when needed

---

## Theming System

The project uses a sophisticated multi-theme system with 10 built-in themes:

- `vercel` (default)
- `claude`
- `discord`
- `supabase`
- `mono`
- `notebook`
- `light-green`
- `zen`
- `astro-vista`
- `whatsapp`

### Theme Files

- CSS files: `src/styles/themes/{theme-name}.css`
- Theme registry: `src/components/themes/theme.config.ts`
- Font config: `src/components/themes/font.config.ts`
- Active theme provider: `src/components/themes/active-theme.tsx`

### Adding a New Theme

1. Create `src/styles/themes/your-theme.css` with `[data-theme='your-theme']` selector
2. Import in `src/styles/theme.css`
3. Add to `THEMES` array in `src/components/themes/theme.config.ts`
4. (Optional) Add fonts in `font.config.ts`
5. (Optional) Set as default in `theme.config.ts`

See `docs/themes.md` for detailed theming guide.

---

## Navigation & RBAC System

### Navigation Configuration

Navigation is organized into groups in `src/config/nav-config.ts`:

```typescript
import { NavGroup } from '@/types';

export const navGroups: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      {
        title: 'Dashboard',
        url: '/dashboard/overview',
        icon: 'dashboard',
        shortcut: ['d', 'd'],
        items: [],
        access: { requireOrg: true } // RBAC check
      }
    ]
  }
];
```

### Access Control Properties

- `requireOrg: boolean` - Requires active organization
- `permission: string` - Requires specific permission
- `role: string` - Requires specific role
- `plan: string` - Requires specific subscription plan
- `feature: string` - Requires specific feature

### Client-Side Filtering

In the current public mode, `useFilteredNavItems()` and `useFilteredNavGroups()` return all configured items without applying RBAC. Do not treat navigation visibility as authorization.

---

## Authentication Patterns

Authentication is not part of the current app. The only application page is `/`; portfolio settings live in browser localStorage, and price history is read by the server from local CSV files. The Clerk setup guide is optional reference material for a future re-integration.

---

## Data Fetching Patterns

### Service Layer Architecture

Each feature has a four-file API layer, plus route handlers:

```
src/features/<name>/api/
  types.ts      ← Type contract (response shapes, filters, payloads)
  data.ts       ← Server-only data access (the ONE file to swap for your backend)
  service.ts    ← Browser calls to this app's route handlers (/api/<name>)
  queries.ts    ← entityQueries (keys + queryOptions) and entityMutations (mutationOptions)
src/app/api/<name>/route.ts   ← Route handlers: call data.ts; add authorization before private data
```

Requests flow like this:

```
Browser (useSuspenseQuery / useMutation) → service.ts → fetch('/api/<name>') → route handler → data.ts → database or backend
Server prefetch (server component)                                                         → data.ts → database or backend
```

This is TanStack's official [Next.js optimistic updates example](https://github.com/TanStack/query/tree/main/examples/react/nextjs-app-optimistic-updates): `services/todos/api.ts` (browser `fetch('/api/todos')`) is our `service.ts`, `app/api/todos/data.ts` (used by the route handler and by the page prefetch) is our `data.ts`, and `services/todos/queries.ts` is our `queries.ts`.

| File            | Owns                                                                                                         | Never contains                     |
| --------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| `types.ts`      | Data shapes                                                                                                  | Logic                              |
| `data.ts`       | How the server gets data (mock, ORM, external API with a token). Starts with `import 'server-only'`          | React, TanStack Query, UI          |
| route handlers  | Request parsing and status codes; add authorization before using private data                                | Data access logic (call `data.ts`) |
| `service.ts`    | Browser `fetch` calls to `/api/<name>` via `apiClient`                                                       | Tokens, secrets, database clients  |
| `queries.ts`    | What the cache knows: query keys, `queryOptions` (key + browser fetcher), `mutationOptions` (**`mutationFn` only**) | Callbacks, invalidation, toasts    |
| Component       | What happens after a mutation: invalidation, toast, navigation, closing dialogs                             | Fetch logic                        |

**`data.ts` is the only file you modify when connecting to a real backend.** Route handlers, `service.ts`, queries, and components don't change.

#### Server prefetch uses `data.ts` directly

The browser's `queryFn` calls `/api/<name>`, a relative URL that server code can't fetch with the user's session. So server prefetches reuse the query key and swap in the server function, exactly as TanStack's example page does (`query({ ...todosQueries.list(), queryFn: getTodos })`):

```tsx
import { getEntities } from '../api/data';

void queryClient
  .query({ ...entityQueries.list(filters), queryFn: () => getEntities(filters) })
  .catch(noop);
```

#### Connecting a backend (edit `data.ts` only)

| Backend                                      | `data.ts` body                                                                                         |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **Mock** (default)                           | Calls the in-memory stores in `src/constants/mock-api*.ts`                                             |
| **ORM** (Prisma/Drizzle/Supabase)            | `return db.query.products.findMany({ ... })`                                                           |
| **External API with a token** (Laravel/Go/…) | `fetch` your backend with an `Authorization: Bearer <token>` header (example in the `data.ts` header comment) |

**Auth tokens:** API routes are public in the current configuration. Before using private data, add server-side authorization; when integrating a backend token, keep it server-side in `data.ts` and never expose it to browser code.

**Don't use Server Actions as a `queryFn`.** TanStack advises against it (Next runs a client's actions one at a time, always as POST). They're fine as a `mutationFn`.

### Query Factories (`queries.ts`)

Each feature exports one object for reads and one for writes, the same shape as `todosQueries` / `todosMutations` in TanStack's examples. Keys live next to the fetcher they belong to, so they can't drift apart:

```tsx
export const entityQueries = {
  all: () => ['entities'] as const,
  list: (filters: EntityFilters) =>
    queryOptions({
      queryKey: [...entityQueries.all(), 'list', filters] as const,
      queryFn: () => getEntities(filters) // from service.ts: fetch('/api/entities?...')
    }),
  detail: (id: number) =>
    queryOptions({
      queryKey: [...entityQueries.all(), 'detail', id] as const,
      queryFn: () => getEntityById(id)
    })
};

export const entityMutations = {
  create: () => mutationOptions({ mutationFn: (data: EntityMutationPayload) => createEntity(data) }),
  delete: () => mutationOptions({ mutationFn: (id: number) => deleteEntity(id) })
};

// Prefetch on the server (same key, server queryFn from data.ts) / read in the browser
void queryClient
  .query({ ...entityQueries.list(filters), queryFn: () => getEntities(filters) }) // getEntities from data.ts
  .catch(noop);
useSuspenseQuery(entityQueries.detail(id));

// Invalidate every entity query (lists + details)
queryClient.invalidateQueries({ queryKey: entityQueries.all() });
```

### React Query (Default for all new pages)

The project uses TanStack React Query with server-side prefetching and client-side cache management:

1. **Query options** defined in `queries.ts` (`entityQueries.list()`): the client hooks use them as is; the server prefetch reuses the key with a `data.ts` `queryFn`
2. **Server prefetch** using `void queryClient.query(...).catch(noop)` + `HydrationBoundary` + `dehydrate` — `void` (fire-and-forget) is the standard TanStack pattern for Next.js App Router. `query()` replaces the deprecated `prefetchQuery()`; unlike it, `query()` rejects on a failed fetch, so the `.catch(noop)` (`noop` from `@tanstack/react-query`) is required to avoid an unhandled rejection on the server
3. **Client fetch** using `useSuspenseQuery()` — integrates with React Suspense so prefetched data streams in without showing a loading skeleton on first load
4. **Suspense boundary** wraps the client component — shows a fallback skeleton only on subsequent client-side navigations when cache is empty

```tsx
// Server component: prefetch + dehydrate
const queryClient = getQueryClient();
void queryClient
  .query({ ...entityQueries.list(filters), queryFn: () => getEntities(filters) }) // getEntities from data.ts
  .catch(noop); // void, not await

return (
  <HydrationBoundary state={dehydrate(queryClient)}>
    <Suspense fallback={<Skeleton />}>
      <EntityTable />
    </Suspense>
  </HydrationBoundary>
);

// Client component: useSuspenseQuery (not useQuery)
const { data } = useSuspenseQuery(entityQueries.list(filters));
```

**Why `void` + `useSuspenseQuery`:**

- `void` fires the prefetch without blocking the server component
- `useSuspenseQuery` integrates with React Suspense — the pending query streams in via Next.js streaming SSR
- With `<Suspense fallback={<Skeleton />}>`: skeleton shows immediately while data streams in — this is expected behavior, the skeleton IS the Suspense fallback during streaming
- Without `<Suspense>` wrapper: no skeleton, but the previous page stays visible until data fully resolves (feels like a slow navigation)
- Once data is cached (within `staleTime`), subsequent visits are instant — no skeleton

**Why NOT `useQuery`:**

- `useQuery` doesn't integrate with Suspense — returns `isLoading: true` and you must handle loading state manually
- Hydrated pending queries from `void` prefetch won't prevent the loading state
- Results in skeleton flash even when data is prefetched

### Mutations

Shared `mutationOptions` contain only the `mutationFn`. The component spreads them and owns everything that happens afterwards, including invalidation, in one block (the pattern from TanStack's [optimistic updates example](https://github.com/TanStack/query/blob/main/examples/react/nextjs-app-optimistic-updates/components/TodoListUI.tsx)):

```tsx
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { entityMutations, entityQueries } from '../api/queries';

const queryClient = useQueryClient();
const createMutation = useMutation({
  ...entityMutations.create(),
  onSuccess: () => {
    toast.success('Created');
    router.push('/dashboard/entities');
  },
  onError: () => toast.error("Couldn't create. Try again."),
  onSettled: () => queryClient.invalidateQueries({ queryKey: entityQueries.all() })
});
```

**Never put callbacks in shared `mutationOptions`.** `useMutation({ ...options, onSuccess })` is plain object spread, so a component's `onSuccess` replaces the shared one; it does not run in addition to it.

### URL State Management

Use `nuqs` for search params state:

- `searchParamsCache` (server) — reads params in server components
- `useQueryState` (client) — reads/writes params in client components with `shallow: true`

### Data Tables

Tables use TanStack Table v9 (DiceUI data table) with React Query:

- Query options in `features/*/api/queries.ts`
- Column definitions in `features/*/components/*-tables/columns.tsx`, typed `ColumnDef<DataTableFeatures, T>[]`
- Table component in `src/components/data-table/data-table.tsx`
- Feature set + `DataTableFeatures` type in `src/lib/data-table-features.ts`; URL parsers in `src/lib/data-table-parsers.ts`
- Column pinning via `initialState.columnPinning` (`{ start: [], end: ['actions'] }`) in `useDataTable`

---

## Error Handling & Monitoring

### Sentry Integration

Sentry is configured for both client and server:

- Client config: `src/instrumentation-client.ts`
- Server config: `src/instrumentation.ts`
- Global error: `src/app/global-error.tsx`

To disable Sentry in development:

```env
NEXT_PUBLIC_SENTRY_DISABLED="true"
```

### Error Boundaries

- `global-error.tsx` - Catches errors in the root layout itself, reports to Sentry
- `app/error.tsx`, `app/global-error.tsx`, and `app/not-found.tsx` provide the active route's error and not-found states
- Full-page status presets remain reusable components; empty portfolio states use shadcn's `Empty` (`src/components/ui/empty.tsx`)

---

## Testing Strategy

**Note**: This project does not include a test suite by default. Consider adding:

- **Unit tests**: Vitest or Jest for utilities and hooks
- **Component tests**: React Testing Library for UI components
- **E2E tests**: Playwright for critical user flows

Recommended test locations:

```
/src
  /__tests__           # Unit tests
  /features/*/tests    # Feature tests
/e2e                   # Playwright tests
```

---

## Deployment

Canonical guide: [docs/deployment.md](./docs/deployment.md) (production checks, environment variables, Docker, and local price file requirements).

- The app requires no authentication variables; positions stay in each visitor's browser localStorage.
- `data/prices/` is Git-ignored and should be mounted read-only into self-hosted Docker containers, not copied into the image.
- `Dockerfile` and `Dockerfile.bun` build standalone output and run as non-root.
- Set public Sentry configuration at build time; never put Sentry auth tokens in image args or browser variables.

---

## Feature Cleanup System

A single `scripts/cleanup.js` file handles removal of optional features:

```bash
# Interactive mode — prompts for each feature
node scripts/cleanup.js --interactive

# Remove specific features
node scripts/cleanup.js clerk           # Remove auth/org/billing
node scripts/cleanup.js kanban          # Remove kanban board
node scripts/cleanup.js chat            # Remove messaging UI
node scripts/cleanup.js ai-chat         # Remove AI chat demo
node scripts/cleanup.js notifications   # Remove notification center
node scripts/cleanup.js themes          # Keep one theme, remove rest
node scripts/cleanup.js sentry          # Remove error tracking

# Remove multiple at once
node scripts/cleanup.js kanban chat notifications

# Preview without changing files
node scripts/cleanup.js --dry-run kanban

# List all features
node scripts/cleanup.js --list
```

**Safety**: Script requires git repository with at least one commit. Use `--force` to skip.

Replacement files live in `scripts/cleanup-templates/` as real `.ts`/`.tsx` files typechecked by `tsc` and `next build`, so template rot fails loudly instead of shipping broken code.

After cleanup, delete `scripts/cleanup.js` and `scripts/cleanup-templates/` — the dev server message auto-cleans on next start.

---

## Icon System

**All icons come from a single source: `src/components/icons.tsx`.**

The project uses `@tabler/icons-react` as the sole icon package. Every icon is re-exported through a centralized `Icons` object — **never import directly from `@tabler/icons-react` or any other icon package**.

### Usage

```tsx
import { Icons } from '@/components/icons';

// In JSX
<Icons.search className='h-4 w-4' />
<Icons.chevronRight className='h-4 w-4' />

// Passing as a prop
icon={Icons.check}
```

### Adding a New Icon

1. Import the tabler icon in `src/components/icons.tsx`
2. Add a semantic key to the `Icons` object
3. Use `Icons.yourKey` everywhere — never the raw import

```tsx
// In src/components/icons.tsx
import { IconNewIcon } from '@tabler/icons-react';

export const Icons = {
  // ...existing icons
  newIcon: IconNewIcon
};
```

### Available Icon Categories

| Category        | Example Keys                                                                  |
| --------------- | ----------------------------------------------------------------------------- |
| General         | `check`, `close`, `search`, `settings`, `trash`, `spinner`, `info`, `warning` |
| Navigation      | `chevronDown`, `chevronLeft`, `chevronRight`, `chevronUp`, `chevronsUpDown`   |
| Layout          | `dashboard`, `kanban`, `panelLeft`                                            |
| User            | `user`, `account`, `profile`, `teams`                                         |
| Communication   | `chat`, `notification`, `phone`, `video`, `send`                              |
| Files           | `page`, `post`, `media`, `fileTypePdf`, `fileTypeDoc`                         |
| Actions         | `add`, `edit`, `upload`, `share`, `login`, `logout`                           |
| Theme           | `sun`, `moon`, `brightness`, `laptop`, `palette`                              |
| Text formatting | `bold`, `italic`, `underline`, `text`                                         |
| Data / Charts   | `trendingUp`, `trendingDown`, `eyeOff`, `adjustments`                         |

### Icon Registry

All available icons are registered in `src/components/icons.tsx`.

### Why This Pattern?

- **Single source of truth** — swap icon packages by editing one file
- **Semantic naming** — `Icons.trash` is clearer than `IconTrash` scattered across files
- **Discoverability** — autocomplete on `Icons.` shows every available icon
- **No direct dependencies** — components never couple to a specific icon package

---

## Common Development Tasks

### Adding a New Feature (End-to-End)

1. Create `src/features/<name>/api/types.ts` — response types, filter types, mutation payloads
2. Create `src/features/<name>/api/data.ts`: `import 'server-only'` + data access functions (mock by default)
3. Create route handlers in `src/app/api/<name>/` (`route.ts`, `[id]/route.ts`): call `data.ts`; add authorization before private data
4. Create `src/features/<name>/api/service.ts`: browser calls to `/api/<name>` via `apiClient`
5. Create `src/features/<name>/api/queries.ts`: `<name>Queries` (keys + `queryOptions`) and `<name>Mutations` (`mutationOptions`, `mutationFn` only)
6. Create page route: `src/app/dashboard/<name>/page.tsx` (prefetch with the `data.ts` function as `queryFn`)
7. Create feature components in `src/features/<name>/components/`
8. Add navigation item in `src/config/nav-config.ts`
9. (Optional) Register new icon in `src/components/icons.tsx`

### Adding a New API Route

1. Create: `src/app/api/my-route/route.ts`
2. Export HTTP method handlers: `GET`, `POST`, etc.
3. Check auth, then call a server-only `data.ts` function; keep data access out of the handler

### Adding a shadcn Component

```bash
npx shadcn add component-name
```

### Adding a New Theme

See "Theming System" section above or `docs/themes.md`.

---

## Troubleshooting

### Common Issues

**Build fails with Tailwind errors**

- Ensure using Tailwind CSS v4 syntax (`@import 'tailwindcss'`)
- Check `postcss.config.js` uses `@tailwindcss/postcss`

**Clerk setup (optional re-integration)**

- Clerk is not active in the current public mode. To add authentication, restore the provider, request guards, and environment setup described in `docs/clerk_setup.md`.

**Theme not applying**

- Check theme name matches in CSS `[data-theme]` and `theme.config.ts`
- Verify theme CSS is imported in `theme.css`

**Navigation items not showing**

- Check `access` property in nav config
- Verify user has required org/permission/role

---

## External Documentation

- [Next.js App Router](https://nextjs.org/docs/app)
- [Clerk Next.js SDK](https://clerk.com/docs/references/nextjs)
- [shadcn/ui](https://ui.shadcn.com/docs)
- [Tailwind CSS v4](https://tailwindcss.com/docs)
- [TanStack Table](https://tanstack.com/table/latest)
- [Sentry Next.js](https://docs.sentry.io/platforms/javascript/guides/nextjs/)

---

## Notes for AI Agents

1. **Always use `cn()` for className merging** - never concatenate strings manually
2. **Respect the feature-based structure** - put new feature code in `src/features/`
3. **Server components by default** - only add `'use client'` when using browser APIs or React hooks
4. **Type safety first** - avoid `any`, prefer explicit types
5. **Follow existing patterns** - look at similar components before creating new ones
6. **Environment variables** - prefix with `NEXT_PUBLIC_` for client-side access
7. **shadcn components** - don't modify files in `src/components/ui/` directly; extend them instead
8. **Icons** - NEVER import icons directly from `@tabler/icons-react` or any other icon package. All icons must be registered in `src/components/icons.tsx` and imported as `import { Icons } from '@/components/icons'`. To add a new icon: add the tabler import to `icons.tsx`, add a semantic key to the `Icons` object, then use `Icons.keyName` in your component.
9. **Page headers** - Always use `PageContainer` props (`pageTitle`, `pageDescription`, `pageHeaderAction`) for page headers. Never import `<Heading>` manually in pages — `PageContainer` handles that internally.
10. **Forms** - Use `useAppForm` from `@/lib/form` with `form.AppField` rendering the shared field components (`field.TextField`, `field.SelectField`, …) from `@/components/forms/fields`. Each component follows the official shadcn TanStack Form anatomy; drop down to raw `form.Field` render props for one-off custom fields. Never use `useState` inside a render prop — extract stateful controls into components.
11. **Button loading** - Use `<Button isLoading={isPending}>` for loading states. Uses CSS Grid overlap trick for zero layout shift. When `isLoading` is not passed, button behaves as default shadcn. `SubmitButton` in forms handles this automatically via form `isSubmitting` state.
12. **Link buttons** - Style a `Link` as a button with `cn(buttonVariants({ variant }))`. Raw `buttonVariants()` keeps both `border-transparent` and the variant's border class, so outline links lose their border.
13. **Data layer** - Browser code goes `queries.ts` → `service.ts` → `/api/<name>` route handlers → `data.ts`; server prefetches call `data.ts` directly with the same query key. Components import types from `types.ts` and query/mutation options from `queries.ts`; mutation components own invalidation in `onSettled`. Only `data.ts` imports from `@/constants/mock-api*`.
