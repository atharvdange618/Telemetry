import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type Cell = string | number | null | undefined;

// Keys of T whose values fit in a table cell, so a typo in labelKey or
// valueKey fails to compile instead of rendering a blank column.
export type CellKey<T> = {
  [K in keyof T]: T[K] extends Cell ? K : never;
}[keyof T] &
  string;

export function SimpleTable<T extends object>({
  data,
  title,
  labelKey,
  valueKey,
  valueLabel,
  maxRows = 8,
}: {
  data: T[];
  title: string;
  labelKey: CellKey<T>;
  valueKey: CellKey<T>;
  valueLabel: string;
  maxRows?: number;
}) {
  const isOverflowing = data.length > maxRows;

  return (
    <Table scrollLabel={title} className="table-fixed" containerClassName={isOverflowing ? "max-h-72" : undefined}>
      <TableHeader className={isOverflowing ? "sticky top-0 bg-card z-10" : undefined}>
        <TableRow>
          <TableHead className="text-xs uppercase tracking-wider text-muted-foreground">
            {labelKey.charAt(0).toUpperCase() + labelKey.slice(1)}
          </TableHead>
          <TableHead className="w-28 text-right text-xs uppercase tracking-wider text-muted-foreground">
            {valueLabel}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data?.length ? (
          data.map((row, i) => {
            // CellKey guarantees these are Cell values; TypeScript can't
            // follow that through a generic index.
            const label = row[labelKey] as Cell;
            const val = row[valueKey] as Cell;
            const labelText = label === null || label === undefined ? "" : String(label);
            return (
              <TableRow key={i}>
                <TableCell className="font-medium text-sm">
                  <span className="block truncate" title={labelText || undefined}>
                    {label}
                  </span>
                </TableCell>
                <TableCell className="text-right text-sm text-muted-foreground font-mono tabular-nums">
                  {typeof val === "number" ? val.toLocaleString() : val}
                </TableCell>
              </TableRow>
            );
          })
        ) : (
          <TableRow>
            <TableCell
              colSpan={2}
              className="text-center text-muted-foreground py-4 text-sm"
            >
              No data yet
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}
