import { useStaffPanel } from './StaffPanel';
import { InitialStaffHours } from './InitialStaffHours';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Panel } from '../../components/ui';
import { useAuth } from '../auth/session';
import { can } from '../../../shared/permissions';
import { useUnit, UnitSelector } from './unit';
import {
  Heading,
  Form,
  Table,
  col,
  cmd,
  useQuery,
  QueryState,
  str,
  type Row,
  type Field,
} from './common';
import { WeeklyHours } from './WeeklyHours';
export function ManagerTeam() {
  const { id, unit } = useUnit();
  const { session } = useAuth();
  const c = session!.context;
  const allowed = c.membership?.role === 'manager' && can('manager', 'team.delegate', c.overrides, id);
  const maySchedule = can('manager', 'services.manage', c.overrides, id);
  const q = useQuery<Row[]>('admin', 'manager_team_list', { unit_id: id }, !!id && allowed);
  const [hours, setHours] = useState('');
  const panel = useStaffPanel(() => setHours(''));
  const { edit } = panel;
  const fields: Field[] = [
    { key: 'name', label: 'Nome', required: true },
    { key: 'phone', label: 'Telefone' },
    ...(!edit
      ? [
          { key: 'email', label: 'E-mail', type: 'email', required: true },
          { key: 'password', label: 'Senha inicial', type: 'password', required: true },
          {
            key: 'role',
            label: 'Cargo',
            required: true,
            options: [
              { value: 'barber', label: 'Barbeiro' },
              { value: 'receptionist', label: 'Recepcionista' },
            ],
          },
        ]
      : []),
  ];
  return (
    <>
      <Heading title="Equipe operacional">
        <UnitSelector />
        {allowed && id && panel.toggle}
      </Heading>
      {!allowed || !id ? (
        <Panel title="Acesso restrito">Selecione uma unidade autorizada pelo proprietário.</Panel>
      ) : (
        <>
          <QueryState {...q} />
          {panel.render(
            <Form
              label="Salvar funcionário"
              onCancel={panel.cancel}
              key={id + str(edit ?? {}, 'id')}
              title={edit ? 'Editar funcionário' : 'Novo funcionário'}
              fields={fields}
              initial={edit ? { ...edit, name: edit.display_name } : {}}
              submit={async (p) => {
                const r = await cmd<Row>(
                  'admin',
                  edit ? 'manager_staff_edit' : 'manager_staff_create',
                  {
                    ...p,
                    ...(!edit && maySchedule
                      ? { initial_schedule: p.initial_schedule ?? { by_unit: {} } }
                      : {}),
                    unit_id: id,
                    membership_id: edit?.id,
                  },
                );
                return r;
              }}
              onDone={() => {
                q.reload();
                panel.finish(true);
              }}
            >
              {(values, change) =>
                !edit && maySchedule && unit ? (
                  <InitialStaffHours
                    value={values.initial_schedule}
                    onChange={(v) => {
                      panel.mark();
                      change('initial_schedule', v);
                    }}
                    units={[unit]}
                  />
                ) : null
              }
            </Form>,
          )}
          <Panel title="Equipe" className="staff-list">
            <Table
              data={q.data ?? []}
              columns={[col('Nome', 'display_name'), col('Cargo', 'role'), col('Status', 'status')]}
              actions={(r) => (
                <>
                  <Button className="secondary" onClick={() => panel.begin(r)}>
                    Editar
                  </Button>
                  {maySchedule && r.status === 'active' && (
                    <Button className="secondary" onClick={() => setHours(str(r, 'id'))}>
                      Horários
                    </Button>
                  )}
                </>
              )}
            />
            <Link to="/app/servicos">Vincular serviços</Link>
          </Panel>
          {hours && <WeeklyHours key={id + hours} unitId={id} professionalId={hours} />}
        </>
      )}
    </>
  );
}
