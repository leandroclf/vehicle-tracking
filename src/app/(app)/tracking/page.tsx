'use client';

import { BarChart3, Map } from 'lucide-react';
import { RealTimeUpdater } from '@/components/dashboard/RealTimeUpdater';
import { SimpleMap } from '@/components/tracking/simple-map';
import { TrackingDashboard } from '@/components/tracking/simple-tracking-dashboard';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { Card } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { VehicleProvider } from '@/lib/vehicles-client';

export default function TrackingPage() {
  return (
    <VehicleProvider>
      <RealTimeUpdater />
      <Container className="flex h-full flex-col">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100">Rastreamento em Tempo Real</h1>
          <Breadcrumb />
        </div>

        <Tabs defaultValue="map">
          <TabsList className="mb-4 grid w-full grid-cols-2">
            <TabsTrigger value="map" className="flex items-center">
              <Map size={16} className="mr-2" />
              Posições
            </TabsTrigger>
            <TabsTrigger value="dashboard" className="flex items-center">
              <BarChart3 size={16} className="mr-2" />
              Painel
            </TabsTrigger>
          </TabsList>
          <TabsContent value="map">
            <Card>
              <SimpleMap />
            </Card>
          </TabsContent>
          <TabsContent value="dashboard">
            <TrackingDashboard />
          </TabsContent>
        </Tabs>
      </Container>
    </VehicleProvider>
  );
}
