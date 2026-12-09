import type { ReactNode } from 'react';
import { ValidationText } from '@/shared/components/form/ValidationText';

/** Label + control + optional hint/error, in the panel's existing daisyUI form style. */
export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="form-control">
      <label className="label">
        <span className="label-text text-xs font-medium">{label}</span>
      </label>
      {children}
      {hint && <p className="mt-1 text-[10px] text-base-content/60">{hint}</p>}
      {error && (
        <div className="label">
          <span className="label-text-alt text-error">
            <ValidationText message={error} />
          </span>
        </div>
      )}
    </div>
  );
}
