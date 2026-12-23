import React, { useEffect, useRef, useState } from 'react';

export interface NumberFieldProps {
  id?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
  prefix?: string;
  suffix?: string;
  width?: number | string;
  compact?: boolean;
  className?: string;
  ariaLabel?: string;
  disabled?: boolean;
  onChange: (next: number) => void;
}

export const NumberField: React.FC<NumberFieldProps> = ({
  id,
  value,
  min,
  max,
  step = 1,
  precision = 0,
  prefix,
  suffix,
  width,
  compact = false,
  className = '',
  ariaLabel,
  disabled = false,
  onChange,
}) => {
  const formatVal = (n: number): string => {
    if (!Number.isFinite(n)) return '0';
    if (precision <= 0) return String(Math.round(n));
    return n.toFixed(precision).replace(/\.?0+$/, '');
  };

  const clampVal = (n: number): number => {
    let out = n;
    if (min !== undefined && out < min) out = min;
    if (max !== undefined && out > max) out = max;
    const factor = Math.pow(10, Math.max(0, precision));
    return Math.round(out * factor) / factor;
  };

  const [draft, setDraft] = useState<string>(() => formatVal(value));
  const [focused, setFocused] = useState(false);
  const startValRef = useRef(value);

  useEffect(() => {
    if (!focused) {
      setDraft(formatVal(value));
    }
  }, [value, precision, focused]);

  const commit = (raw: string, revertOnInvalid: boolean) => {
    const cleaned = raw.trim().replace(/,/g, '');
    const parsed = Number(cleaned);
    if (cleaned === '' || !Number.isFinite(parsed)) {
      if (revertOnInvalid) setDraft(formatVal(startValRef.current));
      return;
    }
    const clamped = clampVal(parsed);
    onChange(clamped);
    setDraft(formatVal(clamped));
  };

  return (
    <span
      className={`num-field ${compact ? 'compact' : ''} ${focused ? 'focused' : ''} ${disabled ? 'disabled' : ''} ${className}`}
      style={width !== undefined ? { width } : undefined}
      onClick={(e) => e.stopPropagation()}
    >
      {prefix && <span className="num-field-affix">{prefix}</span>}
      <input
        id={id}
        type="text"
        inputMode="decimal"
        className="num-field-input mono"
        value={draft}
        disabled={disabled}
        aria-label={ariaLabel}
        onFocus={(e) => {
          setFocused(true);
          startValRef.current = value;
          e.currentTarget.select();
        }}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          if (/^-?\d*\.?\d+$/.test(next.trim())) {
            const parsed = Number(next.trim());
            if (
              Number.isFinite(parsed) &&
              (min === undefined || parsed >= min) &&
              (max === undefined || parsed <= max)
            ) {
              const factor = Math.pow(10, Math.max(0, precision));
              onChange(Math.round(parsed * factor) / factor);
            }
          }
        }}
        onBlur={() => {
          setFocused(false);
          commit(draft, true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            commit(draft, true);
            (e.currentTarget as HTMLInputElement).blur();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            setDraft(formatVal(startValRef.current));
            onChange(startValRef.current);
            (e.currentTarget as HTMLInputElement).blur();
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            const base = Number.isFinite(Number(draft)) ? Number(draft) : value;
            const next = clampVal(base + delta);
            onChange(next);
            setDraft(formatVal(next));
          }
        }}
      />
      {suffix && <span className="num-field-affix">{suffix}</span>}
    </span>
  );
};
