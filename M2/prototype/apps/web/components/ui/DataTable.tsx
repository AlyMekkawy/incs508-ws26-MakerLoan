export interface Column<T> {
  /** Unique per table; also the field read when there is no `render`. */
  key: string;
  header: React.ReactNode;
  render?: (row: T) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
  /** e.g. '120px' or '20%' */
  width?: string;
}

/**
 * const columns: Column<Loan>[] = [
 *   { key: 'itemName', header: 'Item' },
 *   { key: 'dueAt', header: 'Due', render: (l) => formatDate(l.dueAt) },
 * ];
 * <DataTable columns={columns} rows={loans} rowKey={(l) => l.id} loading={!loans} empty="No loans." />
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  empty = 'Nothing to show.',
  rowClassName,
  caption,
}: {
  columns: Column<T>[];
  rows: T[] | null | undefined;
  rowKey: (row: T) => string;
  loading?: boolean;
  empty?: React.ReactNode;
  rowClassName?: (row: T) => string | undefined;
  /** Screen-reader caption. */
  caption?: string;
}) {
  if (loading || !rows) return <p className="muted">Loading…</p>;
  if (rows.length === 0) return <p className="muted">{empty}</p>;

  return (
    <div className="table-wrap">
      <table className="data-table">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} style={{ textAlign: c.align, width: c.width }}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className={rowClassName?.(row)}>
              {columns.map((c) => (
                <td key={c.key} style={{ textAlign: c.align }}>
                  {c.render ? c.render(row) : String((row as any)[c.key] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
