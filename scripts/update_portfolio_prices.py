#!/usr/bin/env python3
"""Download daily closes into the local portfolio price directory."""

import argparse
import csv
import json
import re
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

PRICE_DIRECTORY = Path(__file__).resolve().parent.parent / 'data' / 'prices'
SYMBOL_PATTERN = re.compile(r'^[A-Z0-9.^=-]{1,20}$')


def fetch_chart(
    ticker: str, period_start: int, period_end: int
) -> list[tuple[str, float, str]]:
    params = urlencode(
        {
            'period1': period_start,
            'period2': period_end,
            'interval': '1d',
            'events': 'history',
        }
    )
    url = (
        f'https://query1.finance.yahoo.com/v8/finance/chart/'
        f'{quote(ticker, safe="")}?{params}'
    )
    request = Request(url, headers={'User-Agent': 'Mozilla/5.0'})

    with urlopen(request, timeout=30) as response:
        payload = json.load(response)

    chart = payload.get('chart', {})
    if chart.get('error'):
        raise ValueError(
            chart['error'].get('description', 'The data provider rejected the ticker.')
        )

    results = chart.get('result') or []
    if not results:
        raise ValueError('No price history was returned.')

    result = results[0]
    timestamps = result.get('timestamp') or []
    indicators = result.get('indicators', {})
    quote_rows = indicators.get('quote') or []
    closes = quote_rows[0].get('close', []) if quote_rows else []
    adjusted_rows = indicators.get('adjclose') or []
    adjusted_closes = adjusted_rows[0].get('adjclose', []) if adjusted_rows else []

    points = []
    for index, timestamp in enumerate(timestamps):
        close = adjusted_closes[index] if index < len(adjusted_closes) else None
        if close is None and index < len(closes):
            close = closes[index]
        if close is None or close <= 0:
            continue

        point_time = datetime.fromtimestamp(timestamp, timezone.utc)
        date = point_time.date().isoformat()
        points.append((date, float(close), point_time.isoformat(timespec='seconds')))

    if not points:
        raise ValueError('No daily closes were returned.')

    return points


def download_symbol(
    symbol: str, period_start: int, period_end: int
) -> tuple[str, list[tuple[str, float, str]]]:
    tickers = [symbol]
    if '-' not in symbol and '=' not in symbol and not symbol.startswith('^'):
        tickers.append(f'{symbol}-USD')

    errors = []
    for ticker in tickers:
        try:
            return ticker, fetch_chart(ticker, period_start, period_end)
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, ValueError) as error:
            errors.append(f'{ticker}: {error}')

    raise RuntimeError('; '.join(errors))


def save_prices(symbol: str, points: list[tuple[str, float, str]]) -> Path:
    PRICE_DIRECTORY.mkdir(parents=True, exist_ok=True)
    target = PRICE_DIRECTORY / f'{symbol}.csv'

    with tempfile.NamedTemporaryFile(
        mode='w',
        encoding='utf-8',
        newline='',
        dir=PRICE_DIRECTORY,
        prefix=f'{symbol}-',
        suffix='.tmp',
        delete=False,
    ) as temporary_file:
        writer = csv.writer(temporary_file)
        writer.writerow(['date', 'close', 'timestamp'])
        writer.writerows(points)
        temporary_path = Path(temporary_file.name)

    temporary_path.replace(target)
    return target


def main() -> int:
    parser = argparse.ArgumentParser(
        description='Download local daily price history for portfolio symbols.'
    )
    parser.add_argument(
        'symbols',
        nargs='*',
        help='Symbols in the portfolio, e.g. BTC ETH AAPL or BTC-USD ETH-USD',
    )
    parser.add_argument(
        '--all',
        action='store_true',
        help='Update every symbol with an existing CSV in data/prices/',
    )
    parser.add_argument(
        '--years',
        type=int,
        choices=(1, 3, 5),
        default=5,
        help='History to download: 1, 3, or 5 years (default: 5)',
    )
    args = parser.parse_args()

    if args.all and args.symbols:
        parser.error('Do not provide symbols when using --all.')
    if args.all:
        symbols = sorted(
            path.stem.upper() for path in PRICE_DIRECTORY.glob('*.csv')
        )
        if not symbols:
            parser.error(f'No price CSV files found in {PRICE_DIRECTORY}.')
    elif args.symbols:
        symbols = [symbol.strip().upper() for symbol in args.symbols]
    else:
        parser.error('Provide at least one symbol or use --all.')

    invalid_symbols = [symbol for symbol in symbols if not SYMBOL_PATTERN.fullmatch(symbol)]
    if invalid_symbols:
        parser.error(f'Invalid symbol(s): {", ".join(invalid_symbols)}')

    now = datetime.now(timezone.utc)
    period_end = int(now.timestamp())
    period_start = int((now - timedelta(days=365 * args.years)).timestamp())
    had_errors = False

    for symbol in dict.fromkeys(symbols):
        try:
            ticker, points = download_symbol(symbol, period_start, period_end)
            target = save_prices(symbol, points)
            print(f'Saved {len(points)} daily closes for {symbol} ({ticker}) to {target}')
        except (HTTPError, OSError, RuntimeError, TimeoutError, URLError, ValueError) as error:
            print(f'Could not update {symbol}: {error}', file=sys.stderr)
            had_errors = True

    return 1 if had_errors else 0


if __name__ == '__main__':
    sys.exit(main())
