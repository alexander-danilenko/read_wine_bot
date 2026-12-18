import { useId, type InputHTMLAttributes, type ReactElement } from "react";
import { inputClass } from "../atoms/inputClass";

// Field is a labelled text input with its help or error text under it.
export function Field({
  label,
  help,
  error,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  help?: string;
  error?: string | undefined;
}): ReactElement {
  const id = useId();
  const invalid = error !== undefined && error !== "";
  const note = error ?? help ?? "";
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {input.required === true && <span aria-hidden> *</span>}
      </label>
      <input
        id={id}
        {...input}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={note !== "" ? `${id}-note` : undefined}
        className={`${inputClass(invalid)} w-full`}
      />
      {note !== "" && (
        <p id={`${id}-note`} className={`text-sm ${invalid ? "text-danger" : "text-hint"}`}>
          {note}
        </p>
      )}
    </div>
  );
}
