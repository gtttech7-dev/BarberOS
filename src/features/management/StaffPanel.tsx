import { useEffect, useRef, useState, type ReactNode } from 'react';
import { UserPlus, X } from 'lucide-react';
import { Button } from '../../components/ui';
import type { Row } from './common';
import './staff-panel.css';

export function useStaffPanel(reset: () => void) {
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<Row | null>(null);
  const [notice, setNotice] = useState('');
  const dirty = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  useEffect(() => {
    if (!open) return;
    const first = panel.current?.querySelector<HTMLInputElement>('input:not([type="hidden"])');
    first?.focus({ preventScroll: true });
    const bounds = first?.getBoundingClientRect();
    if (bounds && (bounds.top < 84 || bounds.bottom > window.innerHeight - 88))
      panel.current?.scrollIntoView({ block: 'start' });
  }, [open, edit]);
  function canLeave() {
    return (
      !closing.current &&
      !panel.current?.querySelector('form[aria-busy=true]') &&
      (!dirty.current || window.confirm('Descartar as alterações que ainda não foram salvas?'))
    );
  }
  function begin(person: Row | null) {
    if (!canLeave()) return false;
    dirty.current = false;
    reset();
    setNotice('');
    setEdit(person);
    setOpen(true);
    return true;
  }
  function finish(saved = false, afterClose?: () => void) {
    if (!saved && !canLeave()) return;
    const node = panel.current;
    const close = () => {
      closing.current = false;
      dirty.current = false;
      setOpen(false);
      setEdit(null);
      reset();
      if (saved)
        setNotice(edit ? 'Funcionário atualizado com sucesso.' : 'Funcionário cadastrado com sucesso.');
      document.getElementById('staff-toggle')?.focus();
      afterClose?.();
    };
    if (node?.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      closing.current = true;
      node.inert = true;
      node
        .animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-5px)' }], { duration: 100 })
        .finished.then(close, close);
    } else close();
  }
  const cancel = () => finish(false);
  const toggle = (
    <Button
      type="button"
      id="staff-toggle"
      aria-expanded={open}
      aria-controls="staff-panel"
      onClick={() => (open ? cancel() : begin(null))}
    >
      {open ? <X size={18} aria-hidden /> : <UserPlus size={18} aria-hidden />}
      {open ? (edit ? 'Fechar edição' : 'Fechar cadastro') : 'Novo funcionário'}
    </Button>
  );
  const mark = () => {
    dirty.current = true;
  };
  const render = (children: ReactNode) => (
    <>
      {notice && (
        <p className="success-message" role="status">
          {notice}
        </p>
      )}
      {open && (
        <div
          id="staff-panel"
          ref={panel}
          className="staff-panel"
          onChangeCapture={mark}
          onClickCapture={(e) => {
            if ((e.target as Element).closest('.multi-chip')) mark();
          }}
        >
          <Button
            type="button"
            className="secondary icon-btn staff-close"
            onClick={cancel}
            aria-label={edit ? 'Fechar painel de edição' : 'Fechar painel de cadastro'}
          >
            <X size={18} aria-hidden />
          </Button>
          {children}
        </div>
      )}
    </>
  );
  return { edit, open, begin, finish, cancel, mark, toggle, render };
}
