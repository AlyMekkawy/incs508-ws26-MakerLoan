type Cell = string | number;

const FORMULA_START = /^[=+\-@]/;

/** R18: RFC 4180 CSV. Text that a spreadsheet would run as a formula is prefixed with `'`. */
function escapeCell(cell: Cell): string {
  const text = typeof cell === 'string' && FORMULA_START.test(cell) ? `'${cell}` : String(cell);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  return [header, ...rows].map((row) => row.map(escapeCell).join(',') + '\r\n').join('');
}
