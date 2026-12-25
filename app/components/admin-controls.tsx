import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router";

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="lg-seg">
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option)}
          className="lg-press"
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function Popover({
  label,
  trigger,
  triggerClass,
  panelClass,
  className = "relative",
  children,
}: {
  label: string;
  trigger: ReactNode;
  triggerClass: string;
  panelClass: string;
  className?: string;
  children: ReactNode;
}) {
  const { key } = useLocation();
  const [state, setState] = useState({ open: false, key });
  // Closes on navigation, and stays closed when the user goes back to the same entry.
  if (state.key !== key) setState({ open: false, key });
  const open = state.open && state.key === key;
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = () => setState((s) => ({ ...s, open: false }));
    const onKey = (e: KeyboardEvent) => {
      // A field inside the panel may use Escape for itself first.
      if (e.key !== "Escape" || e.defaultPrevented) return;
      close();
      button.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  return (
    <div ref={root} className={className}>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setState({ open: !open, key })}
        className={triggerClass}
      >
        {trigger}
      </button>
      <div
        id={id}
        hidden={!open}
        className={`lg-glass lg-glass-text absolute z-40 rounded-3xl ${panelClass}`}
      >
        {open ? children : null}
      </div>
    </div>
  );
}
