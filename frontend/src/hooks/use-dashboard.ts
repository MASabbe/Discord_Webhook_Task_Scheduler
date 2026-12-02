'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';
import type { DashboardSummary } from '@/types';

export function useDashboardSummary(range: '24h' | '7d') {
  return useQuery({
    queryKey: ['dashboard', 'summary', range],
    queryFn: () => apiFetch<DashboardSummary>(`/dashboard/summary?range=${range}`),
    refetchInterval: 30_000,
  });
}
