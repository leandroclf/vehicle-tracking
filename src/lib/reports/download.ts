import { REPORT_FILES, ReportFormat } from './report-types';

/** Baixa o relatório pela API autenticada; um link direto não leva o token. */
export async function downloadReport(id: string, format: ReportFormat, token: string | null): Promise<void> {
  const response = await fetch(`/api/reports/${id}/download?format=${format}`, { headers: { Authorization: `Bearer ${token ?? ''}` } });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || 'Erro ao baixar relatório');
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `relatorio-${id}.${REPORT_FILES[format].extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
