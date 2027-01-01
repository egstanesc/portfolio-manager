# Production deployment

This is a public, local-first portfolio manager. It has no sign-in, server-side portfolio database, or server-side market-data API. Each visitor's positions remain in that visitor's browser localStorage. Price history is read by the Next.js server from `data/prices/<SYMBOL>.csv`.

## Before deploying

1. Use the checked-in `bun.lock` and Bun to install the exact dependency versions.
2. Run lint, type checks, formatting checks, and a production build (commands below).
3. Download price history for the symbols you want to display:

   ```bash
   mkdir -p data/prices
   python3 scripts/update_portfolio_prices.py BTC ETH AAPL --years 5
   ```

   To refresh all existing ticker CSVs in `data/prices/` instead, run
   `python3 scripts/update_portfolio_prices.py --all --years 5`.

4. Keep `data/prices/` on the host where the app will read it. It is intentionally Git-ignored and excluded from Docker build contexts. Do not commit or copy this private data into the application image.
5. Set optional Sentry variables only if monitoring is configured. `NEXT_PUBLIC_*` values are embedded at build time; changing them only when starting a prebuilt image will not update the browser bundle.

The app requires no authentication variables or API keys. Because the app is public, anyone who can reach its URL can use it with their own browser-local portfolio. Do not treat navigation visibility or localStorage as access control for server-side private data.

## Build and run on a server

Install Bun 1.x and Python 3 on the host, then run:

```bash
bun install --frozen-lockfile
bun run lint
bun run typecheck
bun run format:check
NEXT_PUBLIC_SENTRY_DISABLED=true bun run build
bun run start
```

The server listens on port `3000` by default. Set `PORT` and `HOSTNAME` if your process manager requires different values. Place the process behind a TLS-terminating reverse proxy or a managed platform ingress; `next start` does not provide HTTPS termination itself.

`NEXT_PUBLIC_SENTRY_DISABLED=true` is appropriate when Sentry is not configured. To enable Sentry, configure `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ORG`, and `NEXT_PUBLIC_SENTRY_PROJECT` for the production build, leave `NEXT_PUBLIC_SENTRY_DISABLED` unset or set it to `false`, and provide `SENTRY_AUTH_TOKEN` securely only to the build environment if source-map upload is needed. Never bake the auth token into an image or expose it as a `NEXT_PUBLIC_*` variable.

## Docker

Both `Dockerfile` (Node.js runtime) and `Dockerfile.bun` build Next.js standalone output and run as non-root. Build with Sentry disabled by default:

```bash
docker build -t portfolio-manager .
```

The price directory is not copied into the image. Create it on the host, download the data there, and mount it read-only when starting the container:

```bash
mkdir -p data/prices
python3 scripts/update_portfolio_prices.py BTC ETH AAPL --years 5

docker run -d \
  --name portfolio-manager \
  --restart unless-stopped \
  -p 3000:3000 \
  --mount type=bind,src="$PWD/data/prices",dst=/app/data/prices,readonly \
  portfolio-manager
```

To use the Bun runtime instead, build with `docker build -f Dockerfile.bun -t portfolio-manager .` and use the same `docker run` command. Update host CSV files by running the downloader on the host; reload the app to read the refreshed data.

When enabling Sentry in Docker, pass its non-secret `NEXT_PUBLIC_*` configuration as build arguments. Set the optional canonical URL with `--build-arg NEXT_PUBLIC_APP_URL=https://portfolio.example.com`. Keep `SENTRY_AUTH_TOKEN` in a CI/build secret mechanism, never a Docker `ARG`, image layer, or runtime browser variable.

## Vercel and other managed platforms

The app can run on managed Next.js platforms, but market CSV files must be present in the deployed runtime at `data/prices/`. Since those files are Git-ignored, a normal deployment from the repository will not include them. Use the platform's supported mechanism for packaging or mounting private runtime files; do not add private price files to Git just to make deployment work. Check the platform's filesystem and serverless-runtime constraints before choosing it.

## Production checks

```bash
bun install --frozen-lockfile
bun run lint
bun run typecheck
bun run format:check
NEXT_PUBLIC_SENTRY_DISABLED=true bun run build
```

Keep the Bun lockfile committed and run these checks for every release. There is currently no automated test suite.
