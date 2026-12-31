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

export function TextAreaField({
  label,
  error,
  className,
  ...props
}: FieldProps & ComponentProps<"textarea">) {
  const field = useField({ label, error });
  return (
    <div className="grid gap-1.5">
      <label htmlFor={field.id} className="text-sm font-medium">
        {label}
      </label>
      <textarea
        rows={5}
        {...props}
        {...field.control}
        className={cn(controlClass, "h-auto py-2", className)}
      />
      {field.message}
    </div>
  );
}

interface FilterFieldProps {
  label: string;
  name: string;
  options: { value: string; label: string }[] | undefined;
}

/** A choice in a search form, where "Any" leaves the filter out. */
export function FilterField({ label, name, options = [] }: FilterFieldProps) {
  return (
    <SelectField label={label} name={name}>
      <option value="">Any</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </SelectField>
  );
}

interface CheckboxGroupProps<T extends string | number> extends FieldProps {
  options: { value: T; label: string }[];
  value: readonly T[];
  onChange: (value: T[]) => void;
}

export function CheckboxGroup<T extends string | number>({
  label,
  error,
  options,
  value,
  onChange,
}: CheckboxGroupProps<T>) {
  const field = useField({ label, error });
  return (
    <fieldset className="grid gap-1.5" aria-describedby={field.control["aria-describedby"]}>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {options.map((option) => (
          <label key={option.value} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={value.includes(option.value)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...value, option.value]
                    : value.filter((item) => item !== option.value),
                )
              }
            />
            {option.label}
          </label>
        ))}
      </div>
      {field.message}
    </fieldset>
  );
}
