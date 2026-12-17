import React from 'react';
import { cn } from '@/lib/cn';

export interface DataTableColumn {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  mono?: boolean;
}

export interface DataTableShellProps {
  columns: DataTableColumn[];
  emptyMessage?: string;
  children?: React.ReactNode;
  className?: string;
}

export const DataTableShell: React.FC<DataTableShellProps> = ({
  columns,
  emptyMessage = 'No records loaded yet.',
  children,
  className,
}) => {
  const validRows = React.Children.toArray(children).filter(
    (child) => child !== null && child !== undefined && typeof child !== 'boolean'
  );

  return (
    <div className={cn('w-full overflow-x-auto border border-borderSubtle rounded-lg bg-surface', className)}>
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="border-b border-borderStrong bg-elevated text-ink-secondary">
            {columns.map((col) => (
              <th
                key={col.key}
                className={cn(
                  'py-2.5 px-3 font-semibold uppercase tracking-wider text-[11px] whitespace-nowrap',
                  col.align === 'right' && 'text-right',
                  col.align === 'center' && 'text-center',
                  col.mono && 'font-mono'
                )}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-borderSubtle">
          {validRows.length > 0 ? validRows : (
            <tr>
              <td colSpan={columns.length} className="py-10 px-4 text-center text-ink-muted">
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};
