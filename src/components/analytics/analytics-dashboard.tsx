/**
 * Dashboard Analytics - Componente Principal
 * @description Métricas, gráficos e alertas não lidos da frota
 */

'use client';

import React, { useState, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { 
  RefreshCw, 
  Download, 
  TrendingUp, 
  AlertTriangle,
  CheckCircle,
  Car,
  Shield
} from 'lucide-react';
import { useAnalyticsDashboard } from '@/hooks/use-analytics-dashboard';
import { FleetMetricsCard } from './fleet-metrics-card';
import { UsageChartsCard } from './usage-charts-card';
import { SecurityMetricsCard } from './security-metrics-card';
import { PendingAlertsCard } from './pending-alerts-card';
import { DashboardFilters } from './dashboard-filters';
import { ExportDialog, type ExportFormat } from './export-dialog';
import { cn } from '@/lib/utils';
import { useAlerts } from '@/lib/alerts';
import { useVehicles } from '@/lib/vehicles-client';

interface AnalyticsDashboardProps {
  className?: string;
}

export function AnalyticsDashboard({ className }: AnalyticsDashboardProps) {
  const { data, loading, error, refreshData, exportData, filters, setFilters } = useAnalyticsDashboard();
  const { vehicles } = useVehicles();
  const { fetchAlerts } = useAlerts();
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [days, setDays] = useState<number | null>(null);
  const vehicleIds = filters.vehicles.map(Number);

  /**
   * Handle manual refresh
   */
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshData(), fetchAlerts()]);
    } finally {
      setRefreshing(false);
    }
  }, [refreshData, fetchAlerts]);

  /**
   * Handle export
   */
  const handleExport = useCallback(async (format: ExportFormat) => {
    const downloadUrl = await exportData('analytics', format);
    // Navegadores bloqueiam a abertura de data URI em nova aba
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = `analytics-${new Date().toISOString().slice(0, 10)}.${format === 'excel' ? 'xlsx' : format}`;
    link.click();
  }, [exportData]);

  /**
   * Render loading state
   */
  if (loading && !data.fleet) {
    return (
      <div className={cn('space-y-6', className)}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Dashboard Analytics</h1>
            <p className="text-muted-foreground">
              Análise completa da sua frota
            </p>
          </div>
        </div>
        
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <div className="h-4 w-20 bg-muted animate-pulse rounded" />
                <div className="h-4 w-4 bg-muted animate-pulse rounded" />
              </CardHeader>
              <CardContent>
                <div className="h-8 w-16 bg-muted animate-pulse rounded mb-2" />
                <div className="h-3 w-24 bg-muted animate-pulse rounded" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  /**
   * Render error state
   */
  if (error) {
    return (
      <div className={cn('space-y-6', className)}>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center space-x-2 text-destructive">
              <AlertTriangle className="h-4 w-4" />
              <span>Erro ao carregar dados: {error}</span>
            </div>
            <Button 
              onClick={handleRefresh} 
              className="mt-4"
              disabled={refreshing}
            >
              {refreshing ? (
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" />
              )}
              Tentar Novamente
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className={cn('space-y-6', className)}>
      {/* Header with Filters */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold">Dashboard Analytics</h1>
          <p className="text-muted-foreground">
            Análise completa da performance da sua frota
          </p>
        </div>
        
        <div className="flex items-center space-x-3">
          <DashboardFilters
            vehicles={vehicles}
            selected={vehicleIds}
            onChange={(selected) => setFilters({ ...filters, vehicles: selected.map(String) })}
            days={days}
            onDaysChange={(next, dateRange) => {
              setDays(next);
              setFilters({ ...filters, dateRange });
            }}
          />
          
          <Button
            variant="outline"
            onClick={() => setShowExportDialog(true)}
            disabled={loading}
          >
            <Download className="h-4 w-4 mr-2" />
            Exportar
          </Button>
          
          <Button
            variant="outline"
            size="icon"
            onClick={handleRefresh}
            disabled={refreshing}
          >
            <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Total de Veículos
            </CardTitle>
            <Car className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {data.fleet?.totalVehicles?.value || 0}
            </div>
            <p className="text-xs text-muted-foreground">
              {data.fleet?.activeVehicles?.value || 0} ativos
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Veículos Online
            </CardTitle>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {data.fleet?.onlineVehicles?.value || 0}
            </div>
            <p className="text-xs text-muted-foreground">
              {data.fleet?.offlineVehicles?.value || 0} offline
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Alertas de Segurança
            </CardTitle>
            <Shield className="h-4 w-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">
              {(data.security?.speedingViolations?.value || 0) + 
               (data.security?.geofenceViolations?.value || 0)}
            </div>
            <p className="text-xs text-muted-foreground">
              Velocidade e geocerca, últimos {days ?? 30} dias
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Distância Total
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">
              {data.fleet?.totalDistance?.value || 0}
            </div>
            <p className="text-xs text-muted-foreground">
              km hoje (UTC)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Dashboard Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Fleet and Usage Metrics */}
        <div className="lg:col-span-2 space-y-6">
          <FleetMetricsCard
            data={data?.fleet}
            loading={loading}
          />

          <UsageChartsCard
            data={data?.usage}
            loading={loading}
          />
        </div>

        {/* Right Column - Security and Alerts */}
        <div className="space-y-6">
          <SecurityMetricsCard
            data={data?.security}
            loading={loading}
            days={days ?? 30}
          />
          
          <PendingAlertsCard vehicleIds={vehicleIds} />
        </div>
      </div>

      {/* Export Dialog */}
      <ExportDialog
        open={showExportDialog}
        onOpenChange={setShowExportDialog}
        vehicleCount={filters.vehicles.length}
        onExport={handleExport}
      />
    </div>
  );
}