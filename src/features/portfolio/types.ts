export interface PortfolioPosition {
  id: string;
  symbol: string;
  quantity: number;
  averageCost: number;
  notes: string;
}

export interface PricePoint {
  date: string;
  close: number;
  timestamp?: string;
}

export type PortfolioPriceHistory = Record<string, PricePoint[]>;
export type LookbackYears = 1 | 3 | 5;

export interface PositionQuote {
  close: number;
  previousClose?: number;
  date: string;
}

export interface PortfolioHistoryPoint {
  date: string;
  value: number;
}

export interface MinimumVarianceAllocation {
  targetWeights: Record<string, number>;
  observations: number;
  annualizedVolatility: number | null;
  startDate?: string;
  endDate?: string;
  unavailableReason?: string;
}
