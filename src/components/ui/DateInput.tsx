import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from 'react';
import { CalendarDays } from 'lucide-react';
import { dateFromBR, formatDateBR, isISODate } from '../../../shared/dates';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'min' | 'max'> & {
  label: string; value: string; onChange: (value: string) => void; min?: string; max?: string;
  help?: string; optional?: boolean; fieldClassName?: string;
};
export function DateInput({ label, value, onChange, min, max, id, required, disabled, help, optional, fieldClassName = '', ...props }: Props) {
  const generated = useId();
  const inputId = id ?? generated;
  const textInput = useRef<HTMLInputElement>(null);
  const helpId = `${inputId}-help`;
  const describedBy = [props['aria-describedby'], help ? helpId : undefined].filter(Boolean).join(' ') || undefined;
  const [text, setText] = useState(isISODate(value) ? formatDateBR(value) : '');
  useEffect(() => { setText(isISODate(value) ? formatDateBR(value) : ''); }, [value]);
  useEffect(() => {
    const iso = dateFromBR(text);
    const invalid = !!text && (!iso || (!!min && iso < min) || (!!max && iso > max));
    textInput.current?.setCustomValidity(invalid ? 'Informe uma data válida no formato DD/MM/AAAA, dentro do período permitido.' : '');
  }, [text, min, max]);
  function change(next: string) {
    const digits = next.replace(/\D/g, '').slice(0, 8);
    const masked = digits.length <= 2 ? digits : digits.length <= 4 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    setText(masked);
    const iso = dateFromBR(masked);
    if (iso && (!min || iso >= min) && (!max || iso <= max)) onChange(iso);
    else if (!masked) onChange('');
  }
  // The caption labels only the text field. The native picker is a sibling with
  // its own accessible name, so its ISO value never becomes part of that label.
  return <span className={`br-date-field ${fieldClassName}`.trim()}>
    <label className="field-caption" htmlFor={inputId}>{label}{required ? <small className="required-mark" aria-hidden="true">*</small> : optional ? <small className="optional-mark" aria-hidden="true">Opcional</small> : null}</label>
    <span className="br-date-input">
      <input {...props} id={inputId} ref={textInput} type="text" inputMode="numeric" lang="pt-BR" placeholder="DD/MM/AAAA" maxLength={10} value={text} required={required} disabled={disabled} aria-describedby={describedBy} onChange={event => change(event.target.value)} />
      <span className="br-date-picker">
        <CalendarDays size={18} aria-hidden="true" />
        <input type="date" lang="pt-BR" value={isISODate(value) ? value : ''} min={min} max={max} disabled={disabled} readOnly={props.readOnly} aria-label={`${props['aria-label'] ?? label}: abrir calendário`} aria-describedby={describedBy} onChange={event => { const next = event.target.value; if (!next || isISODate(next)) { setText(next ? formatDateBR(next) : ''); onChange(next); } }} />
      </span>
    </span>
    {help && <small id={helpId} className="muted context-help">{help}</small>}
  </span>;
}
