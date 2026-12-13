import {formatTimeBR} from '../../../shared/dates';
import { useState, type ReactNode } from 'react';
import { ChevronRight, Clock3, UserRound } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { dateTime, money, rows, str, type Row } from './common';

type Props = {
  data: Row[];
  tz: string;
  labels: Record<string, string>;
  actions: (r: Row) => ReactNode;
};
export function AttendanceBoard({
  data,
  tz,
  labels,
  actions
}: Props) {
  const [selected, setSelected] = useState('');
  const active = data.find((r) => r.id === selected);
  const states = ['scheduled','arrived','waiting','in_service','completed','cancelled'];
  if (data.some((r) => r.status === 'no_show')) states.push('no_show');
  return (
    <>
      <div className="kanban" aria-label="Atendimentos por situação">
        {states.map((status) => {
          const ended = ['completed', 'cancelled', 'no_show'].includes(status);
          const items = data
            .filter((r) => r.status === status)
            .sort(
              (a, b) =>
                (ended ? -1 : 1) *
                  (Date.parse(str(a, 'starts_at')) -
                    Date.parse(str(b, 'starts_at'))) ||
                str(a, 'id').localeCompare(str(b, 'id'))
            );
          return (
            <section
              key={status}
              className={'board-column lane-' + status}
              aria-label={labels[status]}
            >
              <header>
                <i />
                <h2>{labels[status]}</h2>
                <span>{items.length}</span>
              </header>
              <div
                className="board-cards"
                role="region"
                aria-label={
                  labels[status] + ' · ' + items.length + ' atendimentos'
                }
                tabIndex={items.length > 5 ? 0 : undefined}
              >
                {items.map((r) => (
                  <button
                    key={str(r, 'id')}
                    className="board-card"
                    onClick={() => setSelected(str(r, 'id'))}
                  >
                    <span className="board-time">
                      <Clock3 size={13} />
                      {formatTimeBR(r.starts_at,tz)}
                    </span>
                    <strong>
                      {str(r, 'customer_name') || 'Cliente sem identificação'}
                    </strong>
                    <span className="board-pro">
                      <UserRound size={13} />
                      {str(r, 'professional_name')}
                    </span>
                    <ChevronRight size={15} />
                  </button>
                ))}
                {!items.length && (
                  <p className="board-empty">Nenhum atendimento</p>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {active && (
        <Modal
          title={str(active, 'customer_name') || 'Detalhes do atendimento'}
          onClose={() => setSelected('')}
        >
          <p>
            {dateTime(active.starts_at, tz)} ·{' '}
            {str(active, 'professional_name')}
          </p>
          <span className="status">{labels[str(active, 'status')]}</span>
          <p>
            {rows(active, 'services')
              .map((s) => s.name)
              .join(' + ')}{' '}
            · {money(active.price_cents)}
          </p>
          <div className="agenda-detail-actions">{actions(active)}</div>
        </Modal>
      )}
    </>
  );
}
