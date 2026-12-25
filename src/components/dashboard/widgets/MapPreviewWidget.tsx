"use client";

import React, { useState } from 'react';
import { Map } from 'lucide-react';
import DashboardWidget from '../DashboardWidget';
import { useRouter } from 'next/navigation';
import MapPreview from '@/components/map/MapPreview';

interface MapPreviewWidgetProps {
  previewOnly?: boolean;
}

export default function MapPreviewWidget({ previewOnly = true }: MapPreviewWidgetProps) {
  const [widgetSize, setWidgetSize] = useState<'small' | 'medium' | 'large' | 'full'>(
    previewOnly ? 'medium' : 'large'
  );
  const router = useRouter();
  
  const handleViewFullMap = () => {
    router.push('/dashboard/map');
  };
  
  return (
    <DashboardWidget
      title="Mapa de Veículos"
      icon={<Map />}
      size={widgetSize}
      onSizeChange={previewOnly ? undefined : setWidgetSize}
    >
      <div className="w-full h-64 md:h-72 lg:h-80 relative">
        {/* Componente de MapPreview ao invés do iframe */}
        <MapPreview />
        
        {/* Overlay para o modo preview */}
        {previewOnly && (
          <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent flex items-end justify-center p-4">
            <button
              onClick={handleViewFullMap}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md font-medium text-sm transition-colors"
            >
              Ver mapa completo
            </button>
          </div>
        )}
      </div>
    </DashboardWidget>
  );
}