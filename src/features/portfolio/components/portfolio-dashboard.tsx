'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  XAxis,
  YAxis
} from 'recharts';
import { Icons } from '@/components/icons';
import PageContainer from '@/components/layout/page-container';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig
} from '@/components/ui/chart';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from '@/components/ui/empty';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { PositionDialog } from './position-dialog';
import {
  getMinimumVarianceAllocation,
  getPortfolioHistory,
  getPositionQuote
} from '../lib/analytics';
import { portfolioStorageSchema } from '../schemas/position';
import type { LookbackYears, PortfolioPosition, PortfolioPriceHistory } from '../types';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'portfolio-manager:v1';
const DEFAULT_POSITIONS: PortfolioPosition[] = [
  { id: 'default-aapl', symbol: 'AAPL', quantity: 14.7, averageCost: 194.9, notes: '' },
  { id: 'default-btc-usd', symbol: 'BTC-USD', quantity: 0.4, averageCost: 82138.3, notes: '' },
  { id: 'default-gold', symbol: 'GOLD', quantity: 25.7, averageCost: 38.25, notes: '' }
];
const CURRENCY_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2
});
const UNIT_PRICE_FORMATTER = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 6
});
const QUANTITY_FORMATTER = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 8
});
const portfolioChartConfig = {
  value: { label: 'Portfolio value', color: 'var(--chart-1)' }
} satisfies ChartConfig;
const driftChartConfig = {
  drift: { label: 'Weight drift', color: 'var(--chart-1)' }
} satisfies ChartConfig;
const symbolPriceChartConfig = {
  close: { label: 'Daily close', color: 'var(--chart-1)' }
} satisfies ChartConfig;

interface PortfolioDashboardProps {
  priceHistory: PortfolioPriceHistory;
}

interface AllocationRow {
  position: PortfolioPosition;
  currentValue: number | null;
  actualWeight: number | null;
  targetWeight: number | null;
  drift: number | null;
  tradeValue: number | null;
  tradeQuantity: number | null;
}

export function PortfolioDashboard({ priceHistory }: PortfolioDashboardProps) {
  const router = useRouter();
  const [positions, setPositions] = useState<PortfolioPosition[]>([]);
  const [lookbackYears, setLookbackYears] = useState<LookbackYears>(3);
  const [selectedHistorySymbol, setSelectedHistorySymbol] = useState<string | null>(null);
  const [storageReady, setStorageReady] = useState(false);
  const [storageCanPersist, setStorageCanPersist] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPosition, setEditingPosition] = useState<PortfolioPosition>();
  const [isRefreshing, startRefresh] = useTransition();

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved !== null) {
        const parsed = portfolioStorageSchema.safeParse(JSON.parse(saved));
        if (!parsed.success) {
          throw new Error('Saved portfolio data has an invalid format.');
        }
        setPositions(parsed.data.positions);
        setLookbackYears(parsed.data.lookbackYears);
      } else {
        setPositions(DEFAULT_POSITIONS);
      }
      setStorageCanPersist(true);
    } catch (error) {
      setStorageError(
        error instanceof Error ? error.message : 'Could not read portfolio data from this browser.'
      );
    } finally {
      setStorageReady(true);
    }
  }, []);

  useEffect(() => {
    if (!storageReady || !storageCanPersist) {
      return;
    }

    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ version: 1, positions, lookbackYears })
      );
      setStorageError(null);
    } catch (error) {
      setStorageCanPersist(false);
      setStorageError(
        error instanceof Error ? error.message : 'Could not save portfolio data in this browser.'
      );
    }
  }, [positions, lookbackYears, storageCanPersist, storageReady]);

  const quoteBySymbol = useMemo(() => {
    const quotes = new Map<string, ReturnType<typeof getPositionQuote>>();
    for (const position of positions) {
      if (!quotes.has(position.symbol)) {
        quotes.set(position.symbol, getPositionQuote(priceHistory[position.symbol]));
      }
    }
    return quotes;
  }, [positions, priceHistory]);

  const marketValue = positions.reduce((total, position) => {
    const quote = quoteBySymbol.get(position.symbol);
    return total + (quote ? quote.close * position.quantity : 0);
  }, 0);
  const costBasis = positions.reduce(
    (total, position) => total + position.averageCost * position.quantity,
    0
  );
  const allPricesAvailable =
    positions.length > 0 &&
    positions.every((position) => Boolean(quoteBySymbol.get(position.symbol)));
  const unrealizedGain = allPricesAvailable ? marketValue - costBasis : null;

  const minimumVariance = useMemo(
    () => getMinimumVarianceAllocation(positions, priceHistory, lookbackYears),
    [positions, priceHistory, lookbackYears]
  );
  const portfolioHistory = useMemo(
    () => getPortfolioHistory(positions, priceHistory, lookbackYears),
    [positions, priceHistory, lookbackYears]
  );
  const availableHistorySymbols = useMemo(
    () =>
      Object.keys(priceHistory)
        .filter((symbol) => priceHistory[symbol].length > 0)
        .toSorted(),
    [priceHistory]
  );
  const selectedPriceHistory = useMemo(
    () =>
      selectedHistorySymbol
        ? (priceHistory[selectedHistorySymbol] ?? []).toSorted((left, right) =>
            left.date.localeCompare(right.date)
          )
        : [],
    [priceHistory, selectedHistorySymbol]
  );
  const selectedPriceTimestampByDate = useMemo(
    () =>
      new Map(
        selectedPriceHistory.map((point) => [
          point.date,
          point.timestamp ?? `${point.date}T00:00:00.000Z`
        ])
      ),
    [selectedPriceHistory]
  );
  const yearTicks = useMemo(() => {
    const datesByYear = new Map<string, string[]>();
    for (const point of selectedPriceHistory) {
      const year = point.date.slice(0, 4);
      const dates = datesByYear.get(year) ?? [];
      dates.push(point.date);
      datesByYear.set(year, dates);
    }
    return [...datesByYear.values()].map((dates) => dates[Math.floor(dates.length / 2)]);
  }, [selectedPriceHistory]);

  const allocationRows = useMemo<AllocationRow[]>(() => {
    return positions
      .map((position) => {
        const quote = quoteBySymbol.get(position.symbol);
        const currentValue = quote ? quote.close * position.quantity : null;
        const targetWeight = minimumVariance.targetWeights[position.symbol] ?? null;
        const actualWeight =
          allPricesAvailable && marketValue > 0 && currentValue !== null
            ? currentValue / marketValue
            : null;
        const drift =
          actualWeight !== null && targetWeight !== null ? actualWeight - targetWeight : null;
        const targetValue =
          targetWeight !== null && allPricesAvailable ? marketValue * targetWeight : null;
        const tradeValue =
          currentValue !== null && targetValue !== null ? targetValue - currentValue : null;
        const tradeQuantity = tradeValue !== null && quote ? tradeValue / quote.close : null;

        return {
          position,
          currentValue,
          actualWeight,
          targetWeight,
          drift,
          tradeValue,
          tradeQuantity
        };
      })
      .toSorted((left, right) => left.position.symbol.localeCompare(right.position.symbol));
  }, [positions, quoteBySymbol, minimumVariance.targetWeights, allPricesAvailable, marketValue]);

  const pricesUpdatedAt = positions
    .map((position) => quoteBySymbol.get(position.symbol)?.date)
    .filter((date): date is string => date !== undefined)
    .toSorted()
    .at(-1);
  const missingSymbols = positions
    .filter((position) => !quoteBySymbol.get(position.symbol))
    .map((position) => position.symbol);
  const rebalanceSteps = allocationRows
    .filter(
      (row) =>
        row.tradeValue !== null && row.tradeQuantity !== null && Math.abs(row.tradeValue) >= 1
    )
    .toSorted((left, right) => {
      const leftIsBuy = (left.tradeValue ?? 0) > 0;
      const rightIsBuy = (right.tradeValue ?? 0) > 0;
      if (leftIsBuy !== rightIsBuy) {
        return leftIsBuy ? 1 : -1;
      }
      return Math.abs(right.tradeValue ?? 0) - Math.abs(left.tradeValue ?? 0);
    });
  const driftChartData = allocationRows
    .filter(
      (row): row is AllocationRow & { actualWeight: number; targetWeight: number } =>
        row.actualWeight !== null && row.targetWeight !== null
    )
    .map((row) => ({
      symbol: row.position.symbol,
      drift: (row.actualWeight - row.targetWeight) * 100
    }));

  function savePosition(position: PortfolioPosition): boolean {
    const isUnchangedMissingSymbol = positions.some(
      (item) => item.id === position.id && item.symbol === position.symbol
    );
    if (!priceHistory[position.symbol]?.length && !isUnchangedMissingSymbol) {
      toast.error(`Download local price history for ${position.symbol} before adding it.`);
      return false;
    }

    const duplicateSymbol = positions.some(
      (item) => item.symbol === position.symbol && item.id !== position.id
    );
    if (duplicateSymbol) {
      toast.error(
        `${position.symbol} is already configured. Edit the existing investment instead.`
      );
      return false;
    }

    setPositions((current) => {
      const exists = current.some((item) => item.id === position.id);
      return exists
        ? current.map((item) => (item.id === position.id ? position : item))
        : [...current, position];
    });
    setStorageError(null);
    setStorageCanPersist(true);
    return true;
  }

  function removePosition(id: string) {
    setPositions((current) => current.filter((position) => position.id !== id));
    setStorageError(null);
    setStorageCanPersist(true);
  }

  function resetPortfolio() {
    setPositions([]);
    setStorageError(null);
    setStorageCanPersist(true);
    setResetDialogOpen(false);
  }

  function openAddDialog() {
    setEditingPosition(undefined);
    setDialogOpen(true);
  }

  function openEditDialog(position: PortfolioPosition) {
    setEditingPosition(position);
    setDialogOpen(true);
  }

  function changeLookback(value: string | null) {
    if (value === '1' || value === '3' || value === '5') {
      setLookbackYears(value === '1' ? 1 : value === '3' ? 3 : 5);
      setStorageError(null);
      setStorageCanPersist(true);
    }
  }

  return (
    <main className='min-h-dvh bg-background'>
      <PageContainer
        className='mx-auto w-full max-w-7xl gap-6 lg:px-8 lg:py-10'
        pageTitle='Portfolio management'
        pageDescription='Track investments locally with historical prices and risk-based allocation.'
        pageHeaderAction={
          <>
            <Button
              variant='outline'
              disabled={isRefreshing || !storageReady}
              onClick={() => startRefresh(() => router.refresh())}
            >
              {isRefreshing ? 'Reloading files...' : 'Reload local prices'}
            </Button>
            <AlertDialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
              <AlertDialogTrigger
                render={
                  <Button variant='outline' disabled={!storageReady || positions.length === 0} />
                }
              >
                <Icons.trash data-icon='inline-start' />
                Reset portfolio
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear this portfolio?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This removes all saved holdings from this browser. Local price files and the
                    selected history window will remain unchanged.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <Button variant='destructive' onClick={resetPortfolio}>
                    Clear portfolio
                  </Button>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button disabled={!storageReady} onClick={openAddDialog}>
              <Icons.add data-icon='inline-start' />
              Add investment
            </Button>
          </>
        }
      >
        {storageError && (
          <Alert variant='destructive'>
            <Icons.alertCircle />
            <AlertDescription>{storageError}</AlertDescription>
          </Alert>
        )}

        {!storageReady ? (
          <Card>
            <CardContent className='flex flex-col gap-3 p-8'>
              <Skeleton className='h-5 w-56' />
              <Skeleton className='h-5 w-40' />
            </CardContent>
          </Card>
        ) : (
          <>
            <section className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
              <SummaryCard
                label='Portfolio value'
                value={allPricesAvailable ? formatCurrency(marketValue) : '—'}
                caption={
                  missingSymbols.length > 0
                    ? `Missing prices: ${missingSymbols.join(', ')}`
                    : pricesUpdatedAt
                      ? `Prices through ${formatDate(pricesUpdatedAt)}`
                      : 'No local prices loaded'
                }
                icon={<Icons.product className='size-4' />}
              />
              <SummaryCard
                label='Cost basis'
                value={positions.length > 0 ? formatCurrency(costBasis) : '—'}
                caption={`${positions.length} configured investment${positions.length === 1 ? '' : 's'}`}
                icon={<Icons.creditCard className='size-4' />}
              />
              <SummaryCard
                label='Unrealized gain / loss'
                value={unrealizedGain === null ? '—' : formatCurrency(unrealizedGain)}
                caption={
                  unrealizedGain === null
                    ? 'Requires a price for every position'
                    : 'Based on average cost'
                }
                icon={<Icons.trendingUp className='size-4' />}
                valueClassName={unrealizedGain === null ? undefined : gainClass(unrealizedGain)}
              />
              <SummaryCard
                label='Estimated annualized risk'
                value={
                  minimumVariance.annualizedVolatility === null
                    ? '—'
                    : formatPercent(minimumVariance.annualizedVolatility / 100)
                }
                caption={`${minimumVariance.observations} daily return observations`}
                icon={<Icons.adjustments className='size-4' />}
              />
            </section>

            <section className='grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,0.8fr)]'>
              <Card>
                <CardHeader>
                  <CardTitle>Portfolio value history</CardTitle>
                  <CardDescription>
                    Daily market value across the selected {lookbackYears}-year window. Tooltip
                    times are midnight UTC.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {portfolioHistory.length > 1 ? (
                    <ChartContainer
                      config={portfolioChartConfig}
                      className='aspect-auto h-72 w-full'
                    >
                      <AreaChart
                        data={portfolioHistory}
                        margin={{ top: 8, right: 8, bottom: 0, left: 8 }}
                      >
                        <defs>
                          <linearGradient id='portfolio-value-gradient' x1='0' y1='0' x2='0' y2='1'>
                            <stop offset='0%' stopColor='var(--color-value)' stopOpacity={0.35} />
                            <stop offset='100%' stopColor='var(--color-value)' stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} strokeDasharray='3 3' />
                        <XAxis
                          dataKey='date'
                          tickLine={false}
                          axisLine={false}
                          minTickGap={32}
                          tickFormatter={(value: string) => formatShortDate(value)}
                        />
                        <YAxis
                          tickLine={false}
                          axisLine={false}
                          width={72}
                          tickFormatter={(value: number) => formatCompactCurrency(value)}
                        />
                        <ChartTooltip
                          cursor={false}
                          content={
                            <ChartTooltipContent
                              indicator='dot'
                              labelFormatter={(label) =>
                                formatDateTime(`${String(label)}T00:00:00.000Z`)
                              }
                              formatter={(value) => formatCurrency(Number(value))}
                            />
                          }
                        />
                        <Area
                          dataKey='value'
                          type='monotone'
                          stroke='var(--color-value)'
                          strokeWidth={2}
                          fill='url(#portfolio-value-gradient)'
                        />
                      </AreaChart>
                    </ChartContainer>
                  ) : (
                    <Empty className='min-h-64'>
                      <EmptyHeader>
                        <EmptyMedia variant='icon'>
                          <Icons.trendingUp />
                        </EmptyMedia>
                        <EmptyTitle>Price history is not available yet</EmptyTitle>
                        <EmptyDescription>
                          Add investments and run the local price updater to draw this chart.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div className='flex flex-wrap items-start justify-between gap-3'>
                    <div className='flex flex-col gap-1'>
                      <CardTitle>Minimum-variance allocation</CardTitle>
                      <CardDescription>
                        Long-only target weights from historical daily returns.
                      </CardDescription>
                    </div>
                    <Select
                      value={String(lookbackYears)}
                      onValueChange={(value) =>
                        changeLookback(typeof value === 'string' ? value : null)
                      }
                    >
                      <SelectTrigger aria-label='Optimization history window' className='w-28'>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value='1'>1 year</SelectItem>
                          <SelectItem value='3'>3 years</SelectItem>
                          <SelectItem value='5'>5 years</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>
                <CardContent className='flex flex-col gap-4'>
                  {minimumVariance.unavailableReason ? (
                    <p className='rounded-lg bg-muted p-4 text-sm text-muted-foreground'>
                      {minimumVariance.unavailableReason}
                    </p>
                  ) : (
                    <>
                      <div className='flex flex-col gap-4'>
                        {allocationRows.map((row) => (
                          <div key={row.position.id} className='flex flex-col gap-2'>
                            <div className='flex items-center justify-between gap-4 text-sm'>
                              <span className='font-medium'>{row.position.symbol}</span>
                              <span className='tabular-nums text-muted-foreground'>
                                {row.targetWeight === null ? '—' : formatPercent(row.targetWeight)}
                              </span>
                            </div>
                            <Progress
                              aria-label={`${row.position.symbol} target weight`}
                              value={(row.targetWeight ?? 0) * 100}
                            />
                          </div>
                        ))}
                      </div>
                      <div className='rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground'>
                        {minimumVariance.observations} daily returns from{' '}
                        {minimumVariance.startDate ? formatDate(minimumVariance.startDate) : '—'} to{' '}
                        {minimumVariance.endDate ? formatDate(minimumVariance.endDate) : '—'}.
                        Historical risk is not a forecast.
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </section>

            <section className='grid gap-4 xl:grid-cols-2'>
              <Card>
                <CardHeader>
                  <CardTitle>Configured investments</CardTitle>
                  <CardDescription>
                    Edit your units and average purchase price. Data is stored locally in this
                    browser.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {positions.length === 0 ? (
                    <Empty className='min-h-56'>
                      <EmptyHeader>
                        <EmptyMedia variant='icon'>
                          <Icons.product />
                        </EmptyMedia>
                        <EmptyTitle>No investments configured</EmptyTitle>
                        <EmptyDescription>
                          Add an investment to start tracking your portfolio.
                        </EmptyDescription>
                      </EmptyHeader>
                      <Button onClick={openAddDialog}>
                        <Icons.add data-icon='inline-start' />
                        Add your first investment
                      </Button>
                    </Empty>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Symbol</TableHead>
                          <TableHead className='text-right'>Units</TableHead>
                          <TableHead className='text-right'>Avg. cost</TableHead>
                          <TableHead className='text-right'>Value</TableHead>
                          <TableHead className='text-right'>Gain / loss</TableHead>
                          <TableHead>
                            <span className='sr-only'>Actions</span>
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {positions.map((position) => {
                          const quote = quoteBySymbol.get(position.symbol);
                          const value = quote ? quote.close * position.quantity : null;
                          const gain =
                            value === null
                              ? null
                              : value - position.averageCost * position.quantity;

                          return (
                            <TableRow key={position.id}>
                              <TableCell>
                                <div className='flex flex-col'>
                                  <span className='font-medium'>{position.symbol}</span>
                                  {position.notes && (
                                    <span className='max-w-32 truncate text-xs text-muted-foreground'>
                                      {position.notes}
                                    </span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className='text-right tabular-nums'>
                                {formatQuantity(position.quantity)}
                              </TableCell>
                              <TableCell className='text-right tabular-nums'>
                                {formatUnitPrice(position.averageCost)}
                              </TableCell>
                              <TableCell className='text-right tabular-nums'>
                                {value === null ? '—' : formatCurrency(value)}
                              </TableCell>
                              <TableCell
                                className={cn(
                                  'text-right tabular-nums',
                                  gain === null ? 'text-muted-foreground' : gainClass(gain)
                                )}
                              >
                                {gain === null ? 'No price' : formatCurrency(gain)}
                              </TableCell>
                              <TableCell>
                                <div className='flex justify-end gap-1'>
                                  <Button
                                    variant='ghost'
                                    size='icon'
                                    aria-label={`Edit ${position.symbol}`}
                                    onClick={() => openEditDialog(position)}
                                  >
                                    <Icons.edit data-icon='inline-start' />
                                  </Button>
                                  <Button
                                    variant='ghost'
                                    size='icon'
                                    aria-label={`Remove ${position.symbol}`}
                                    onClick={() => removePosition(position.id)}
                                  >
                                    <Icons.trash data-icon='inline-start' />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Latest local prices</CardTitle>
                  <CardDescription>
                    Daily closes loaded from <code>data/prices/</code>
                    {pricesUpdatedAt ? ` · newest ${formatDate(pricesUpdatedAt)}` : ''}
                  </CardDescription>
                </CardHeader>
                <CardContent className='flex flex-col gap-4'>
                  {positions.length === 0 ? (
                    <Empty className='min-h-56'>
                      <EmptyHeader>
                        <EmptyMedia variant='icon'>
                          <Icons.trendingUp />
                        </EmptyMedia>
                        <EmptyTitle>No symbols to price</EmptyTitle>
                        <EmptyDescription>
                          Add investments, then download daily history for those symbols.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : (
                    <>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Symbol</TableHead>
                            <TableHead className='text-right'>Latest close</TableHead>
                            <TableHead className='text-right'>Daily move</TableHead>
                            <TableHead className='text-right'>As of</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {positions.map((position) => {
                            const quote = quoteBySymbol.get(position.symbol);
                            const dailyChange =
                              quote?.previousClose && quote.previousClose > 0
                                ? quote.close / quote.previousClose - 1
                                : null;

                            return (
                              <TableRow key={position.id}>
                                <TableCell className='font-medium'>{position.symbol}</TableCell>
                                <TableCell className='text-right tabular-nums'>
                                  {quote ? formatUnitPrice(quote.close) : 'Missing file'}
                                </TableCell>
                                <TableCell
                                  className={cn(
                                    'text-right tabular-nums',
                                    dailyChange === null
                                      ? 'text-muted-foreground'
                                      : gainClass(dailyChange)
                                  )}
                                >
                                  {dailyChange === null ? '—' : formatPercent(dailyChange)}
                                </TableCell>
                                <TableCell className='text-right text-muted-foreground'>
                                  {quote ? formatShortDate(quote.date) : '—'}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                      {missingSymbols.length > 0 && (
                        <Alert>
                          <Icons.info />
                          <AlertDescription>
                            Missing local history for {missingSymbols.join(', ')}. See the README to
                            run the price updater, then reload local prices.
                          </AlertDescription>
                        </Alert>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            </section>

            <section className='grid gap-4 xl:grid-cols-2'>
              <Card>
                <CardHeader>
                  <CardTitle>Allocation drift</CardTitle>
                  <CardDescription>
                    Current weight minus minimum-variance target, in percentage points.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {driftChartData.length > 0 ? (
                    <ChartContainer config={driftChartConfig} className='aspect-auto h-72 w-full'>
                      <BarChart
                        data={driftChartData}
                        layout='vertical'
                        margin={{ top: 4, right: 12, bottom: 4, left: 8 }}
                      >
                        <CartesianGrid horizontal={false} />
                        <XAxis
                          type='number'
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(value: number) => `${value} pp`}
                        />
                        <YAxis
                          type='category'
                          dataKey='symbol'
                          tickLine={false}
                          axisLine={false}
                          width={58}
                        />
                        <ChartTooltip
                          cursor={false}
                          content={
                            <ChartTooltipContent
                              formatter={(value) => `${Number(value).toFixed(1)} pp`}
                            />
                          }
                        />
                        <ReferenceLine x={0} stroke='var(--border)' />
                        <Bar dataKey='drift' fill='var(--color-drift)' radius={3} />
                      </BarChart>
                    </ChartContainer>
                  ) : (
                    <p className='rounded-lg bg-muted p-4 text-sm text-muted-foreground'>
                      Drift appears when local prices and enough return history are available for
                      every configured investment.
                    </p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Rebalancing steps</CardTitle>
                  <CardDescription>
                    Sell overweight investments first, then buy underweight investments.
                  </CardDescription>
                </CardHeader>
                <CardContent className='flex flex-col gap-4'>
                  {minimumVariance.unavailableReason ? (
                    <p className='rounded-lg bg-muted p-4 text-sm text-muted-foreground'>
                      {minimumVariance.unavailableReason}
                    </p>
                  ) : rebalanceSteps.length === 0 ? (
                    <p className='rounded-lg bg-muted p-4 text-sm text-muted-foreground'>
                      No trades of at least $1 are needed to reach the estimated target.
                    </p>
                  ) : (
                    <ol className='flex flex-col gap-3'>
                      {rebalanceSteps.map((row, index) => {
                        const isBuy = row.tradeValue !== null && row.tradeValue > 0;
                        return (
                          <li
                            key={row.position.id}
                            className='flex items-start gap-3 rounded-lg border p-3'
                          >
                            <Badge variant='secondary' className='mt-0.5'>
                              {index + 1}
                            </Badge>
                            <div className='flex min-w-0 flex-1 flex-col gap-1'>
                              <span className='font-medium'>
                                {isBuy ? 'Buy' : 'Sell'}{' '}
                                {formatQuantity(Math.abs(row.tradeQuantity ?? 0))}{' '}
                                {row.position.symbol}
                              </span>
                              <span className='text-sm text-muted-foreground'>
                                Approx. {formatCurrency(Math.abs(row.tradeValue ?? 0))} · target{' '}
                                {row.targetWeight === null ? '—' : formatPercent(row.targetWeight)}
                              </span>
                            </div>
                            <Icons.arrowRight className='mt-1 size-4 text-muted-foreground' />
                          </li>
                        );
                      })}
                    </ol>
                  )}
                  <p className='text-xs text-muted-foreground'>
                    Estimates exclude fees, taxes, slippage, and minimum trade sizes. Review before
                    placing any order.
                  </p>
                </CardContent>
              </Card>
            </section>

            {positions.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Drift by investment</CardTitle>
                  <CardDescription>
                    Positive drift means overweight; negative drift means underweight.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Symbol</TableHead>
                        <TableHead className='text-right'>Current</TableHead>
                        <TableHead className='text-right'>Target</TableHead>
                        <TableHead className='text-right'>Drift</TableHead>
                        <TableHead className='text-right'>Target value</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allocationRows.map((row) => (
                        <TableRow key={row.position.id}>
                          <TableCell className='font-medium'>{row.position.symbol}</TableCell>
                          <TableCell className='text-right tabular-nums'>
                            {row.actualWeight === null ? '—' : formatPercent(row.actualWeight)}
                          </TableCell>
                          <TableCell className='text-right tabular-nums'>
                            {row.targetWeight === null ? '—' : formatPercent(row.targetWeight)}
                          </TableCell>
                          <TableCell
                            className={cn(
                              'text-right tabular-nums',
                              row.drift === null ? 'text-muted-foreground' : gainClass(-row.drift)
                            )}
                          >
                            {row.drift === null
                              ? '—'
                              : `${formatSignedPercentagePoints(row.drift)} pp`}
                          </TableCell>
                          <TableCell className='text-right tabular-nums'>
                            {row.targetWeight === null || !allPricesAvailable
                              ? '—'
                              : formatCurrency(marketValue * row.targetWeight)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </>
        )}

        <Card>
          <CardHeader className='flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between'>
            <div className='flex flex-col gap-1'>
              <CardTitle>Full price history</CardTitle>
              <CardDescription>
                Choose one locally available symbol to view all daily closes. Hover timestamps are
                shown in UTC; date-only files use midnight UTC.
              </CardDescription>
            </div>
            <Select
              value={selectedHistorySymbol}
              onValueChange={(value) =>
                setSelectedHistorySymbol(typeof value === 'string' ? value : null)
              }
            >
              <SelectTrigger aria-label='Price history symbol' className='w-full sm:w-48'>
                <SelectValue placeholder='Select a symbol' />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {availableHistorySymbols.map((symbol) => (
                    <SelectItem key={symbol} value={symbol}>
                      {symbol}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent>
            {selectedHistorySymbol && selectedPriceHistory.length > 0 ? (
              <div className='flex flex-col gap-2'>
                <p className='text-sm text-muted-foreground'>
                  {formatDate(selectedPriceHistory[0].date)} –{' '}
                  {formatDate(selectedPriceHistory[selectedPriceHistory.length - 1].date)} ·{' '}
                  {selectedPriceHistory.length.toLocaleString()} daily closes
                </p>
                <ChartContainer config={symbolPriceChartConfig} className='aspect-auto h-80 w-full'>
                  <AreaChart
                    data={selectedPriceHistory}
                    margin={{ top: 12, right: 12, bottom: 0, left: 8 }}
                  >
                    <defs>
                      <linearGradient id='symbol-price-gradient' x1='0' y1='0' x2='0' y2='1'>
                        <stop offset='0%' stopColor='var(--color-close)' stopOpacity={0.3} />
                        <stop offset='100%' stopColor='var(--color-close)' stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray='3 3' />
                    <XAxis
                      dataKey='date'
                      ticks={yearTicks}
                      interval={0}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={formatYear}
                      minTickGap={24}
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      width={76}
                      tickFormatter={formatCompactCurrency}
                    />
                    <ChartTooltip
                      cursor={false}
                      content={
                        <ChartTooltipContent
                          indicator='dot'
                          labelFormatter={(label) =>
                            formatDateTime(
                              selectedPriceTimestampByDate.get(String(label)) ??
                                `${String(label)}T00:00:00.000Z`
                            )
                          }
                          formatter={(value) => formatUnitPrice(Number(value))}
                        />
                      }
                    />
                    <Area
                      dataKey='close'
                      type='monotone'
                      stroke='var(--color-close)'
                      strokeWidth={2}
                      fill='url(#symbol-price-gradient)'
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ChartContainer>
              </div>
            ) : (
              <Empty className='min-h-56'>
                <EmptyHeader>
                  <EmptyMedia variant='icon'>
                    <Icons.trendingUp />
                  </EmptyMedia>
                  <EmptyTitle>
                    {availableHistorySymbols.length === 0
                      ? 'No local price history available'
                      : selectedHistorySymbol
                        ? 'No history available for this symbol'
                        : 'Select a symbol to view its history'}
                  </EmptyTitle>
                  <EmptyDescription>
                    {availableHistorySymbols.length === 0
                      ? 'Download local price files to make symbols available here.'
                      : 'Only one symbol is shown at a time. The graph includes every daily close in its local file.'}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </CardContent>
        </Card>

        <footer className='flex flex-col gap-2 text-xs text-muted-foreground'>
          <Separator />
          <span>
            Risk targets use historical covariance and are estimates, not guarantees or personalized
            financial advice.
          </span>
          <span>
            Local portfolio settings are stored in browser localStorage. Market history is read from
            local CSV files only.
          </span>
        </footer>
        <PositionDialog
          key={editingPosition?.id ?? 'new-position'}
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) {
              setEditingPosition(undefined);
            }
          }}
          position={editingPosition}
          availableSymbols={availableHistorySymbols}
          onSave={savePosition}
        />
      </PageContainer>
    </main>
  );
}

function SummaryCard({
  label,
  value,
  caption,
  icon,
  valueClassName
}: {
  label: string;
  value: string;
  caption: string;
  icon: ReactNode;
  valueClassName?: string;
}) {
  return (
    <Card>
      <CardHeader className='flex flex-row items-center justify-between gap-2 pb-2'>
        <CardDescription>{label}</CardDescription>
        <span className='text-muted-foreground'>{icon}</span>
      </CardHeader>
      <CardContent className='flex flex-col gap-1'>
        <div className={cn('text-2xl font-semibold tabular-nums', valueClassName)}>{value}</div>
        <p className='text-xs text-muted-foreground'>{caption}</p>
      </CardContent>
    </Card>
  );
}

function formatCurrency(value: number): string {
  return CURRENCY_FORMATTER.format(value);
}

function formatUnitPrice(value: number): string {
  return UNIT_PRICE_FORMATTER.format(value);
}

function formatQuantity(value: number): string {
  return QUANTITY_FORMATTER.format(value);
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function formatSignedPercentagePoints(value: number): string {
  const percentagePoints = value * 100;
  return `${percentagePoints > 0 ? '+' : ''}${percentagePoints.toFixed(1)}`;
}

function formatCompactCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(value);
}

function formatDate(value: string): string {
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  });
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short'
  });
}

function formatShortDate(value: string): string {
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  });
}

function formatYear(value: string): string {
  return value.slice(0, 4);
}

function gainClass(value: number): string {
  if (value > 0) {
    return 'text-primary';
  }
  if (value < 0) {
    return 'text-destructive';
  }
  return 'text-muted-foreground';
}
