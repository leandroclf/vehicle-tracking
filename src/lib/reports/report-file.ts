import { Cell, neutralizeFormula, Row, toCsv } from '@/lib/export/tabular';
import type { ReportColumn, ReportFormat } from './report-types';

interface ReportTable {
  title: string;
  period: string;
  columns: ReportColumn[];
  rows: Row[];
}

const formatCell = (value: Cell) => (typeof value === 'number' ? value.toLocaleString('pt-BR', { maximumFractionDigits: 5 }) : String(value ?? '-'));

async function toPdf({ title, period, columns, rows }: ReportTable): Promise<ArrayBuffer> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const margin = 12;
  const lineHeight = 4;
  const bottom = doc.internal.pageSize.getHeight() - margin;
  const width = (doc.internal.pageSize.getWidth() - 2 * margin) / columns.length;
  let y = margin + 4;

  const drawRow = (cells: string[], style: 'bold' | 'normal') => {
    doc.setFont('helvetica', style);
    const lines = cells.map((cell) => doc.splitTextToSize(cell, width - 2) as string[]);
    const height = Math.max(...lines.map((cell) => cell.length)) * lineHeight + 2;
    if (y + height > bottom) {
      doc.addPage();
      y = margin + 4;
      if (style === 'normal') drawRow(columns.map(({ label }) => label), 'bold');
      doc.setFont('helvetica', style);
    }
    lines.forEach((cell, index) => doc.text(cell, margin + index * width, y));
    y += height;
    doc.setDrawColor(210).line(margin, y - lineHeight, margin + width * columns.length, y - lineHeight);
  };

  doc.setFont('helvetica', 'bold').setFontSize(14).text(title, margin, y);
  doc.setFont('helvetica', 'normal').setFontSize(9).text(`Período: ${period} (UTC)`, margin, (y += 6));
  y += 8;
  drawRow(columns.map(({ label }) => label), 'bold');
  rows.forEach((row) => drawRow(columns.map(({ key }) => formatCell(row[key])), 'normal'));
  if (rows.length === 0) doc.text('Nenhum registro no período.', margin, y);
  return doc.output('arraybuffer');
}

export async function buildReportFile(format: ReportFormat, table: ReportTable): Promise<ArrayBuffer | string> {
  if (format === 'pdf') return toPdf(table);

  const labels = table.columns.map(({ label }) => label);
  if (format === 'csv') {
    return toCsv(labels, table.rows.map((row) => Object.fromEntries(table.columns.map(({ key, label }) => [label, row[key]]))));
  }
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  const cells = table.rows.map((row) => table.columns.map(({ key }) => neutralizeFormula(row[key])));
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([labels, ...cells]), 'Relatório');
  return XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}
