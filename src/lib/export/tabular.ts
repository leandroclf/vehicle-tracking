export type Cell = string | number | boolean | null | undefined;
export type Row = Record<string, Cell>;

const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

/** Planilhas executam texto iniciado por estes caracteres como fórmula. */
export function neutralizeFormula(value: Cell): Cell {
  return typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function csvCell(value: Cell): string {
  const text = String(neutralizeFormula(value) ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV em UTF-8 com BOM, para que planilhas reconheçam a acentuação. */
export function toCsv(columns: string[], rows: Row[]): string {
  const lines = [columns.map(csvCell), ...rows.map((row) => columns.map((column) => csvCell(row[column])))];
  return `${BYTE_ORDER_MARK}${lines.map((line) => line.join(',')).join('\r\n')}\r\n`;
}
