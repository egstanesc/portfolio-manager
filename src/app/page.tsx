import { PortfolioDashboard } from '@/features/portfolio/components/portfolio-dashboard';
import { loadPortfolioPriceHistory } from '@/lib/portfolio-price-data';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const priceHistory = await loadPortfolioPriceHistory();
  return <PortfolioDashboard priceHistory={priceHistory} />;
}
