# CLAUDE.md

This is a local-first portfolio manager built with Next.js 16, React, and shadcn/ui.

## Key References

- **[AGENTS.md](./AGENTS.md)** — Project overview, conventions, and commands
- **[README.md](./README.md)** — Portfolio setup, local price history, and risk methodology
- **[docs/forms.md](./docs/forms.md)** — TanStack Form + Zod field and dialog patterns
- **[docs/deployment.md](./docs/deployment.md)** — Production checks, environment variables, and Docker deployment

## Critical Conventions

- **Single application page** — `/` is the portfolio manager. Do not restore dashboard, login, registration, or mock API routes unless requested.
- **Portfolio storage** — positions and selected lookback are versioned in browser localStorage; market history is loaded server-side from `data/prices/<SYMBOL>.csv`. The app must not fetch market prices from browser APIs.
- **Price updates** — users manually run `scripts/update_portfolio_prices.py`; the route is dynamic so reloading `/` rereads the local CSV files.
- **Risk model** — `src/features/portfolio/lib/analytics.ts` uses aligned daily returns and sample covariance to estimate a long-only minimum-variance allocation. Keep the UI clear that it is historical and not a forecast.
- **Icons** — only import from `@/components/icons`, never from `@tabler/icons-react` directly
- **Forms** — `useAppForm` from `@/lib/form` (TanStack `createFormHook`) + `form.AppField` rendering the field components in `@/components/forms/fields` (`field.TextField`, `field.SelectField`, …); each component is the shadcn TanStack Form doc anatomy; raw `form.Field` for one-off custom fields; form-level Zod `onSubmit` validators
- **Formatting** — single quotes, JSX single quotes, no trailing comma, 2-space indent
