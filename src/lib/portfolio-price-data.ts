import 'server-only';

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { PortfolioPriceHistory, PricePoint } from '@/features/portfolio/types';

const PRICE_DIRECTORY = path.join(process.cwd(), 'data', 'prices');
const SYMBOL_FILE_PATTERN = /^[A-Z0-9.^=-]+\.csv$/;

export async function loadPortfolioPriceHistory(): Promise<PortfolioPriceHistory> {
  let fileNames: string[];

  try {
    fileNames = await readdir(PRICE_DIRECTORY);
  } catch (error) {
    if (isMissingDirectory(error)) {
      return {};
    }

    throw error;
  }

  const csvFiles = fileNames.filter((fileName) => SYMBOL_FILE_PATTERN.test(fileName));
  const entries = await Promise.all(csvFiles.map(async (fileName) => {
    const symbol = fileName.slice(0, -'.csv'.length);
    const filePath = path.join(PRICE_DIRECTORY, fileName);
    const content = await readFile(filePath, 'utf8');
    return [symbol, parsePriceFile(symbol, content)] as const;
  }));

  return Object.fromEntries(entries);
}

function parsePriceFile(symbol: string, content: string): PricePoint[] {
  const lines = content.trim().split(/\r?\n/);
  const header = lines[0]?.trim().toLowerCase();
  const hasTimestamp = header === 'date,close,timestamp';
  if (header !== 'date,close' && !hasTimestamp) {
    throw new Error(
      `Invalid price file for ${symbol}: expected a date,close or date,close,timestamp header.`
    );
  }

  return lines.slice(1).map((line, index) => {
    const [date, closeText, timestampText] = line.split(',');
    const close = Number(closeText);
    const parsedDate = new Date(`${date}T00:00:00.000Z`);
    const parsedTimestamp = timestampText ? new Date(timestampText) : null;

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== date ||
      (hasTimestamp && !timestampText) ||
      (!hasTimestamp && timestampText !== undefined) ||
      (timestampText &&
        (Number.isNaN(parsedTimestamp?.getTime()) ||
          parsedTimestamp?.toISOString().slice(0, 10) !== date)) ||
      !Number.isFinite(close) ||
      close <= 0
    ) {
      throw new Error(`Invalid price row ${index + 2} in ${symbol}.csv.`);
    }

    return {
      date,
      close,
      ...(parsedTimestamp ? { timestamp: parsedTimestamp.toISOString() } : {})
    };
  });
}

function isMissingDirectory(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'ENOENT'
  );
}
