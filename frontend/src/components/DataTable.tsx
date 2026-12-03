import { ColumnDef, RowSelectionState, flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { Empty } from "./ui";

interface Props<T> {
  columns: ColumnDef<T, any>[]; data: T[]; getRowId: (row: T) => string;
  selection?: RowSelectionState; onSelectionChange?: (s: RowSelectionState) => void;
  onRowClick?: (row: T) => void;
}

/** Tableau TanStack Table ; la sélection est pilotée par le parent (elle persiste entre les pages). */
export function DataTable<T>({ columns, data, getRowId, selection, onSelectionChange, onRowClick }: Props<T>) {
  const selectable = !!onSelectionChange;
  const cols: ColumnDef<T, any>[] = selectable
    ? [{
        id: "_sel", size: 32,
        header: ({ table }) => (
          <input type="checkbox" aria-label="Tout sélectionner" checked={table.getIsAllPageRowsSelected()}
            onChange={table.getToggleAllPageRowsSelectedHandler()} />
        ),
        cell: ({ row }) => (
          <input type="checkbox" aria-label="Sélectionner la ligne" checked={row.getIsSelected()}
            onClick={(e) => e.stopPropagation()} onChange={row.getToggleSelectedHandler()} />
        ),
      }, ...columns]
    : columns;
  const table = useReactTable({
    data, columns: cols, getCoreRowModel: getCoreRowModel(), getRowId,
    state: { rowSelection: selection || {} }, enableRowSelection: selectable,
    onRowSelectionChange: (u) => onSelectionChange?.(typeof u === "function" ? u(selection || {}) : u),
  });
  if (!data.length) return <Empty>Aucun enregistrement.</Empty>;
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
          {table.getHeaderGroups().map((hg) => (
            <tr key={hg.id}>{hg.headers.map((h) => (
              <th key={h.id} className="whitespace-nowrap px-3 py-2 font-semibold">{flexRender(h.column.columnDef.header, h.getContext())}</th>
            ))}</tr>
          ))}
        </thead>
        <tbody className="divide-y divide-slate-100">
          {table.getRowModel().rows.map((r) => (
            <tr key={r.id} onClick={() => onRowClick?.(r.original)}
              className={`${onRowClick ? "cursor-pointer" : ""} ${r.getIsSelected() ? "bg-blue-50" : "hover:bg-slate-50"}`}>
              {r.getVisibleCells().map((c) => (
                <td key={c.id} className="max-w-xs truncate px-3 py-2">{flexRender(c.column.columnDef.cell, c.getContext())}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
