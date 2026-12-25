/**
 * Export Dialog - Componente de Diálogo de Exportação
 * @description Modal para configurar e executar exportação de dados
 */

'use client';

import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/Button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Alert, AlertDescription } from '@/components/ui/Alert';
import { 
  Download, 
  FileText, 
  FileSpreadsheet, 
  FileJson,
  CheckCircle,
  AlertCircle,
  Loader2
} from 'lucide-react';

export type ExportFormat = 'csv' | 'excel' | 'json';

interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Quantidade de veículos no filtro; zero é a frota inteira */
  vehicleCount: number;
  onExport: (format: ExportFormat) => Promise<void>;
}

export function ExportDialog({ open, onOpenChange, vehicleCount, onExport }: ExportDialogProps) {
  const [format, setFormat] = useState<ExportFormat>('excel');
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [exportError, setExportError] = useState<string | null>(null);

  const formatOptions = [
    { value: 'excel', label: 'Excel (.xlsx)', icon: FileSpreadsheet },
    { value: 'csv', label: 'CSV (.csv)', icon: FileText },
    { value: 'json', label: 'JSON (.json)', icon: FileJson },
  ];

  const handleExport = async () => {
    setIsExporting(true);
    setExportStatus('idle');
    setExportError(null);

    try {
      await onExport(format);
      
      setExportStatus('success');
      
      // Fechar dialog após sucesso
      setTimeout(() => {
        onOpenChange(false);
        resetState();
      }, 2000);
      
    } catch (error) {
      setExportStatus('error');
      setExportError(error instanceof Error ? error.message : 'Erro desconhecido');
    } finally {
      setIsExporting(false);
    }
  };

  const resetState = () => {
    setIsExporting(false);
    setExportStatus('idle');
    setExportError(null);
  };

  const getFormatIcon = (format: string) => {
    const option = formatOptions.find(opt => opt.value === format);
    return option ? option.icon : FileText;
  };

  const FormatIcon = getFormatIcon(format);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center space-x-2">
            <Download className="h-5 w-5" />
            <span>Exportar Dados</span>
          </DialogTitle>
          <DialogDescription>
            {vehicleCount === 0 ? 'Frota inteira.' : `${vehicleCount} veículo(s) do filtro.`} O arquivo traz as métricas de frota e segurança; o JSON inclui
            também as séries de utilização.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Format Selection */}
          <div className="space-y-2">
            <Label>Formato do Arquivo</Label>
            <Select
              value={format}
              onValueChange={(value) => setFormat(value as ExportFormat)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {formatOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    <div className="flex items-center space-x-2">
                      <option.icon className="h-4 w-4" />
                      <span>{option.label}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Export Progress */}
          {isExporting && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span>Preparando exportação...</span>
              </div>
            </div>
          )}

          {/* Export Status */}
          {exportStatus === 'success' && (
            <Alert>
              <CheckCircle className="h-4 w-4" />
              <AlertDescription>
                Arquivo exportado com sucesso! O download iniciará automaticamente.
              </AlertDescription>
            </Alert>
          )}

          {exportStatus === 'error' && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                Erro ao exportar arquivo: {exportError}
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isExporting}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleExport}
            disabled={isExporting}
          >
            {isExporting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Exportando...
              </>
            ) : (
              <>
                <FormatIcon className="h-4 w-4 mr-2" />
                Exportar
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}