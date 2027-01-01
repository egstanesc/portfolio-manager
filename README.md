# Allocatr

A single-screen, local-first portfolio tracker built with Next.js, TypeScript, shadcn/ui, and Recharts. No account or login is required.

## Run the app

```bash
bun install --frozen-lockfile
bun run dev
```

Open [http://localhost:3000](http://localhost:3000). No authentication or API keys are required.

## Configure investments

Use **Add investment** to enter a symbol, units held, average cost per unit in USD, and optional notes. Edit or remove positions from the investments table. Portfolio settings and the selected history window are saved in this browser's localStorage; they are not uploaded or synced between browsers. Clearing this browser's site data removes the saved portfolio.

The symbol must match its price filename. For example, a `BTC` position reads `data/prices/BTC.csv`.

## Local price history

The app never fetches market prices from an API. It reads daily adjusted closes (when provided) from `data/prices/<SYMBOL>.csv` on the server. New files include the source timestamp in UTC; the reader still accepts older `date,close` files, whose chart tooltip uses midnight UTC. To create or refresh those files, manually run the included downloader while online:

```bash
python3 scripts/update_portfolio_prices.py BTC ETH AAPL --years 5
```

To refresh every ticker that already has a CSV in `data/prices/`, run:

```bash
python3 scripts/update_portfolio_prices.py --all --years 5
```

`--years` accepts `1`, `3`, or `5` and defaults to `5`. When updating selected symbols, use only the symbols in your portfolio; for example, `BTC-USD` can be used instead of `BTC` if that is the symbol entered in the app. The updater writes files with a `date,close,timestamp` header, and keeps each symbol's output separate. The `data/prices/` directory is Git-ignored because it contains locally downloaded data.

The updater contacts Yahoo Finance's chart endpoint when you run it; the app itself only reads the resulting CSV files. Yahoo Finance's endpoint is unofficial and availability or returned history may change. After updating files, click **Reload local prices** or reload the page. The app rereads the files on each page request.

The CSV files must exist on the server running the app. They are Git-ignored; see [Production deployment](./docs/deployment.md) for the Docker volume mount and managed-host requirements.

History length depends on the data returned by the provider and the age of each symbol. At least 30 aligned daily returns are required to calculate a risk allocation; the selected 1-, 3-, or 5-year lookback may contain fewer observations.

At the bottom of the portfolio screen, select one available symbol to graph its entire locally stored price history. The chart labels each year in the data and is not limited by the risk-allocation lookback.

## Risk allocation and rebalancing

The target allocation is a long-only global minimum-variance estimate. For each symbol, the app calculates simple daily returns from the aligned local price histories, then estimates their sample covariance matrix, `Σ`. It solves:

```text
minimize    wᵀ Σ w
subject to  ∑ᵢ wᵢ = 1
            wᵢ ≥ 0
```

Here, `w` is the vector of portfolio weights. The nonnegative constraint prohibits short positions, and the sum-to-one constraint fully invests the portfolio. A projected-gradient solver estimates the weights. Annualized volatility scales daily covariance by the observed return frequency over the selected date range (using 365.25 days per year), which accommodates both exchange-traded assets and daily crypto histories.

Current weights use local latest closes and entered units. Drift is current weight minus target weight. Rebalancing steps estimate buys or sells needed to reach target market values; they exclude fees, taxes, slippage, cash flows, and minimum trade sizes. These are historical estimates, not forecasts or personalized financial advice.

Background reading:

- [CFA Institute: Portfolio Risk and Return, Part I](https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/portfolio-risk-return-part-1) — portfolio variance, covariance, and historical risk.
- [Understanding the Long-Only Minimum Variance Portfolio](https://cdar.econ.berkeley.edu/sites/default/files/publications/understanding_the_long-only_minimum_variance_portfolio.pdf) — research on long-only minimum-variance portfolios.

## Production

For a self-hosted production build on a server with Bun 1.x:

```bash
bun install --frozen-lockfile
bun run lint
bun run typecheck
bun run format:check
NEXT_PUBLIC_SENTRY_DISABLED=true bun run build
bun run start
```

The production server listens on port `3000` by default. Configure a TLS-terminating reverse proxy in front of it. User portfolios remain in each visitor's browser; market CSVs must be available on the application server. For a production Docker build and runtime mount instructions, see [docs/deployment.md](./docs/deployment.md).

Each push to `main` increments the patch version in `package.json` and creates a matching `vX.Y.Z` Git tag. The version-bump commit is excluded to prevent repeat increments. The deployed portfolio header displays the version included in that build.

## Project structure

- `src/app/page.tsx` — the only application page; reads local CSV history on each request.
- `src/features/portfolio/` — portfolio dashboard, position form, schemas, analytics, and types.
- `src/lib/portfolio-price-data.ts` — server-side local CSV reader.
- `scripts/update_portfolio_prices.py` — manually invoked price-history downloader.
- `data/prices/` — locally generated CSV price history; not tracked by Git.
