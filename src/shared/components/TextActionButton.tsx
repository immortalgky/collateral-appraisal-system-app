import type { ButtonHTMLAttributes } from 'react';
import clsx from 'clsx';
import Icon from './Icon';

interface TextActionButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  /** Icon name (solid), drawn before the text. */
  icon?: string;
}

/**
 * A small action that sits on a field's label row ("use the template"): text and icon in the
 * primary colour, no box, underlined on hover. Sized like the label beside it (text-xs).
 */
export default function TextActionButton({
  icon,
  className,
  children,
  ...props
}: TextActionButtonProps) {
  return (
    <button
      type="button"
      className={clsx(
        'inline-flex items-center gap-1 rounded text-xs leading-4 font-medium text-(--palette-primary-text) hover:underline focus-visible:outline-2 focus-visible:outline-offset-2',
        className,
      )}
      {...props}
    >
      {icon && <Icon name={icon} style="solid" />}
      {children}
    </button>
  );
}
