import type { ReactNode } from "react";

interface TableProps {
  headings: string[];
  /** Shown instead of rows. */
  empty?: string | false;
  children: ReactNode;
}

export function Table({ headings, empty, children }: TableProps) {
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-left text-sm [&_td]:px-4 [&_td]:py-2 [&_tbody_tr]:border-b [&_tbody_tr:last-child]:border-0">
        <thead className="border-b text-muted-foreground">
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col" className="px-4 py-2 font-medium">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
      {empty && <p className="p-4 text-sm text-muted-foreground">{empty}</p>}
    </div>
  );
}

export function Stats({ items }: { items: readonly (readonly [label: string, value: number])[] }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label} className="rounded-xl border bg-card p-6">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-3xl font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Facts({
  items,
}: {
  items: readonly (readonly [label: string, value: ReactNode])[];
}) {
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="break-words whitespace-pre-line">{value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
