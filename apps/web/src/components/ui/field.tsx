import { type ComponentProps, useId } from "react";
import { cn } from "@/lib/utils";

const controlClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive disabled:opacity-50";

interface FieldProps {
  label: string;
  error?: string | undefined;
}

function useField({ error }: FieldProps) {
  const id = useId();
  return {
    id,
    control: {
      id,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? `${id}-error` : undefined,
    },
    message: error && (
      <p id={`${id}-error`} className="text-sm text-destructive">
        {error}
      </p>
    ),
  };
}

export function InputField({
  label,
  error,
  className,
  ...props
}: FieldProps & ComponentProps<"input">) {
  const field = useField({ label, error });
  return (
    <div className="grid gap-1.5">
      <label htmlFor={field.id} className="text-sm font-medium">
        {label}
      </label>
      <input {...props} {...field.control} className={cn(controlClass, className)} />
      {field.message}
    </div>
  );
}

export function SelectField({
  label,
  error,
  className,
  ...props
}: FieldProps & ComponentProps<"select">) {
  const field = useField({ label, error });
  return (
    <div className="grid gap-1.5">
      <label htmlFor={field.id} className="text-sm font-medium">
        {label}
      </label>
      <select {...props} {...field.control} className={cn(controlClass, className)} />
      {field.message}
    </div>
  );
}
