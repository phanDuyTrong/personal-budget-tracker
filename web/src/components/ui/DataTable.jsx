import React from 'react';
import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './shadcn/table';
import { Skeleton } from './shadcn/skeleton';

// Rendering-only table: paging, sorting and selection state stay with the
// caller (transactions are paged and sorted server-side).
export function DataTable({ columns, data, isLoading, empty, getRowId, isRowSelected, minWidth, ariaLabel }) {
    const table = useReactTable({
        data: data || [],
        columns,
        getRowId,
        getCoreRowModel: getCoreRowModel(),
    });
    const rows = table.getRowModel().rows;
    const columnCount = columns.length;

    return (
        <div className="max-h-[70vh] overflow-auto">
            <Table aria-label={ariaLabel} style={minWidth ? { minWidth } : undefined}>
                <TableHeader className="sticky top-0 z-10 bg-muted">
                    {table.getHeaderGroups().map((group) => (
                        <TableRow key={group.id} className="hover:bg-transparent">
                            {group.headers.map((header) => (
                                <TableHead
                                    key={header.id}
                                    style={header.column.columnDef.size ? { width: header.column.columnDef.size } : undefined}
                                >
                                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                                </TableHead>
                            ))}
                        </TableRow>
                    ))}
                </TableHeader>
                <TableBody>
                    {isLoading && rows.length === 0 ? (
                        Array.from({ length: 8 }).map((_, i) => (
                            <TableRow key={`skeleton-${i}`} className="hover:bg-transparent">
                                {Array.from({ length: columnCount }).map((__, j) => (
                                    <TableCell key={j}><Skeleton className="h-5 w-full" /></TableCell>
                                ))}
                            </TableRow>
                        ))
                    ) : rows.length === 0 ? (
                        <TableRow className="hover:bg-transparent">
                            <TableCell colSpan={columnCount}>{empty}</TableCell>
                        </TableRow>
                    ) : (
                        rows.map((row) => (
                            <TableRow key={row.id} data-state={isRowSelected?.(row.original) ? 'selected' : undefined}>
                                {row.getVisibleCells().map((cell) => (
                                    <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                                ))}
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>
        </div>
    );
}
