export function Progress({ completed, total }: { completed: number; total: number }) {
  return (
    <div className="grid gap-1 text-sm">
      <progress
        aria-label="Progress"
        value={completed}
        max={Math.max(total, 1)}
        className="h-2 w-full accent-primary"
      />
      <span className="text-muted-foreground">
        {completed} of {total} lessons completed
      </span>
    </div>
  );
}
