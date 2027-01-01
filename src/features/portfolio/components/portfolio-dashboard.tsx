'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Area, AreaChart, CartesianGrid, Pie, PieChart, XAxis, YAxis } from 'recharts';
import { Icons } from '@/components/icons';
import PageContainer from '@/components/layout/page-container';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { PositionSheet } from './position-sheet';
import {
  getMinimumVarianceAllocation,
  getPortfolioHistory,
  getPositionQuote
} from '../lib/analytics';
import { portfolioStorageSchema } from '../schemas/position';
import type { LookbackYears, PortfolioPosition, PortfolioPriceHistory } from '../types';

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
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});
const QUANTITY_FORMATTER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 });
const TRADE_QUANTITY_FORMATTER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });
const portfolioChartConfig = {
  value: { label: 'Portfolio value', color: 'var(--chart-1)' }
} satisfies ChartConfig;
const allocationChartConfig = {
  value: { label: 'Value', color: 'var(--chart-1)' }
} satisfies ChartConfig;
const progressColorClasses = [
  '[&_[data-slot=progress-indicator]]:bg-chart-1',
  '[&_[data-slot=progress-indicator]]:bg-chart-2',
  '[&_[data-slot=progress-indicator]]:bg-chart-3',
  '[&_[data-slot=progress-indicator]]:bg-chart-4',
  '[&_[data-slot=progress-indicator]]:bg-chart-5'
] as const;
const allocationColorClasses = [
  'bg-chart-1',
  'bg-chart-2',
  'bg-chart-3',
  'bg-chart-4',
  'bg-chart-5'
] as const;
const holdingsHeaderCellClassName =
  'h-14 px-4 text-sm font-semibold text-muted-foreground xl:text-base';
const holdingsTextCellClassName = 'px-4 py-6 text-sm xl:text-base';
const holdingsNumericCellClassName = 'px-4 py-6 text-right text-sm tabular-nums xl:text-base';

interface PortfolioDashboardProps {
  priceHistory: PortfolioPriceHistory;
  version: string;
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

interface HistoryValue {
  date: string;
  value: number;
}

export function PortfolioDashboard({ priceHistory, version }: PortfolioDashboardProps) {
  const router = useRouter();
  const [positions, setPositions] = useState<PortfolioPosition[]>([]);
  const [lookbackYears, setLookbackYears] = useState<LookbackYears>(3);
  const [selectedPerformance, setSelectedPerformance] = useState('portfolio');
  const [storageReady, setStorageReady] = useState(false);
  const [storageCanPersist, setStorageCanPersist] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [positionSheetOpen, setPositionSheetOpen] = useState(false);
  const [editingPosition, setEditingPosition] = useState<PortfolioPosition>();
  const [deletingPosition, setDeletingPosition] = useState<PortfolioPosition>();
  const [isRefreshing, startRefresh] = useTransition();

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved !== null) {
        const parsed = portfolioStorageSchema.safeParse(JSON.parse(saved));
        if (!parsed.success) {
          throw new Error('Saved portfolio data has an invalid format.');
        }
        // oxlint-disable-next-line react/set-state-in-effect -- hydrate browser storage after the server-rendered shell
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
      // oxlint-disable-next-line react/set-state-in-effect -- reflect the localStorage write outcome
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
  const estimatedCashShortfall = Math.max(
    0,
    allocationRows.reduce((cash, row) => cash + (row.tradeValue ?? 0), 0)
  );
  const performanceData = useMemo<HistoryValue[]>(() => {
    if (selectedPerformance === 'portfolio') {
      return portfolioHistory;
    }

    const position = positions.find((item) => item.symbol === selectedPerformance);
    const history = (priceHistory[selectedPerformance] ?? []).toSorted((left, right) =>
      left.date.localeCompare(right.date)
    );
    const latestDate = history.at(-1)?.date;
    if (!position || !latestDate) {
      return [];
    }

    const cutoff = new Date(`${latestDate}T00:00:00.000Z`);
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() - lookbackYears);
    const cutoffDate = cutoff.toISOString().slice(0, 10);

    return history
      .filter((point) => point.date >= cutoffDate)
      .map((point) => ({ date: point.date, value: point.close * position.quantity }));
  }, [lookbackYears, positions, portfolioHistory, priceHistory, selectedPerformance]);
  const allocationPieData = allocationRows
    .filter((row) => row.currentValue !== null && row.currentValue > 0)
    .map((row, index) => ({
      id: row.position.id,
      symbol: row.position.symbol,
      value: row.currentValue,
      fill: `var(--chart-${(index % 5) + 1})`
    }));

  function savePosition(position: PortfolioPosition): boolean {
    const previousSymbol = positions.find((item) => item.id === position.id)?.symbol;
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
    if (previousSymbol === selectedPerformance && previousSymbol !== position.symbol) {
      setSelectedPerformance(position.symbol);
    }
    setStorageError(null);
    setStorageCanPersist(true);
    return true;
  }

  function removePosition(id: string) {
    setPositions((current) => current.filter((position) => position.id !== id));
    setStorageError(null);
    setStorageCanPersist(true);
    if (positions.find((position) => position.id === id)?.symbol === selectedPerformance) {
      setSelectedPerformance('portfolio');
    }
  }

  function resetPortfolio() {
    setPositions([]);
    setSelectedPerformance('portfolio');
    setStorageError(null);
    setStorageCanPersist(true);
    setResetDialogOpen(false);
  }

  function openAddSheet() {
    setEditingPosition(undefined);
    setPositionSheetOpen(true);
  }

  function openEditSheet(position: PortfolioPosition) {
    setEditingPosition(position);
    setPositionSheetOpen(true);
  }

  function changeLookback(value: string | null) {
    if (value === '1' || value === '3' || value === '5') {
      setLookbackYears(value === '1' ? 1 : value === '3' ? 3 : 5);
      setStorageError(null);
      setStorageCanPersist(true);
    }
  }

  function requestPriceReload() {
    toast('Reload local price files?', {
      description: 'The latest CSV files will be read from data/prices/.',
      action: {
        label: 'Reload',
        onClick: () => startRefresh(() => router.refresh())
      }
    });
  }

  return (
    <main className='min-h-dvh bg-background'>
      <PageContainer
        className='mx-auto w-full max-w-7xl gap-6 lg:px-8 lg:py-10'
        pageTitle='Portfolio'
        pageDescription={`${positions.length} holding${positions.length === 1 ? '' : 's'} · stored in this browser · Version ${version}`}
        pageHeaderClassName='relative overflow-hidden rounded-xl border bg-card/70 p-5'
        pageHeaderStyle={{
          backgroundImage:
            'radial-gradient(color-mix(in oklab, var(--muted-foreground) 14%, transparent) 1px, transparent 1px)',
          backgroundSize: '18px 18px'
        }}
        pageHeaderAction={
          <>
            <ToggleGroup
              variant='outline'
              size='sm'
              spacing={0}
              value={[String(lookbackYears)]}
              onValueChange={(value) => changeLookback(value[0] ?? null)}
              aria-label='History window'
              disabled={!storageReady}
            >
              <ToggleGroupItem className='min-h-11 sm:min-h-7' value='1'>
                1Y
              </ToggleGroupItem>
              <ToggleGroupItem className='min-h-11 sm:min-h-7' value='3'>
                3Y
              </ToggleGroupItem>
              <ToggleGroupItem className='min-h-11 sm:min-h-7' value='5'>
                5Y
              </ToggleGroupItem>
            </ToggleGroup>
            <Button
              variant='outline'
              className='min-h-11 sm:min-h-8'
              disabled={isRefreshing || !storageReady}
              onClick={requestPriceReload}
            >
              {isRefreshing ? (
                <Icons.spinner className='animate-spin' data-icon='inline-start' />
              ) : (
                <Icons.refresh data-icon='inline-start' />
              )}
              {isRefreshing ? 'Reloading' : 'Reload prices'}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    className='size-11 sm:size-8'
                    variant='outline'
                    size='icon'
                    aria-label='Portfolio actions'
                  />
                }
              >
                <Icons.ellipsis />
              </DropdownMenuTrigger>
              <DropdownMenuContent align='end'>
                <DropdownMenuItem
                  disabled={!storageReady || positions.length === 0}
                  onClick={() => setResetDialogOpen(true)}
                >
                  <Icons.trash data-icon='inline-start' />
                  Reset portfolio
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button className='min-h-11 sm:min-h-8' disabled={!storageReady} onClick={openAddSheet}>
              <Icons.add data-icon='inline-start' />
              Add investment
            </Button>
          </>
        }
      >
        <AlertDialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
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
              <AlertDialogAction variant='destructive' onClick={resetPortfolio}>
                Clear portfolio
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog
          open={deleteDialogOpen}
          onOpenChange={(open) => {
            setDeleteDialogOpen(open);
            if (!open) {
              setDeletingPosition(undefined);
            }
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove this investment?</AlertDialogTitle>
              <AlertDialogDescription>
                {deletingPosition?.symbol} will be removed from this browser’s portfolio. Your local
                price files will not be changed.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant='destructive'
                onClick={() => {
                  if (deletingPosition) {
                    removePosition(deletingPosition.id);
                  }
                  setDeleteDialogOpen(false);
                }}
              >
                Remove investment
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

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
            <TooltipProvider delay={200}>
              <section
                id='portfolio-content'
                tabIndex={-1}
                className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'
              >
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
                  className='border-primary/30 bg-primary/5'
                  valueClassName='text-3xl'
                />
                <SummaryCard
                  label='Unrealized gain / loss'
                  value={unrealizedGain === null ? '—' : formatSignedCurrency(unrealizedGain)}
                  valueClassName={unrealizedGain === null ? undefined : gainClass(unrealizedGain)}
                  detail={
                    unrealizedGain === null ? null : (
                      <Badge variant='secondary' className={cn('w-fit', gainClass(unrealizedGain))}>
                        {unrealizedGain < 0 ? '▼ ' : unrealizedGain > 0 ? '▲ ' : ''}
                        {formatPercent(costBasis > 0 ? Math.abs(unrealizedGain / costBasis) : 0)}
                      </Badge>
                    )
                  }
                  caption='Since purchase'
                />
                <SummaryCard
                  label='Cost basis'
                  value={positions.length > 0 ? formatCurrency(costBasis) : '—'}
                  caption='Average cost method'
                />
                <SummaryCard
                  label={
                    <span className='flex items-center gap-1.5'>
                      Annualized risk
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <button
                              type='button'
                              aria-label='About annualized risk'
                              className='size-11 shrink-0 rounded-full text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-5'
                            />
                          }
                        >
                          <Icons.info className='size-4' />
                        </TooltipTrigger>
                        <TooltipContent>
                          Historical annualized volatility estimated from aligned daily returns. It
                          is not a forecast.
                        </TooltipContent>
                      </Tooltip>
                    </span>
                  }
                  value={
                    minimumVariance.annualizedVolatility === null
                      ? '—'
                      : formatPercent(minimumVariance.annualizedVolatility / 100)
                  }
                  caption={`${minimumVariance.observations.toLocaleString()} daily returns`}
                />
              </section>
            </TooltipProvider>

            <section className='grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(20rem,0.8fr)]'>
              <Card className='min-w-0'>
                <CardHeader className='gap-4 sm:flex-row sm:items-start sm:justify-between'>
                  <div className='flex flex-col gap-1'>
                    <CardTitle>Value of today’s holdings</CardTitle>
                    <CardDescription>Current units at past daily closes</CardDescription>
                  </div>
                  <Tabs
                    value={selectedPerformance}
                    onValueChange={(value) => {
                      if (value) {
                        setSelectedPerformance(value);
                      }
                    }}
                  >
                    <TabsList className='h-auto min-h-11 max-w-full flex-wrap justify-start sm:h-8 sm:min-h-8'>
                      <TabsTrigger className='min-h-11 sm:min-h-7' value='portfolio'>
                        Portfolio
                      </TabsTrigger>
                      {positions.map((position) => (
                        <TabsTrigger
                          className='min-h-11 sm:min-h-7'
                          key={position.id}
                          value={position.symbol}
                        >
                          {position.symbol}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </Tabs>
                </CardHeader>
                <CardContent>
                  {performanceData.length > 1 ? (
                    <ChartContainer
                      config={portfolioChartConfig}
                      className='aspect-auto h-72 w-full'
                    >
                      <AreaChart
                        accessibilityLayer
                        data={performanceData}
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
                          tickFormatter={formatShortDate}
                        />
                        <YAxis
                          tickLine={false}
                          axisLine={false}
                          width={72}
                          tickFormatter={formatCompactCurrency}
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

              <Card className='min-w-0'>
                <CardHeader>
                  <CardTitle>Where your money is</CardTitle>
                  <CardDescription>Current portfolio allocation</CardDescription>
                </CardHeader>
                <CardContent className='flex flex-col gap-5'>
                  {allPricesAvailable && allocationPieData.length > 0 ? (
                    <>
                      <div className='relative mx-auto w-full max-w-64'>
                        <ChartContainer
                          config={allocationChartConfig}
                          className='aspect-square w-full'
                        >
                          <PieChart accessibilityLayer>
                            <ChartTooltip
                              content={
                                <ChartTooltipContent
                                  hideLabel
                                  formatter={(value) => formatCurrency(Number(value))}
                                />
                              }
                            />
                            <Pie
                              data={allocationPieData}
                              dataKey='value'
                              nameKey='symbol'
                              innerRadius='68%'
                              outerRadius='92%'
                              paddingAngle={2}
                              strokeWidth={0}
                            ></Pie>
                          </PieChart>
                        </ChartContainer>
                        <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center'>
                          <span className='text-xl font-semibold tabular-nums'>
                            {formatCurrency(marketValue)}
                          </span>
                          <span className='text-xs text-muted-foreground'>
                            {positions.length} {positions.length === 1 ? 'holding' : 'holdings'}
                          </span>
                        </div>
                      </div>
                      <ul className='flex flex-col gap-3'>
                        {allocationRows.map((row, index) => (
                          <li
                            key={row.position.id}
                            className='flex items-center justify-between gap-3 text-sm'
                          >
                            <span className='flex min-w-0 items-center gap-2'>
                              <span
                                aria-hidden='true'
                                className='size-2.5 shrink-0 rounded-full'
                                style={{ backgroundColor: `var(--chart-${(index % 5) + 1})` }}
                              />
                              <span className='truncate'>{row.position.symbol}</span>
                            </span>
                            <span className='tabular-nums'>
                              {row.actualWeight === null ? '—' : formatPercent(row.actualWeight)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <Empty className='min-h-56'>
                      <EmptyHeader>
                        <EmptyMedia variant='icon'>
                          <Icons.product />
                        </EmptyMedia>
                        <EmptyTitle>Allocation unavailable</EmptyTitle>
                        <EmptyDescription>
                          Add holdings with available local prices to see your allocation.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  )}
                </CardContent>
              </Card>
            </section>

            <Card>
              <CardHeader className='flex flex-row flex-wrap items-center justify-between gap-2'>
                <CardTitle className='text-lg font-semibold'>Holdings</CardTitle>
                {pricesUpdatedAt && (
                  <p className='text-sm text-muted-foreground'>
                    Prices through {formatDate(pricesUpdatedAt)}
                  </p>
                )}
              </CardHeader>
              <CardContent className='flex flex-col gap-4'>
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
                    <Button className='min-h-11 sm:min-h-8' onClick={openAddSheet}>
                      <Icons.add data-icon='inline-start' />
                      Add your first investment
                    </Button>
                  </Empty>
                ) : (
                  <>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className={holdingsHeaderCellClassName}>Symbol</TableHead>
                          <TableHead className={cn(holdingsHeaderCellClassName, 'text-right')}>
                            Units
                          </TableHead>
                          <TableHead className={cn(holdingsHeaderCellClassName, 'text-right')}>
                            Avg. cost
                          </TableHead>
                          <TableHead className={cn(holdingsHeaderCellClassName, 'text-right')}>
                            Last close
                          </TableHead>
                          <TableHead className={cn(holdingsHeaderCellClassName, 'text-right')}>
                            Day
                          </TableHead>
                          <TableHead className={cn(holdingsHeaderCellClassName, 'text-right')}>
                            Value
                          </TableHead>
                          <TableHead className={cn(holdingsHeaderCellClassName, 'text-right')}>
                            Gain / loss
                          </TableHead>
                          <TableHead className={cn(holdingsHeaderCellClassName, 'text-right')}>
                            Weight
                          </TableHead>
                          <TableHead className={cn(holdingsHeaderCellClassName, 'w-12')}>
                            <span className='sr-only'>Actions</span>
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {positions.map((position) => {
                          const quote = quoteBySymbol.get(position.symbol);
                          const value = quote ? quote.close * position.quantity : null;
                          const positionCostBasis = position.averageCost * position.quantity;
                          const gain = value === null ? null : value - positionCostBasis;
                          const dailyChange =
                            quote?.previousClose && quote.previousClose > 0
                              ? quote.close / quote.previousClose - 1
                              : null;
                          const weight = allocationRows.find(
                            (row) => row.position.id === position.id
                          )?.actualWeight;
                          const allocationColorIndex = allocationRows.findIndex(
                            (row) => row.position.id === position.id
                          );

                          return (
                            <TableRow key={position.id}>
                              <TableCell className={holdingsTextCellClassName}>
                                <div className='flex min-w-0 items-center gap-2'>
                                  <span
                                    aria-hidden='true'
                                    className={cn(
                                      'size-2.5 shrink-0 rounded-full',
                                      allocationColorClasses[
                                        Math.max(0, allocationColorIndex) %
                                          allocationColorClasses.length
                                      ]
                                    )}
                                  />
                                  <span className='font-semibold'>{position.symbol}</span>
                                </div>
                                {position.notes && (
                                  <span className='mt-1 block max-w-40 truncate text-xs text-muted-foreground'>
                                    {position.notes}
                                  </span>
                                )}
                              </TableCell>
                              <TableCell className={holdingsNumericCellClassName}>
                                {formatQuantity(position.quantity)}
                              </TableCell>
                              <TableCell className={holdingsNumericCellClassName}>
                                {formatUnitPrice(position.averageCost)}
                              </TableCell>
                              <TableCell className={holdingsNumericCellClassName}>
                                {quote ? (
                                  <span className='inline-flex items-center justify-end gap-1.5'>
                                    {formatQuote(quote.close)}
                                    {quote.date !== pricesUpdatedAt && (
                                      <Badge
                                        variant='outline'
                                        className='rounded-full border-chart-1 px-2 py-0 text-xs text-chart-1'
                                      >
                                        {formatShortDate(quote.date)}
                                      </Badge>
                                    )}
                                  </span>
                                ) : (
                                  <span className='text-muted-foreground'>Missing file</span>
                                )}
                              </TableCell>
                              <TableCell
                                className={cn(
                                  holdingsNumericCellClassName,
                                  dailyChange === null
                                    ? 'text-muted-foreground'
                                    : gainClass(dailyChange)
                                )}
                              >
                                {dailyChange === null ? '—' : formatSignedPercent(dailyChange)}
                              </TableCell>
                              <TableCell className={holdingsNumericCellClassName}>
                                {value === null ? '—' : formatCurrency(value)}
                              </TableCell>
                              <TableCell
                                className={cn(
                                  holdingsNumericCellClassName,
                                  gain === null ? 'text-muted-foreground' : gainClass(gain)
                                )}
                              >
                                {gain === null
                                  ? '—'
                                  : `${formatSignedCurrency(gain)}${
                                      positionCostBasis > 0
                                        ? ` (${formatPercent(gain / positionCostBasis)})`
                                        : ''
                                    }`}
                              </TableCell>
                              <TableCell className={holdingsNumericCellClassName}>
                                {weight === null || weight === undefined
                                  ? '—'
                                  : formatPercent(weight)}
                              </TableCell>
                              <TableCell className='px-4 py-6'>
                                <DropdownMenu>
                                  <DropdownMenuTrigger
                                    render={
                                      <Button
                                        variant='ghost'
                                        className='size-11 sm:size-8'
                                        size='icon'
                                        aria-label={`Actions for ${position.symbol}`}
                                      />
                                    }
                                  >
                                    <Icons.ellipsis />
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align='end'>
                                    <DropdownMenuItem onClick={() => openEditSheet(position)}>
                                      <Icons.edit data-icon='inline-start' />
                                      Edit
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      variant='destructive'
                                      onClick={() => {
                                        setDeletingPosition(position);
                                        setDeleteDialogOpen(true);
                                      }}
                                    >
                                      <Icons.trash data-icon='inline-start' />
                                      Remove
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                    <p className='text-xs text-muted-foreground lg:hidden'>
                      Scroll horizontally to view all holding details.
                    </p>
                    {missingSymbols.length > 0 && (
                      <Alert>
                        <Icons.info />
                        <AlertDescription>
                          Missing local history for {missingSymbols.join(', ')}. Run the price
                          updater, then reload local prices.
                        </AlertDescription>
                      </Alert>
                    )}
                  </>
                )}
              </CardContent>
            </Card>

            <section className='grid gap-4 xl:grid-cols-[minmax(0,1.42fr)_minmax(20rem,1fr)]'>
              <Card>
                <CardHeader>
                  <CardTitle>Current vs minimum-variance target</CardTitle>
                  <CardDescription>Bar = today. White marker = target.</CardDescription>
                </CardHeader>
                <CardContent className='flex flex-col gap-5'>
                  {minimumVariance.unavailableReason ? (
                    <p className='rounded-lg bg-muted p-4 text-sm text-muted-foreground'>
                      {minimumVariance.unavailableReason}
                    </p>
                  ) : (
                    <>
                      {allocationRows.map((row, index) => {
                        const driftPoints = row.drift === null ? null : Math.abs(row.drift) * 100;
                        const target = Math.min(100, Math.max(0, (row.targetWeight ?? 0) * 100));
                        const isUnderTarget = row.drift !== null && row.drift < 0;
                        return (
                          <div key={row.position.id} className='flex flex-col gap-2'>
                            <div className='flex flex-wrap items-center justify-between gap-2 text-sm'>
                              <span className='font-medium'>{row.position.symbol}</span>
                              <span className='flex min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-1 tabular-nums'>
                                {row.actualWeight === null ? '—' : formatPercent(row.actualWeight)}{' '}
                                <span className='text-muted-foreground'>→</span>{' '}
                                {row.targetWeight === null ? '—' : formatPercent(row.targetWeight)}
                                {driftPoints !== null && (
                                  <Badge
                                    variant='secondary'
                                    className={cn(
                                      'ml-1 rounded-full px-3 py-1 font-medium',
                                      isUnderTarget
                                        ? 'bg-chart-2/10 text-chart-2'
                                        : 'bg-chart-1/10 text-chart-1'
                                    )}
                                  >
                                    {isUnderTarget ? 'Under' : 'Over'} {driftPoints.toFixed(1)} pp
                                  </Badge>
                                )}
                              </span>
                            </div>
                            <div className='relative'>
                              <Progress
                                aria-label={`${row.position.symbol} current weight`}
                                value={(row.actualWeight ?? 0) * 100}
                                className={cn(
                                  '[&_[data-slot=progress-track]]:h-2.5 [&_[data-slot=progress-track]]:bg-muted',
                                  progressColorClasses[index % progressColorClasses.length]
                                )}
                              />
                              {row.targetWeight !== null && (
                                <span
                                  aria-hidden='true'
                                  className='absolute top-1/2 h-8 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground shadow'
                                  style={{ left: `${target}%` }}
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                      <p className='text-xs text-muted-foreground'>
                        {minimumVariance.observations.toLocaleString()} daily returns
                        {minimumVariance.startDate && minimumVariance.endDate
                          ? `, ${formatDate(minimumVariance.startDate)} to ${formatDate(minimumVariance.endDate)}`
                          : ''}
                        . Historical risk is not a forecast.
                      </p>
                    </>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Trades to reach target</CardTitle>
                  <CardDescription>
                    Sales cover the buys: {formatCurrency(estimatedCashShortfall)} extra cash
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
                    <ItemGroup className='gap-3'>
                      {rebalanceSteps.map((row) => {
                        const isBuy = row.tradeValue !== null && row.tradeValue > 0;
                        const quote = quoteBySymbol.get(row.position.symbol);
                        const isStaleQuote = Boolean(
                          quote && pricesUpdatedAt && quote.date !== pricesUpdatedAt
                        );
                        const sellsWholePosition =
                          !isBuy &&
                          Math.abs((row.tradeQuantity ?? 0) - row.position.quantity) < 1e-8;
                        return (
                          <Item key={row.position.id} variant='outline' className='gap-4 px-4 py-3'>
                            <Badge
                              variant='secondary'
                              className={cn(
                                'min-w-14 justify-center rounded-md px-3 py-1 font-semibold',
                                isBuy ? 'bg-chart-2/10 text-chart-2' : 'bg-chart-1/10 text-chart-1'
                              )}
                            >
                              {isBuy ? 'BUY' : 'SELL'}
                            </Badge>
                            <ItemContent className='min-w-0'>
                              <ItemTitle className='whitespace-nowrap text-base font-semibold'>
                                {formatTradeQuantity(Math.abs(row.tradeQuantity ?? 0))}{' '}
                                {row.position.symbol}
                              </ItemTitle>
                              <ItemDescription
                                className={cn(
                                  'line-clamp-none',
                                  isBuy && isStaleQuote ? 'text-chart-1' : undefined
                                )}
                              >
                                {isBuy && isStaleQuote && quote
                                  ? `Priced ${formatShortDate(quote.date)}, check first`
                                  : sellsWholePosition
                                    ? 'All of this holding'
                                    : isBuy
                                      ? 'Review units and fees before trading'
                                      : 'Sell part of this holding'}
                              </ItemDescription>
                            </ItemContent>
                            <span className='ml-auto shrink-0 text-base font-semibold tabular-nums'>
                              {formatCurrency(Math.abs(row.tradeValue ?? 0))}
                            </span>
                          </Item>
                        );
                      })}
                    </ItemGroup>
                  )}
                  <Alert className='rounded-xl border-transparent bg-muted/50 px-4 py-3 text-muted-foreground'>
                    <AlertDescription className='text-sm leading-relaxed'>
                      Estimates exclude fees, taxes, slippage, and minimum trade sizes. Review
                      before placing any order.
                    </AlertDescription>
                  </Alert>
                </CardContent>
              </Card>
            </section>
          </>
        )}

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
        <PositionSheet
          key={editingPosition?.id ?? 'new-position'}
          open={positionSheetOpen}
          onOpenChange={(open) => {
            setPositionSheetOpen(open);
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
  detail,
  className,
  valueClassName
}: {
  label: ReactNode;
  value: string;
  caption: string;
  detail?: ReactNode;
  className?: string;
  valueClassName?: string;
}) {
  return (
    <Card className={cn('transition-shadow hover:shadow-md', className)}>
      <CardHeader className='pb-2'>
        <CardDescription>{label}</CardDescription>
      </CardHeader>
      <CardContent className='flex flex-col gap-2'>
        <div className={cn('text-2xl font-semibold tabular-nums', valueClassName)}>{value}</div>
        {detail}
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

function formatQuote(value: number): string {
  const maximumFractionDigits = value >= 1000 ? 2 : value >= 1 ? 4 : 8;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: Math.min(2, maximumFractionDigits),
    maximumFractionDigits
  }).format(value);
}

function formatQuantity(value: number): string {
  return QUANTITY_FORMATTER.format(value);
}

function formatTradeQuantity(value: number): string {
  return TRADE_QUANTITY_FORMATTER.format(value);
}

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function formatSignedPercent(value: number): string {
  return `${value > 0 ? '+' : ''}${formatPercent(value)}`;
}

function formatSignedCurrency(value: number): string {
  return `${value > 0 ? '+' : ''}${formatCurrency(value)}`;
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

function gainClass(value: number): string {
  if (value > 0) {
    return 'text-positive';
  }
  if (value < 0) {
    return 'text-destructive';
  }
  return 'text-muted-foreground';
}
