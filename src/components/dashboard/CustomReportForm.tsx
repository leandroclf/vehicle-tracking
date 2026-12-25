'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { Card } from '@/components/ui/Card';
import { Plus, Trash2, ArrowRight } from 'lucide-react';
import {
  CUSTOM_FIELD_IDS, CUSTOM_FIELDS, CustomField, CustomFilter, FILTER_FIELD_IDS, FILTERABLE, FilterField, isTextFilter, Operator, OPERATORS, ReportFormat,
} from '@/lib/reports/report-types';

interface Vehicle {
  id: number;
  plate: string;
  model: string;
}

export interface CustomReportData {
  title: string;
  vehicleIds: string[];
  startDate: string;
  endDate: string;
  format: ReportFormat;
  customFields: CustomField[];
  customFilters: CustomFilter[];
}

interface CustomReportFormProps {
  vehicles: Vehicle[];
  onSubmit: (data: CustomReportData) => Promise<void>;
  isSubmitting: boolean;
}

interface FilterDraft {
  field: FilterField;
  operator: Operator;
  value: string;
}

const DEFAULT_FIELDS: CustomField[] = ['timestamp', 'event', 'speed'];

export default function CustomReportForm({ vehicles, onSubmit, isSubmitting }: CustomReportFormProps) {
  const [title, setTitle] = useState('');
  const [selectedVehicles, setSelectedVehicles] = useState<string[]>([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reportFormat, setReportFormat] = useState<ReportFormat>('pdf');
  const [selectedFields, setSelectedFields] = useState(DEFAULT_FIELDS);
  const [filters, setFilters] = useState<FilterDraft[]>([]);
  const [error, setError] = useState('');

  const handleAddFilter = () => {
    setFilters([...filters, { field: 'speed', operator: 'gt', value: '' }]);
  };

  const handleRemoveFilter = (index: number) => {
    setFilters(filters.filter((_, i) => i !== index));
  };

  const updateFilter = (index: number, change: Partial<FilterDraft>) => {
    setFilters(filters.map((filter, i) => {
      if (i !== index) return filter;
      const next = { ...filter, ...change };
      // Ao trocar o campo, o operador anterior pode não servir para ele
      return FILTERABLE[next.field].includes(next.operator) ? next : { ...next, operator: 'eq' };
    }));
  };

  const toggleField = (fieldId: CustomField) => {
    if (selectedFields.includes(fieldId)) {
      setSelectedFields(selectedFields.filter(f => f !== fieldId));
    } else {
      setSelectedFields([...selectedFields, fieldId]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (!title || !startDate || !endDate || selectedVehicles.length === 0) {
      setError('Todos os campos marcados com * são obrigatórios');
      return;
    }
    
    if (selectedFields.length === 0) {
      setError('Selecione pelo menos um campo para o relatório');
      return;
    }
    
    const customFilters: CustomFilter[] = filters.map(({ field, operator, value }) => ({
      field,
      operator,
      value: isTextFilter(field) ? value.trim() : Number(value.replace(',', '.') || NaN),
    }));
    if (customFilters.some(({ value }) => value === '' || Number.isNaN(value))) {
      setError('Preencha o valor de cada filtro; use número para velocidade, direção e coordenadas');
      return;
    }

    try {
      await onSubmit({
        title,
        vehicleIds: selectedVehicles,
        startDate,
        endDate,
        format: reportFormat,
        customFields: selectedFields,
        customFilters
      });
      
    } catch (err) {
      console.error('Erro ao enviar relatório customizado:', err);
      setError('Ocorreu um erro ao enviar o relatório');
    }
  };

  return (
    <Card className="p-4">
      <h2 className="text-lg font-semibold mb-4">Criar Relatório Customizado</h2>
      {error && <Alert className="mb-4" variant="destructive">{error}</Alert>}
      
      <form onSubmit={handleSubmit}>
        <div className="mb-4">
          <label htmlFor="reportTitle" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Título do Relatório *
          </label>
          <input
            id="reportTitle"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full border border-gray-300 rounded-md px-3 py-2"
            disabled={isSubmitting}
            placeholder="Ex: Análise de Velocidade Personalizada"
          />
        </div>
        
        <div className="mb-4">
          <label htmlFor="vehicleSelect" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Veículos *
          </label>
          <select
            id="vehicleSelect"
            multiple
            value={selectedVehicles}
            onChange={(e) => setSelectedVehicles(Array.from(e.target.selectedOptions, option => option.value))}
            className="w-full border border-gray-300 rounded-md px-3 py-2 h-32"
            disabled={isSubmitting}
          >
            {vehicles.map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.model} ({vehicle.plate})
              </option>
            ))}
          </select>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Segure Ctrl para selecionar múltiplos veículos</p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <label htmlFor="startDate" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Data Inicial *
            </label>
            <input
              id="startDate"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2"
              disabled={isSubmitting}
            />
          </div>
          
          <div>
            <label htmlFor="endDate" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Data Final *
            </label>
            <input
              id="endDate"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2"
              disabled={isSubmitting}
            />
          </div>
        </div>
        
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            Formato
          </label>
          <div className="flex space-x-4">
            <label className="inline-flex items-center">
              <input
                type="radio"
                name="reportFormat"
                value="pdf"
                checked={reportFormat === 'pdf'}
                onChange={() => setReportFormat('pdf')}
                className="h-4 w-4 text-blue-600"
                disabled={isSubmitting}
              />
              <span className="ml-2">PDF</span>
            </label>
            <label className="inline-flex items-center">
              <input
                type="radio"
                name="reportFormat"
                value="excel"
                checked={reportFormat === 'excel'}
                onChange={() => setReportFormat('excel')}
                className="h-4 w-4 text-green-600"
                disabled={isSubmitting}
              />
              <span className="ml-2">Excel</span>
            </label>
          </div>
        </div>
        
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Campos a Incluir *
          </label>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
            {CUSTOM_FIELD_IDS.map((field) => (
              <label key={field} className="inline-flex items-center p-2 border rounded-md hover:bg-gray-50 dark:hover:bg-gray-700">
                <input
                  type="checkbox"
                  checked={selectedFields.includes(field)}
                  onChange={() => toggleField(field)}
                  className="h-4 w-4 text-blue-600"
                  disabled={isSubmitting}
                />
                <span className="ml-2 text-sm">{CUSTOM_FIELDS[field]}</span>
              </label>
            ))}
          </div>
        </div>
        
        <div className="mb-6">
          <div className="flex justify-between items-center mb-2">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              Filtros
            </label>
            <Button 
              type="button" 
              variant="secondary" 
              size="sm" 
              onClick={handleAddFilter}
              disabled={isSubmitting}
              className="flex items-center gap-1"
            >
              <Plus size={14} /> Adicionar Filtro
            </Button>
          </div>
          
          {filters.length === 0 ? (
            <p className="text-sm text-gray-500 dark:text-gray-400 p-2 border border-dashed border-gray-300 rounded-md">
              Sem filtros. Os dados não serão filtrados.
            </p>
          ) : (
            <div className="space-y-2">
              {filters.map((filter, index) => (
                <div key={index} className="flex items-center gap-2 p-2 border border-gray-200 rounded-md">
                  <select
                    value={filter.field}
                    onChange={(e) => updateFilter(index, { field: e.target.value as FilterField })}
                    aria-label="Campo do filtro"
                    className="flex-1 border border-gray-300 rounded-md px-2 py-1 text-sm"
                    disabled={isSubmitting}
                  >
                    {FILTER_FIELD_IDS.map((field) => (
                      <option key={field} value={field}>{CUSTOM_FIELDS[field]}</option>
                    ))}
                  </select>
                  
                  <select
                    value={filter.operator}
                    onChange={(e) => updateFilter(index, { operator: e.target.value as Operator })}
                    aria-label="Operador do filtro"
                    className="flex-1 border border-gray-300 rounded-md px-2 py-1 text-sm"
                    disabled={isSubmitting}
                  >
                    {FILTERABLE[filter.field].map((operator) => (
                      <option key={operator} value={operator}>{OPERATORS[operator]}</option>
                    ))}
                  </select>
                  
                  <input
                    type="text"
                    value={filter.value}
                    onChange={(e) => updateFilter(index, { value: e.target.value })}
                    aria-label="Valor do filtro"
                    className="flex-1 border border-gray-300 rounded-md px-2 py-1 text-sm"
                    placeholder="Valor"
                    disabled={isSubmitting}
                  />
                  
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleRemoveFilter(index)}
                    disabled={isSubmitting}
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
        
        <div className="mt-6">
          <Button 
            type="submit" 
            disabled={isSubmitting}
            className="flex items-center gap-1"
          >
            Gerar Relatório <ArrowRight size={16} />
          </Button>
        </div>
      </form>
    </Card>
  );
}
