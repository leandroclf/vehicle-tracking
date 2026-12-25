'use client';

import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Download, AlertCircle, CheckCircle, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth';
import { formatDay } from '@/lib/date-range';
import { downloadReport } from '@/lib/reports/download';
import { CUSTOM_FIELDS, CustomField, CustomFilter, OPERATORS, ReportFormat, reportTypeName } from '@/lib/reports/report-types';

interface Report {
  id: string;
  report_type: string;
  start_date: string;
  end_date: string;
  status: 'processing' | 'completed' | 'error';
  created_at: string;
  vehicle_ids: string[];
  format: ReportFormat;
  custom_fields?: string[];
  custom_filters?: CustomFilter[];
}

interface Vehicle {
  id: number;
  plate: string;
  model: string;
}

interface ReportDetailsProps {
  report: Report;
  vehicles: Vehicle[];
  onClose: () => void;
}

export default function ReportDetails({ report, vehicles, onClose }: ReportDetailsProps) {
  const { token } = useAuth();
  const [downloadFormat, setDownloadFormat] = useState<ReportFormat>(report.format);

  const getVehicleName = (id: string): string => {
    const vehicle = vehicles.find(v => String(v.id) === id);
    return vehicle ? `${vehicle.model} (${vehicle.plate})` : id;
  };

  const getStatusIcon = () => {
    switch (report.status) {
      case 'processing':
        return <Clock className="text-yellow-500" />;
      case 'completed':
        return <CheckCircle className="text-green-500" />;
      case 'error':
        return <AlertCircle className="text-red-500" />;
      default:
        return null;
    }
  };

  const handleDownload = () => {
    downloadReport(report.id, downloadFormat, token).catch((error: unknown) =>
      toast.error(error instanceof Error ? error.message : 'Erro ao baixar relatório')
    );
  };

  const renderCustomFields = () => {
    if (!report.custom_fields || report.custom_fields.length === 0) return null;
    
    return (
      <div className="mb-6">
        <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 mb-2">Campos Customizados</h3>
        <div className="bg-gray-50 dark:bg-gray-700 p-3 rounded-md">
          {report.custom_fields.map((field, index) => (
            <div key={index} className="mb-1 last:mb-0">
              {CUSTOM_FIELDS[field as CustomField] ?? field}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderCustomFilters = () => {
    if (!report.custom_filters || report.custom_filters.length === 0) return null;
    
    return (
      <div className="mb-6">
        <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 mb-2">Filtros Aplicados</h3>
        <div className="bg-gray-50 dark:bg-gray-700 p-3 rounded-md">
          {report.custom_filters.map((filter, index) => (
            <div key={index} className="mb-1 last:mb-0">
              {CUSTOM_FIELDS[filter.field]} {OPERATORS[filter.operator]} {filter.value}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <Card className="p-6 bg-white dark:bg-gray-800 shadow-md rounded-lg">
      <div className="flex justify-between items-start mb-4">
        <h2 className="text-xl font-bold flex items-center gap-2">
          {getStatusIcon()}
          <span>{reportTypeName(report.report_type)}</span>
        </h2>
        <Button variant="secondary" onClick={onClose}>Fechar</Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div>
          <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400">Período</h3>
          <p className="text-gray-800 dark:text-gray-100">
            {formatDay(report.start_date)} a {formatDay(report.end_date)} (UTC)
          </p>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400">Data de Criação</h3>
          <p className="text-gray-800 dark:text-gray-100">{new Date(report.created_at).toLocaleString('pt-BR')}</p>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400">Status</h3>
          <p className="text-gray-800 dark:text-gray-100 flex items-center gap-2">
            {report.status === 'processing' && 'Em processamento'}
            {report.status === 'completed' && 'Concluído'}
            {report.status === 'error' && 'Erro'}
          </p>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400">ID</h3>
          <p className="text-gray-800 dark:text-gray-100">{report.id}</p>
        </div>
      </div>

      <div className="mb-6">
        <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 mb-2">Veículos</h3>
        <div className="bg-gray-50 dark:bg-gray-700 p-3 rounded-md">
          {report.vehicle_ids.map((id) => (
            <div key={id} className="mb-1 last:mb-0">
              {getVehicleName(id)}
            </div>
          ))}
        </div>
      </div>

      {report.report_type === 'custom' && (
        <>
          {renderCustomFields()}
          {renderCustomFilters()}
        </>
      )}

      <div className="flex items-center justify-between mt-6">
        <div className="flex items-center space-x-4">
          {report.status === 'completed' && (
            <div className="flex items-center">
              <div className="flex items-center mr-2">
                <label className="inline-flex items-center mr-2">
                  <input
                    type="radio"
                    name="downloadFormat"
                    value="pdf"
                    checked={downloadFormat === 'pdf'}
                    onChange={() => setDownloadFormat('pdf')}
                    className="h-4 w-4 text-blue-600"
                  />
                  <span className="ml-1 text-sm">PDF</span>
                </label>
                <label className="inline-flex items-center">
                  <input
                    type="radio"
                    name="downloadFormat"
                    value="excel"
                    checked={downloadFormat === 'excel'}
                    onChange={() => setDownloadFormat('excel')}
                    className="h-4 w-4 text-green-600"
                  />
                  <span className="ml-1 text-sm">Excel</span>
                </label>
              </div>
              <Button 
                onClick={handleDownload}
                className="flex items-center gap-2"
              >
                <Download size={16} /> Download
              </Button>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
