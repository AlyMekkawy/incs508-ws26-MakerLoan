'use client';

import { useId } from 'react';

interface FieldBase {
  label: React.ReactNode;
  /** Small help text under the field. */
  hint?: React.ReactNode;
  /** Validation message; marks the field invalid. */
  error?: string | null;
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: FieldBase & { id: string; children: React.ReactNode }) {
  return (
    <div className={`field${error ? ' invalid' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && !error && (
        <small id={`${id}-hint`} className="muted">
          {hint}
        </small>
      )}
      {error && (
        <small id={`${id}-error`} className="error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

function a11y(id: string, hint: unknown, error: unknown) {
  return {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  };
}

/** <TextField label="University ID" name="universityId" required /> */
export function TextField({
  label,
  hint,
  error,
  id,
  ...input
}: FieldBase & React.InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field id={fid} label={label} hint={hint} error={error}>
      <input {...input} {...a11y(fid, hint, error)} />
    </Field>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/** <SelectField label="Item" name="itemId" options={[...]} placeholder="Choose an item" /> */
export function SelectField({
  label,
  hint,
  error,
  id,
  options,
  placeholder,
  ...select
}: FieldBase &
  React.SelectHTMLAttributes<HTMLSelectElement> & {
    options: SelectOption[];
    /** Disabled first option shown until something is picked. */
    placeholder?: string;
  }) {
  const auto = useId();
  const fid = id ?? auto;
  const uncontrolled = select.value === undefined && select.defaultValue === undefined;
  return (
    <Field id={fid} label={label} hint={hint} error={error}>
      <select
        {...select}
        defaultValue={placeholder && uncontrolled ? '' : select.defaultValue}
        {...a11y(fid, hint, error)}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** <TextAreaField label="Reason" name="reason" rows={3} /> */
export function TextAreaField({
  label,
  hint,
  error,
  id,
  ...textarea
}: FieldBase & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <Field id={fid} label={label} hint={hint} error={error}>
      <textarea {...textarea} {...a11y(fid, hint, error)} />
    </Field>
  );
}

/** <Button variant="danger" loading={busy}>Deny</Button> — defaults to type="submit" like a plain <button>. */
export function Button({
  variant = 'primary',
  loading,
  disabled,
  children,
  className,
  ...button
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
}) {
  return (
    <button
      {...button}
      className={`button ${variant}${className ? ` ${className}` : ''}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading ? 'Working…' : children}
    </button>
  );
}
