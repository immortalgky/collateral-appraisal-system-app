import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useVariableHints } from './VariableHints';

type Field = HTMLInputElement | HTMLTextAreaElement;

/**
 * An expression input (`children`, one input or textarea) with an "Insert variable" menu under
 * it. Picking a name puts it at the caret (end of the text if the input never had focus) and keeps
 * the rest. It goes through the same `input` event a keystroke raises, so the form's own
 * onChange / commit / undo handling sees it.
 */
export function WithInsertVariable({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation('workflowBuilder');
  const hints = useVariableHints();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // where the caret was when the input lost focus (the menu button takes it)
  const caret = useRef<[number, number] | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const insert = (name: string) => {
    const el = box.current?.querySelector<Field>('input, textarea');
    if (!el) return;
    const end = el.value.length;
    const [from, to] = (caret.current ?? [end, end]).map(p => Math.min(p, end));
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
    // the native setter, so React's value tracker sees a change and raises onChange
    Object.getOwnPropertyDescriptor(proto.prototype, 'value')!.set!.call(
      el,
      el.value.slice(0, from) + name + el.value.slice(to),
    );
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.focus();
    const pos = from + name.length;
    el.setSelectionRange(pos, pos);
    caret.current = [pos, pos];
    setOpen(false);
  };

  return (
    <div className={className}>
      <div
        ref={box}
        onBlur={e => {
          const el = e.target as Field;
          caret.current = [
            el.selectionStart ?? el.value.length,
            el.selectionEnd ?? el.value.length,
          ];
        }}
      >
        {children}
      </div>
      <button
        type="button"
        className="btn btn-ghost btn-xs mt-0.5 h-5 min-h-0 px-1 text-[10px]"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t('forms.variables.insert')} ▾
      </button>
      {open && (
        <ul className="mt-0.5 max-h-48 overflow-y-auto rounded-md border border-base-300 bg-base-100">
          {hints.map(h => (
            <li key={h.name}>
              <button
                type="button"
                className="flex w-full flex-col items-start px-2 py-1 text-left hover:bg-base-200"
                onClick={() => insert(h.name)}
              >
                <code className="font-mono text-xs">{h.name}</code>
                <span className="text-[10px] text-base-content/60">{h.source}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
