import { Calendar } from 'lucide-react';
import { useRef } from 'react';
import { displayToIso, isoToDisplay, maskDateInput } from '../utils/format';

interface DateFieldProps {
  label: string;
  value: string; // dd/mm/yy
  onChange: (displayValue: string) => void;
  compact?: boolean;
  required?: boolean;
  id?: string;
}

export function DateField({ label, value, onChange, compact = false, required = false, id }: DateFieldProps) {
  const nativeRef = useRef<HTMLInputElement>(null);

  const openPicker = () => {
    const el = nativeRef.current;
    if (!el) return;
    const iso = displayToIso(value);
    if (iso) el.value = iso;
    if (typeof el.showPicker === 'function') {
      try {
        el.showPicker();
        return;
      } catch {
        // fallback below
      }
    }
    el.click();
  };

  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className={`mb-1 block font-medium text-slate-600 dark:text-slate-300 ${
          compact ? 'text-[11px]' : 'text-xs'
        }`}
      >
        {label}
      </label>
      <div className="relative flex items-center gap-1.5">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          maxLength={8}
          required={required}
          value={value}
          onChange={(e) => onChange(maskDateInput(e.target.value))}
          placeholder="dd/mm/yy"
          className={`w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-900 tabular-nums outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-brand-500 dark:focus:ring-brand-900/50 ${
            compact ? 'min-h-[40px] text-xs' : 'min-h-[44px] text-sm'
          }`}
        />
        <button
          type="button"
          onClick={openPicker}
          aria-label={`${label} ক্যালেন্ডার খুলুন`}
          className={`flex shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 ${
            compact ? 'h-[40px] w-[40px]' : 'h-[44px] w-[44px]'
          }`}
        >
          <Calendar className="h-4 w-4" />
        </button>
        <input
          ref={nativeRef}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute h-px w-px opacity-0"
          onChange={(e) => {
            if (e.target.value) onChange(isoToDisplay(e.target.value));
          }}
        />
      </div>
    </div>
  );
}
