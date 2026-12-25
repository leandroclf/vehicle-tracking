'use client';

import React, { useState } from 'react';
import { Filter, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const DAY = 24 * 60 * 60 * 1000;
const PERIODS = [7, 30, 90];

interface DashboardFiltersProps {
  vehicles: Array<{ id: number; name: string; plate: string }>;
  /** Vazio: frota inteira */
  selected: number[];
  onChange: (vehicleIds: number[]) => void;
  /** Dias do período; null usa a janela própria de cada métrica */
  days: number | null;
  onDaysChange: (days: number | null, dateRange?: { start: string }) => void;
}

export function DashboardFilters({ vehicles, selected, onChange, days, onDaysChange }: DashboardFiltersProps) {
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const matches = vehicles.filter(({ name, plate }) => `${name} ${plate}`.toLowerCase().includes(term));

  const toggle = (id: number) =>
    onChange(selected.includes(id) ? selected.filter((current) => current !== id) : [...selected, id]);

  const changePeriod = (value: string) => {
    const next = value ? Number(value) : null;
    onDaysChange(next, next ? { start: new Date(Date.now() - next * DAY).toISOString() } : undefined);
  };

  return (
    <>
    <select
      aria-label="Período de utilização e segurança"
      title="Aplica-se a utilização e segurança; os dados da frota são atuais"
      className="h-10 rounded-md border border-gray-300 bg-white px-3 text-sm dark:border-gray-600 dark:bg-gray-800"
      value={days ?? ''}
      onChange={(event) => changePeriod(event.target.value)}
    >
      <option value="">Período padrão de cada gráfico</option>
      {PERIODS.map((period) => <option key={period} value={period}>Últimos {period} dias</option>)}
    </select>
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">
          <Filter className="h-4 w-4 mr-2" />
          {selected.length === 0 ? 'Todos os veículos' : `Veículos: ${selected.length}`}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 space-y-3" align="end">
        <div className="flex items-center justify-between">
          <span className="font-medium">Veículos</span>
          <Button variant="ghost" size="sm" onClick={() => onChange([])} disabled={selected.length === 0}>
            Limpar
          </Button>
        </div>
        <div className="relative">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            aria-label="Buscar veículos"
            placeholder="Buscar por nome ou placa"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-8"
          />
        </div>
        <div className="max-h-48 overflow-y-auto space-y-2">
          {matches.map(({ id, name, plate }) => (
            <div key={id} className="flex items-center space-x-2">
              <Checkbox id={`analytics-vehicle-${id}`} checked={selected.includes(id)} onCheckedChange={() => toggle(id)} />
              <Label htmlFor={`analytics-vehicle-${id}`} className="text-sm font-normal cursor-pointer flex-1">
                {name} ({plate})
              </Label>
            </div>
          ))}
          {matches.length === 0 && <p className="text-sm text-muted-foreground text-center py-2">Nenhum veículo encontrado</p>}
        </div>
      </PopoverContent>
    </Popover>
    </>
  );
}
