import type { PageMeta } from "@mschools/types";
import { Button } from "@/components/ui/button";

export function Pager({ meta, onPage }: { meta: PageMeta; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(meta.total / meta.pageSize));
  return (
    <div className="flex items-center gap-3 text-sm">
      <Button variant="outline" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>
        Previous
      </Button>
      <span>
        Page {meta.page} of {pages}, {meta.total} in total
      </span>
      <Button variant="outline" disabled={meta.page >= pages} onClick={() => onPage(meta.page + 1)}>
        Next
      </Button>
    </div>
  );
}
