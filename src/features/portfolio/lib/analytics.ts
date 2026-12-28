import type {
  LookbackYears,
  MinimumVarianceAllocation,
  PortfolioHistoryPoint,
  PortfolioPosition,
  PortfolioPriceHistory,
  PositionQuote
} from '../types';

interface AlignedPriceRow {
  date: string;
  prices: number[];
}

interface DailyReturnRow {
  date: string;
  returns: number[];
}

const MINIMUM_RETURN_OBSERVATIONS = 30;
const CALENDAR_DAYS_PER_YEAR = 365.25;

export function getPositionQuote(
  history: PortfolioPriceHistory[string] | undefined
): PositionQuote | null {
  if (!history?.length) {
    return null;
  }

  const points = history.filter((point) => point.close > 0).toSorted((a, b) =>
    a.date.localeCompare(b.date)
  );
  const latest = points.at(-1);

  if (!latest) {
    return null;
  }

  return {
    close: latest.close,
    date: latest.date,
    ...(points.length > 1 ? { previousClose: points.at(-2)?.close } : {})
  };
}

export function getPortfolioHistory(
  positions: PortfolioPosition[],
  history: PortfolioPriceHistory,
  years: LookbackYears
): PortfolioHistoryPoint[] {
  const symbols = positions.map((position) => position.symbol);
  const rows = getAlignedPriceRows(symbols, history);
  const cutoff = getCutoffDate(rows.at(-1)?.date, years);

  return rows
    .filter((row) => !cutoff || row.date >= cutoff)
    .map((row) => ({
      date: row.date,
      value: row.prices.reduce(
        (total, close, index) => total + close * positions[index].quantity,
        0
      )
    }));
}

export function getMinimumVarianceAllocation(
  positions: PortfolioPosition[],
  history: PortfolioPriceHistory,
  years: LookbackYears
): MinimumVarianceAllocation {
  const symbols = [...new Set(positions.map((position) => position.symbol))].toSorted();

  if (symbols.length === 0) {
    return unavailableAllocation('Add investments to calculate a target allocation.');
  }

  const missingSymbols = symbols.filter((symbol) => !getPositionQuote(history[symbol]));
  if (missingSymbols.length > 0) {
    return unavailableAllocation(
      `Local price history is missing for ${missingSymbols.join(', ')}.`
    );
  }

  const priceRows = getAlignedPriceRows(symbols, history);
  const cutoff = getCutoffDate(priceRows.at(-1)?.date, years);
  const returns = getDailyReturns(priceRows).filter((row) => !cutoff || row.date >= cutoff);

  if (returns.length < MINIMUM_RETURN_OBSERVATIONS) {
    return {
      ...unavailableAllocation(
        `At least ${MINIMUM_RETURN_OBSERVATIONS} aligned daily returns are needed. ` +
          'Run the price updater for more history.'
      ),
      observations: returns.length
    };
  }

  const covariance = getSampleCovariance(returns.map((row) => row.returns), symbols.length);
  const weights = solveLongOnlyMinimumVariance(covariance);
  const variance = portfolioVariance(weights, covariance);
  const startDate = returns[0].date;
  const endDate = returns[returns.length - 1].date;
  const elapsedDays =
    (Date.parse(`${endDate}T00:00:00.000Z`) -
      Date.parse(`${startDate}T00:00:00.000Z`)) /
    (24 * 60 * 60 * 1000);
  const observationsPerYear =
    elapsedDays > 0 ? (returns.length * CALENDAR_DAYS_PER_YEAR) / elapsedDays : 252;

  return {
    targetWeights: Object.fromEntries(symbols.map((symbol, index) => [symbol, weights[index]])),
    observations: returns.length,
    annualizedVolatility:
      Math.sqrt(Math.max(0, variance) * observationsPerYear) * 100,
    startDate,
    endDate
  };
}

function unavailableAllocation(reason: string): MinimumVarianceAllocation {
  return {
    targetWeights: {},
    observations: 0,
    annualizedVolatility: null,
    unavailableReason: reason
  };
}

function getAlignedPriceRows(
  symbols: string[],
  history: PortfolioPriceHistory
): AlignedPriceRow[] {
  if (symbols.length === 0) {
    return [];
  }

  const priceMaps = symbols.map((symbol) => {
    const points = history[symbol] ?? [];
    return new Map(points.map((point) => [point.date, point.close]));
  });
  const dates = [...new Set(priceMaps.flatMap((prices) => [...prices.keys()]))].toSorted();
  const latestPrices: Array<number | undefined> = symbols.map(() => undefined);
  const rows: AlignedPriceRow[] = [];

  for (const date of dates) {
    priceMaps.forEach((prices, index) => {
      const close = prices.get(date);
      if (close !== undefined && close > 0) {
        latestPrices[index] = close;
      }
    });

    if (latestPrices.every((price): price is number => price !== undefined)) {
      rows.push({ date, prices: latestPrices.slice() as number[] });
    }
  }

  return rows;
}

function getCutoffDate(latestDate: string | undefined, years: LookbackYears): string | null {
  if (!latestDate) {
    return null;
  }

  const cutoff = new Date(`${latestDate}T00:00:00.000Z`);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - years);
  return cutoff.toISOString().slice(0, 10);
}

function getDailyReturns(priceRows: AlignedPriceRow[]): DailyReturnRow[] {
  const returns: DailyReturnRow[] = [];

  for (let index = 1; index < priceRows.length; index += 1) {
    const previous = priceRows[index - 1];
    const current = priceRows[index];
    returns.push({
      date: current.date,
      returns: current.prices.map((price, assetIndex) => price / previous.prices[assetIndex] - 1)
    });
  }

  return returns;
}

function getSampleCovariance(returns: number[][], assetCount: number): number[][] {
  const means = Array.from({ length: assetCount }, (_, assetIndex) =>
    returns.reduce((total, row) => total + row[assetIndex], 0) / returns.length
  );

  return Array.from({ length: assetCount }, (_, rowIndex) =>
    Array.from({ length: assetCount }, (_, columnIndex) => {
      const sum = returns.reduce(
        (total, row) =>
          total + (row[rowIndex] - means[rowIndex]) * (row[columnIndex] - means[columnIndex]),
        0
      );
      return sum / (returns.length - 1);
    })
  );
}

function solveLongOnlyMinimumVariance(covariance: number[][]): number[] {
  const assetCount = covariance.length;
  const trace = covariance.reduce((sum, row, index) => sum + row[index], 0);

  if (trace <= Number.EPSILON) {
    return Array.from({ length: assetCount }, () => 1 / assetCount);
  }

  const stepSize = 1 / (2 * trace);
  let weights = Array.from({ length: assetCount }, () => 1 / assetCount);

  for (let iteration = 0; iteration < 10_000; iteration += 1) {
    const gradient = covariance.map(
      (row) => 2 * row.reduce((sum, value, index) => sum + value * weights[index], 0)
    );
    const nextWeights = projectOntoSimplex(
      weights.map((weight, index) => weight - stepSize * gradient[index])
    );
    const maxChange = Math.max(
      ...weights.map((weight, index) => Math.abs(weight - nextWeights[index]))
    );
    weights = nextWeights;

    if (maxChange < 1e-10) {
      break;
    }
  }

  return weights;
}

function projectOntoSimplex(values: number[]): number[] {
  const sorted = values.toSorted((a, b) => b - a);
  let cumulative = 0;
  let threshold = 0;

  for (let index = 0; index < sorted.length; index += 1) {
    cumulative += sorted[index];
    const candidate = (cumulative - 1) / (index + 1);

    if (sorted[index] > candidate) {
      threshold = candidate;
    }
  }

  return values.map((value) => Math.max(0, value - threshold));
}

function portfolioVariance(weights: number[], covariance: number[][]): number {
  return weights.reduce(
    (total, weight, rowIndex) =>
      total +
      weight *
        weights.reduce(
          (rowTotal, otherWeight, columnIndex) =>
            rowTotal + otherWeight * covariance[rowIndex][columnIndex],
          0
        ),
    0
  );
}
