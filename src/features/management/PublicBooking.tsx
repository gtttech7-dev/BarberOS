import {statusText} from '../../../shared/rc16';
import {DateInput} from '../../components/ui/DateInput';
import {addCalendarDays} from '../../../shared/dates';
import {compressPublicImage} from '../../lib/image-economy';
import {imageFrame,publicSiteUrl} from '../../../shared/rc121';
import {featuredServices,groupServices} from '../../../shared/rc11';
import type {CSSProperties} from 'react';
import {PublicDetails,PublicInstall} from './PublicSections';
import {selectableService,publicLines,publicHttps} from '../../../shared/public-content';
import { ApiError } from '../../lib/api';
import { LegalLinks } from './Privacy';
import { phoneMask } from '../../../shared/br';
import { useState, useRef, useEffect, type FormEvent } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Scissors,
  MapPin,
  Clock,
  CheckCircle2,
  CalendarDays,
  ChevronRight,
  CirclePlus,
  Check,
  Copy,
  Instagram,
  MessageCircle
} from 'lucide-react';
import { Alert, Button, Empty, Panel } from '../../components/ui';
import {
  cmd,
  useQuery,
  QueryState,
  rows,
  obj,
  str,
  num,
  money,
  dateTime,
  phoneLink,
  Heading,
  Form,
  Action,
  type Row,
  type Field
} from './common';
const https = publicHttps;
const addDays = addCalendarDays;
function StoreHeader({ data }: { data: Row }) {
  const unit = obj(data.unit),
    page = obj(data.page);
  const logo = https(page.logo_url),
    wa = page.show_whatsapp===false?undefined:phoneLink(str(unit, 'whatsapp'));
  const [failed, setFailed] = useState('');
  const hero = https(page.photo_url);const [heroFailed,setHeroFailed]=useState('');
  return (
    <header className="store-profile">
      <div className="store-identity">
        <div className="store-logo">
          {logo && failed !== logo ? (
            <img
              src={logo}
              alt={'Logo de ' + str(unit, 'name')}
              referrerPolicy="no-referrer"
              onError={() => setFailed(logo)}
            />
          ) : (
            <Scissors size={27} />
          )}
        </div>
        <div>
          <h1>{str(unit, 'name')}</h1>
        </div>
      </div>
      {page.description ? (
        <p className="store-description">{str(page, 'description')}</p>
      ) : null}
      {hero&&heroFailed!==hero&&<img className="store-hero-photo" src={hero} alt="Ambiente da barbearia" referrerPolicy="no-referrer" onError={()=>setHeroFailed(hero)}/>}
      <div className="store-info">
        {page.show_address===false?null:unit.address ? (
          <div>
            <MapPin size={16} />
            {https(page.location_url) ? (
              <a
                href={https(page.location_url)}
                target="_blank"
                rel="noreferrer"
              >
                {str(unit, 'address')}
              </a>
            ) : (
              <span>{str(unit, 'address')}</span>
            )}
          </div>
        ) : (
          https(page.location_url) && (
            <div>
              <MapPin size={16} />
              <a
                href={https(page.location_url)}
                target="_blank"
                rel="noreferrer"
              >
                Ver localização
              </a>
            </div>
          )
        )}
        {wa && (
          <div>
            <MessageCircle size={16} />
            <a href={wa} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
          </div>
        )}
        {page.instagram ? (
          <div>
            <Instagram size={16} />
            <a
              href={
                'https://www.instagram.com/' +
                encodeURIComponent(str(page, 'instagram'))
              }
              target="_blank"
              rel="noreferrer"
            >
              @{str(page, 'instagram')}
            </a>
          </div>
        ) : null}
      </div>
    </header>
  );
}
function Summary({ booking }: { booking: Row }) {
  const unit = obj(booking.unit);
  return (
    <div className="booking-summary">
      <div>
        <span>Unidade</span>
        <strong>{str(unit, 'name')}</strong>
      </div>
      <div>
        <span>Profissional</span>
        <strong>{str(booking, 'professional_name')}</strong>
      </div>
      <div>
        <span>Serviços</span>
        <strong>
          {rows(booking, 'services')
            .map((s) => str(s, 'name'))
            .join(' + ')}
        </strong>
      </div>
      <div>
        <span>Data e hora</span>
        <strong>
          {dateTime(
            booking.starts_at,
            str(unit, 'timezone') || 'America/Sao_Paulo'
          )}
        </strong>
      </div>
      <div>
        <span>Duração</span>
        <strong>
          {Math.round(
            (Date.parse(str(booking, 'ends_at')) -
              Date.parse(str(booking, 'starts_at'))) /
              60000
          )}{' '}
          min
        </strong>
      </div>
      <div>
        <span>Valor previsto</span>
        <strong>{money(booking.price_cents)}</strong>
      </div>
    </div>
  );
}
function Confirmation({ booking, token }: { booking: Row; token: string }) {
  const unit = obj(booking.unit);
  const link = location.origin + '/reserva/' + token;
  const message = `Olá! Confirmei minha reserva em ${str(unit, 'name')} para ${dateTime(booking.starts_at, str(unit, 'timezone'))}, com ${str(booking, 'professional_name')}.`;
  const wa = phoneLink(str(unit, 'whatsapp'), message);
  const [copied, setCopied] = useState(false);
  return (
    <section className="booking-success">
      <CheckCircle2 size={42} />
      <h1>Reserva confirmada!</h1>
      <p>Seu horário foi registrado. Chegue 5 minutos antes.</p>
      <Summary booking={booking} />
      <p className="muted">
        Guarde o link privado abaixo para cancelar ou reagendar. Não compartilhe
        com terceiros.
      </p>
      <div className="inline-actions">
        <Link className="btn" to={'/reserva/' + token}>
          Gerenciar reserva
        </Link>
        <Button
          className="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(message + '\n' + link);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          <Copy size={16} />
          {copied ? 'Copiado' : 'Copiar informações'}
        </Button>
        {wa && (
          <a
            className="btn secondary"
            href={wa}
            target="_blank"
            rel="noreferrer"
          >
            Enviar WhatsApp
          </a>
        )}
      </div>
      <label>
        Link da reserva
        <input readOnly value={link} onFocus={(e) => e.target.select()} />
      </label>
      <small className="muted">
        O envio de WhatsApp é opcional e não interfere na confirmação.
      </small>
    </section>
  );
}
export function PublicBooking() {
  const { slug = '' } = useParams();
  const q = useQuery<Row>('public', 'catalog', { slug });
  return (
    <main className="booking-root" style={publicColor(obj(q.data?.page).accent_color)}>
      <div className="booking-container">
        <QueryState {...q} />
        {q.data && <BookingFlow key={slug} data={q.data} slug={slug} />}
        <footer className="public-legal">
          <PublicInstall slug={slug}/><span>
            Agendamento por <strong>BarberOS</strong>
          </span>
          <details className="public-documents"><summary>Termos e privacidade</summary><LegalLinks /></details>
        </footer>
      </div>
    </main>
  );
}
function BookingFlow({
  data,
  slug,
  preview = false
}: {
  data: Row;
  slug: string;
  preview?: boolean;
}) {
  const unit = obj(data.unit),
    services = rows(data, 'services'),
    professionals = rows(data, 'professionals'),
    assignments = rows(data, 'assignments');
  const [ids, setIds] = useState<string[]>([]),
    [pro, setPro] = useState(''),
    [date, setDate] = useState(str(unit, 'today')),
    [slot, setSlot] = useState('');
  const [stage, setStage] = useState(0),
    [contact, setContact] = useState({
      first_name: '',
      last_name: '',
      phone: '',
      notes: ''
    });
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState<Row | null>(null);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const heading = useRef<HTMLHeadingElement>(null),
    lastStage = useRef(0);
  useEffect(() => {
    if (stage !== lastStage.current) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: 'nearest' });
      lastStage.current = stage;
    }
  }, [stage]);
  const eligible = professionals.filter((p) =>
    ids.every((id) =>
      assignments.some((a) => a.professional_id === p.id && a.service_id === id)
    )
  );
  const page=obj(data.page);
  const featured=featuredServices(services,page.featured_services);
  const featuredIds=new Set(featured.map(s=>s.id));
  const selected = services.filter((s) => ids.includes(str(s, 'id')));
  const total = selected.reduce((n, s) => n + num(s, 'price_cents'), 0);
  const mins = selected.reduce(
    (n, s) =>
      n +
      Number(
        assignments.find(
          (a) => a.professional_id === pro && a.service_id === s.id
        )?.duration_minutes ?? s.duration_minutes
      ),
    0
  );
  const today = str(unit, 'today'),
    last = today ? addDays(today, num(unit, 'horizon_days')) : '';
  const validDate = Boolean(date && date >= today && (!last || date <= last));
  const slots = useQuery<Row[]>(
    'public',
    'slots',
    { slug, professional_id: pro, service_ids: ids, day: date },
    !preview && stage >= 1 && !!pro && ids.length > 0 && validDate
  );
  const notices=useQuery<Row[]>('public','exception_notices',{slug,day:stage===0?today:date},!preview&&!!today&&(stage===0||validDate));
  const options = (slots.data ?? []).filter(
    (s) => s.status !== 'outside' && s.status !== 'past'
  );
  function resetSlot() {
    setSlot('');
    setError('');
    setRequestId(crypto.randomUUID());
  }
  function changeSelection(id: string) {
    setIds((old) =>
      old.includes(id) ? old.filter((x) => x !== id) : [...old, id]
    );
    setPro('');
    resetSlot();
  }
  async function confirm(e: FormEvent) {
    e.preventDefault();
    if (preview || busy || !slot || slots.loading || slots.error || !options.some(s=>s.status==='free'&&s.starts_at===slot)) {setError('Confira a disponibilidade do horário antes de confirmar.');return;}
    setError('');
    setBusy(true);
    try {
      setResult(
        await cmd<Row>('public', 'book', {
          slug,
          professional_id: pro,
          service_ids: ids,
          starts_at: slot,
          ...contact,
          request_id: requestId
        })
      );
    } catch (e) {
      if (
        e instanceof ApiError &&
        e.status === 409 &&
        e.code !== 'IDEMPOTENCY_CONFLICT'
      ) {
        resetSlot();
        slots.reload();
        setStage(1);
        setError('Este horário não está mais disponível. Escolha outro horário na lista atualizada.');
        return;
      }
      setError(e instanceof Error ? e.message : 'Falha na reserva.');
    } finally {
      setBusy(false);
    }
  }
  if (result)
    return <Confirmation booking={result} token={str(result, 'token')} />;
  const titles = [
    'Escolha seus serviços',
    'Profissional e horário',
    'Revise sua reserva'
  ];
  const renderService = (s:Row) => {
                  const id = str(s, 'id'),
                    chosen = ids.includes(id), available=selectableService(id,assignments,professionals);
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={chosen}
                      disabled={!available || (!chosen && ids.length >= 10)}
                      className={
                        'booking-service ' + (chosen ? 'selected' : '')
                      }
                      onClick={() => changeSelection(id)}
                    >
                      <Scissors className="service-glyph" size={19} />
                      <span className="service-name">
                        <strong>{str(s, 'name')}</strong>{s.category ? <small>{str(s,'category')}</small>:null}{!available&&<small>Agendamento online indisponível</small>}
                        {s.description ? (
                          <small>{str(s, 'description')}</small>
                        ) : null}
                        <small>
                          <Clock size={12} />
                          {num(s, 'duration_minutes')} min
                        </small>
                        <b>{money(s.price_cents)}</b>
                      </span>
                      {chosen ? (
                        <CheckCircle2 size={18} />
                      ) : (
                        <CirclePlus size={18} />
                      )}
                    </button>
                  );
                };
  return (
    <>
      <div className="booking-layout">
        <StoreHeader data={data} />
        <section className="booking-work">
          {(notices.data??[]).length>0&&<section className="booking-summary" aria-label="Comunicados de funcionamento">{(notices.data??[]).map(n=><p key={str(n,'id')}><strong>{str(n,'message')}</strong>{!!n.start_time&&<> · {str(n,'start_time').slice(0,5)} – {str(n,'end_time').slice(0,5)}</>}</p>)}</section>}
          <ol className="booking-progress" aria-label="Etapas do agendamento">
            {['Serviços', 'Horário', 'Confirmação'].map((label, i) => (
              <li
                key={label}
                aria-current={stage === i ? 'step' : undefined}
                className={i <= stage ? 'reached' : ''}
              >
                <span>{i < stage ? <Check size={12} /> : i + 1}</span>
                {label}
              </li>
            ))}
          </ol>
          <h2 ref={heading} tabIndex={-1} className="booking-heading">
            {titles[stage]}
          </h2>
          {stage === 0 && (
            <div className="booking-services">
              {services.length ? (
                <>{featured.length>0&&<section className="featured-services"><h3>Serviços em destaque</h3><div className="featured-grid">{featured.map(renderService)}</div></section>}{groupServices(services.filter(s=>!featuredIds.has(s.id))).map(([category,items])=><details key={category} className="service-category" open={items.some(s=>ids.includes(str(s,'id'))) || undefined}><summary>{category} · {items.length}</summary><div className="booking-services">{items.map(renderService)}</div></details>)}</>
              ) : (
                <Empty>Nenhum serviço disponível no momento.</Empty>
              )}
            </div>
          )}
          {stage === 1 && (
            <div className="booking-picker">
              <div className="fields-grid">
                <label>
                  Profissional
                  <select
                    aria-label="Profissional"
                    value={pro}
                    onChange={(e) => {
                      setPro(e.target.value);
                      resetSlot();
                    }}
                  >
                    <option value="">Escolha o profissional</option>
                    {eligible.map((p) => (
                      <option key={str(p, 'id')} value={str(p, 'id')}>
                        {str(p, 'name')}
                      </option>
                    ))}
                  </select>
                </label>
                <DateInput label="Data"
                    min={today}
                    max={last || undefined}
                    value={date}
                    onChange={(value) => {
                      setDate(value);
                      resetSlot();
                    }}
                  />
              </div>
              {!eligible.length ? (
                <Empty>
                  Nenhum profissional atende a combinação escolhida. Volte e
                  ajuste os serviços.
                </Empty>
              ) : preview ? (
                <p className="muted">
                  Os horários disponíveis aparecem na página publicada.
                </p>
              ) : !validDate ? (
                <p className="muted">
                  Escolha uma data dentro do período de agendamento.
                </p>
              ) : pro ? (
                <>
                  <QueryState {...slots} />
                  <div className="booking-slots">
                    {options.map((s) => (
                      <button
                        type="button"
                        key={str(s, 'starts_at')}
                        className={
                          'slot ' + (slot === s.starts_at ? 'chosen' : '')
                        }
                        aria-pressed={slot === s.starts_at}
                        disabled={slots.loading || !!slots.error || s.status !== 'free'}
                        onClick={() => {
                          setSlot(str(s, 'starts_at'));
                          setRequestId(crypto.randomUUID());
                          setError('');
                        }}
                      >
                        {str(s, 'label')}
                        <small>
                          {s.status === 'free'
                            ? 'Disponível'
                            : s.status === 'blocked'
                              ? 'Indisponível'
                              : 'Ocupado'}
                        </small>
                      </button>
                    ))}
                  </div>
                  {slots.data && !options.some((s) => s.status === 'free') && (
                    <Empty>Sem horários livres nesta data.</Empty>
                  )}
                </>
              ) : (
                <p className="muted">
                  Selecione o profissional para ver os horários.
                </p>
              )}
            </div>
          )}
          {stage === 2 && (
            <form
              id="confirm-booking"
              onSubmit={confirm}
              className="booking-contact"
            >
              <div className="booking-summary">
                <div>
                  <span>Serviços</span>
                  <strong>{selected.map((s) => s.name).join(' + ')}</strong>
                </div>
                <div>
                  <span>Profissional</span>
                  <strong>
                    {str(eligible.find((p) => p.id === pro) ?? {}, 'name')}
                  </strong>
                </div>
                <div>
                  <span>Data e hora</span>
                  <strong>{dateTime(slot, str(unit, 'timezone'))}</strong>
                </div>
                <div>
                  <span>Duração</span>
                  <strong>{mins} min</strong>
                </div>
              </div>
              <div className="fields-grid">
                <label>
                  Nome
                  <input
                    required
                    maxLength={80}
                    autoComplete="given-name"
                    value={contact.first_name}
                    onChange={(e) =>
                      setContact((v) => ({ ...v, first_name: e.target.value }))
                    }
                  />
                </label>
                <label>
                  Sobrenome
                  <input
                    required
                    maxLength={120}
                    autoComplete="family-name"
                    value={contact.last_name}
                    onChange={(e) =>
                      setContact((v) => ({ ...v, last_name: e.target.value }))
                    }
                  />
                </label>
                <label>
                  Telefone / WhatsApp
                  <input
                    required
                    type="tel"
                    maxLength={30}
                    autoComplete="tel"
                    placeholder="(00) 00000-0000"
                    value={contact.phone}
                    onChange={(e) =>
                      setContact((v) => ({
                        ...v,
                        phone: phoneMask(e.target.value)
                      }))
                    }
                  />
                </label>
                <label>
                  Observações (opcional)
                  <textarea
                    maxLength={500}
                    value={contact.notes}
                    onChange={(e) =>
                      setContact((v) => ({ ...v, notes: e.target.value }))
                    }
                  />
                </label>
              </div>
              <p className="muted">
                A barbearia usará seu contato para organizar a reserva. Evite
                dados sensíveis nas observações. Para crianças, informe o
                telefone do responsável. Chegue 5 minutos antes.
              </p>
            </form>
          )}
          {stage===0&&services.length>0&&!services.some(s=>selectableService(str(s,'id'),assignments,professionals))&&<p className="muted">Os serviços estão disponíveis para consulta. O agendamento online ainda não foi configurado pela barbearia.</p>}{stage===0&&ids.length>0&&!eligible.length&&<Alert>Selecione serviços realizados pelo mesmo profissional.</Alert>}{error && <Alert>{error}</Alert>}
          <footer className="booking-footer">
            <div aria-live="polite">
              <span>
                {selected.length}{' '}
                {selected.length === 1 ? 'serviço' : 'serviços'} · {mins} min
              </span>
              <strong>{money(total)}</strong>
            </div>
            <div className="booking-buttons">
              {stage > 0 && (
                <Button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    setStage(stage - 1);
                    setError('');
                  }}
                >
                  Voltar
                </Button>
              )}
              {stage < 2 ? (
                <Button key="next-step" type="button"
                  disabled={
                    stage === 0
                      ? !ids.length || !eligible.length
                      : preview || slots.loading || !!slots.error ||
                        !options.some(
                          (s) => s.status === 'free' && s.starts_at === slot
                        )
                  }
                  onClick={() => setStage(stage + 1)}
                >
                  Continuar <ChevronRight size={16} />
                </Button>
              ) : (
                <Button key="confirm-step" form="confirm-booking" type="submit" disabled={busy||slots.loading||!!slots.error||!options.some(s=>s.status==='free'&&s.starts_at===slot)}>
                  {busy ? 'Confirmando…' : 'Confirmar reserva'}
                </Button>
              )}
            </div>
          </footer>
        </section>
      </div><PublicDetails data={data}/>
    </>
  );
}
export function ManageBooking() {
  const { token = '' } = useParams();
  const q = useQuery<Row>('public', 'manage', { token });
  const [date, setDate] = useState('');
  const [editing, setEditing] = useState(false);
  const unit = obj(q.data?.unit);
  const slots = useQuery<Row[]>(
    'public',
    'manage_slots',
    { token, day: date },
    editing && !!date
  );
  return (
    <main className="booking-root">
      <div className="booking-container booking-manage">
        <div className="public-top">
          <CalendarDays size={20} /> Gerenciar reserva
        </div>
        <QueryState {...q} />
        {q.data && (
          <>
            <h1>
              {q.data.status === 'cancelled'
                ? 'Reserva cancelada'
                : 'Sua reserva'}
            </h1>
            <Summary booking={q.data} />
            <p className="muted">
              Status:{' '}
              {q.data.status === 'scheduled'
                ? 'Confirmada'
                : statusText(q.data.status)}
            </p>
            {q.data.can_change ? (
              <>
                <div className="inline-actions">
                  <Button
                    onClick={() => {
                      setDate(str(unit, 'today'));
                      setEditing((v) => !v);
                    }}
                  >
                    {editing ? 'Fechar reagendamento' : 'Reagendar'}
                  </Button>
                  <Action
                    label="Cancelar reserva"
                    confirm="Cancelar definitivamente esta reserva?"
                    run={() => cmd('public', 'cancel', { token })}
                    after={() => {
                      setEditing(false);
                      q.reload();
                    }}
                  />
                </div>
                {editing && (
                  <Panel title="Escolha o novo horário">
                    <DateInput
                      label="Nova data"
                      value={date}
                      min={str(unit, 'today')}
                      max={
                        str(unit, 'today')
                          ? addDays(
                              str(unit, 'today'),
                              num(unit, 'horizon_days')
                            )
                          : undefined
                      }
                      onChange={setDate}
                    />
                    <QueryState {...slots} />
                    <div className="slot-grid">
                      {(slots.data ?? [])
                        .filter((s) => s.status === 'free')
                        .map((s) => (
                          <Action
                            key={str(s, 'starts_at')}
                            label={str(s, 'label')}
                            confirm="Confirmar este novo horário?"
                            run={() =>
                              cmd('public', 'reschedule', {
                                token,
                                starts_at: s.starts_at
                              }).catch(error=>{
                                if(error instanceof ApiError && error.status===409)slots.reload();
                                throw error;
                              })
                            }
                            after={() => {
                              setEditing(false);
                              q.reload();
                            }}
                          />
                        ))}
                    </div>
                  </Panel>
                )}
              </>
            ) : (
              <p className="muted">
                Esta reserva não pode mais ser alterada online conforme as
                regras da barbearia.
              </p>
            )}
            <Link className="btn secondary" to={'/b/' + str(unit, 'slug')}>
              Voltar ao agendamento
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
const pageFields: Field[] = [
  { key: 'name', label: 'Nome público' },
  {key:'accent_color',label:'Cor principal (#RRGGBB; vazio = padrão)',group:'Identidade visual'},
  { key: 'description', label: 'Descrição breve', type: 'textarea' },
  { key: 'address', label: 'Endereço público' },
  { key: 'whatsapp', label: 'WhatsApp com DDI' },
  { key: 'instagram', label: 'Usuário Instagram (sem @)' },
  { key: 'location_url', label: 'Link HTTPS da localização' },
  { key: 'logo_url', label: 'Logo', type:'hidden' },
  {key:'photo_url',label:'Foto principal',type:'hidden'},
  {key:'gallery',label:'Galeria',type:'hidden'},
  {key:'opening_hours',group:'Informações complementares',label:'Horários públicos',type:'textarea',help:'Uma linha por dia ou grupo. Ex.: Seg a sex: 08:00–12:00 e 13:00–18:00. Vazio usa o expediente da unidade.'},
  {key:'amenities',group:'Informações complementares',label:'Comodidades',type:'textarea',help:'Uma por linha. Ex.: Wi-Fi, café, estacionamento.'},
  {key:'show_team',group:'Equipe e avaliações',label:'Exibir equipe vinculada quando não houver lista manual',type:'checkbox',default:false},
  {key:'team',group:'Equipe e avaliações',label:'Equipe pública',type:'textarea',maxLength:6000,help:'Uma linha por membro: Nome | Especialidade | Descrição | URL da foto opcional. Publique apenas com autorização.'},
  {key:'manual_reviews',group:'Equipe e avaliações',label:'Avaliações manuais',type:'textarea',maxLength:6000,help:'Uma linha por avaliação: Nome | Nota de 1 a 5 | Comentário | Data opcional. Utilize somente avaliações autorizadas.'},
  {key:'show_reviews',group:'Equipe e avaliações',label:'Exibir avaliações manuais',type:'checkbox',default:true},
  {
    key: 'show_address',
    label: 'Exibir endereço',
    type: 'checkbox',
    default: true
  },
  {
    key: 'show_whatsapp',
    label: 'Exibir WhatsApp',
    type: 'checkbox',
    default: true
  },
  { key: 'slug', label: 'Slug (endereço da página)' }
];
function MediaField({unitId,onDone,onCancel,existing='',label='Enviar logo opcional'}:{unitId:string;onDone:(url:string)=>void;onCancel:()=>void;existing?:string;label?:string}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[image,setImage]=useState(existing);
  const [zoom,setZoom]=useState(1),[x,setX]=useState(50),[y,setY]=useState(50),[fit,setFit]=useState<'fit'|'fill'>('fit');
  const drag=useRef<{px:number;py:number;x:number;y:number}|null>(null);
  const [ready,setReady]=useState(false);
  const square=label.toLowerCase().includes('logo');const gallery=label.toLowerCase().includes('galeria');const [ratio,setRatio]=useState('16:9');const width=square?600:1200,height=square?600:gallery&&ratio==='1:1'?1200:gallery&&ratio==='4:3'?900:675;
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const rendered=useRef('');const frameKey=JSON.stringify([image,zoom,x,y,width,height,fit]);
  useEffect(()=>{if(!image)return;let active=true;const img=new Image();img.crossOrigin='anonymous';img.onerror=()=>{if(active){setReady(false);setError('Não foi possível carregar a foto para ajustar o enquadramento. A foto atual foi preservada.')}};img.onload=()=>{const canvas=canvasRef.current;if(!active||!canvas)return;const ctx=canvas.getContext('2d');if(!ctx)return;const f=imageFrame(img.naturalWidth,img.naturalHeight,width,height,fit,zoom,x,y);ctx.clearRect(0,0,width,height);if(!square){ctx.fillStyle='#141c28';ctx.fillRect(0,0,width,height);}ctx.drawImage(img,f.x,f.y,f.width,f.height);rendered.current=JSON.stringify([image,zoom,x,y,width,height,fit]);setReady(true)};img.src=image;return()=>{active=false}},[image,zoom,x,y,width,height,fit,square]);
  async function upload(){const canvas=canvasRef.current;if(!canvas||busy||!ready)return;if(rendered.current!==frameKey){setError('Aguarde a atualização da prévia e tente novamente.');return;}setBusy(true);setError('');try{const blob=await compressPublicImage(canvas,square?'logo':gallery?'gallery':'cover');const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onerror=reject;reader.onload=()=>resolve(String(reader.result).split(',')[1]??'');reader.readAsDataURL(blob)});const r=await cmd<Row>('page','upload',{unit_id:unitId,data,mime:blob.type});onDone(str(r,'url'))}catch(e){setError(e instanceof Error?e.message:'Falha ao enviar imagem.')}finally{setBusy(false)}}
  return <div className="rc11-media"><label>{label}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;setError('');if(file.size>10485760||!['image/jpeg','image/png','image/webp'].includes(file.type)){setError('Escolha uma imagem JPEG, PNG ou WebP de até 10 MB.');return}const reader=new FileReader();reader.onerror=()=>setError('Não foi possível ler a imagem.');reader.onload=()=>{const src=String(reader.result);const probe=new Image();probe.onerror=()=>setError('Imagem inválida.');probe.onload=()=>{setReady(false);setFit('fit');setZoom(1);setX(50);setY(50);setImage(src)};probe.src=src};reader.readAsDataURL(file)}}/></label>{image&&<>{gallery&&<label>Proporção do recorte<select value={ratio} onChange={e=>{setRatio(e.target.value);setZoom(1);setX(50);setY(50)}}><option value="16:9">Paisagem 16:9</option><option value="4:3">Paisagem 4:3</option><option value="1:1">Quadrada</option></select></label>}<div className="inline-actions"><Button type="button" className={fit==='fit'?'':'secondary'} onClick={()=>{setFit('fit');setZoom(1)}}>Imagem inteira</Button><Button type="button" className={fit==='fill'?'':'secondary'} onClick={()=>{setFit('fill');setZoom(1)}}>Preencher</Button></div><canvas ref={canvasRef} width={width} height={height} aria-label="Prévia do recorte" className="crop-preview" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={px:e.clientX,py:e.clientY,x,y}}} onPointerMove={e=>{if(!drag.current)return;const r=e.currentTarget.getBoundingClientRect();setX(Math.max(0,Math.min(100,drag.current.x-(e.clientX-drag.current.px)/r.width*100)));setY(Math.max(0,Math.min(100,drag.current.y-(e.clientY-drag.current.py)/r.height*100)))}} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}/><label>Zoom · {zoom.toFixed(2)}×<input type="range" min="0.25" max="6" step="0.05" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label><label>Posição horizontal<input type="range" min="0" max="100" value={x} onChange={e=>setX(Number(e.target.value))}/></label><label>Posição vertical<input type="range" min="0" max="100" value={y} onChange={e=>setY(Number(e.target.value))}/></label><div className="inline-actions"><Button type="button" className="secondary" disabled={busy} onClick={()=>{setFit('fit');setZoom(1);setX(50);setY(50)}}>Restaurar</Button><Button type="button" disabled={busy} onClick={onCancel}>Cancelar</Button><Button type="button" disabled={busy||!ready} onClick={()=>void upload()}>{busy?'Enviando…':'Salvar enquadramento'}</Button></div></>}{!image&&<Button type="button" className="secondary" onClick={onCancel} disabled={busy}>Cancelar</Button>}{error&&<small role="alert">{error}</small>}</div>;
}
function GalleryPreview({unitId,values,change}:{unitId:string;values:Row;change:(key:string,value:unknown)=>void}){
 const images=publicLines(values.gallery);const [editing,setEditing]=useState<{kind:'logo_url'|'photo_url'|'gallery';index?:number;existing?:string}|null>(null);
 const move=(i:number,delta:number)=>{const next=[...images];const j=i+delta;if(j<0||j>=next.length)return;[next[i],next[j]]=[next[j]!,next[i]!];change('gallery',next.join('\n'))};
 const save=(url:string)=>{if(!editing)return;if(editing.kind==='gallery'){const next=[...images];if(editing.index===undefined)next.push(url);else next[editing.index]=url;change('gallery',next.slice(0,12).join('\n'));}else change(editing.kind,url);setEditing(null)};
 const edit=(kind:'logo_url'|'photo_url'|'gallery',index?:number,existing?:string)=>setEditing({kind,index,existing});
 return <section className="form-block rc122-photo-editor"><h3>Fotos e galeria</h3><p className="muted">Edite as imagens visualmente. Salve o rascunho para confirmar as alterações.</p><div className="rc123-photo-grid">{(['logo_url','photo_url'] as const).map(kind=>{const url=https(values[kind]);const cover=kind==='photo_url';return <article key={kind} className="subpanel rc122-cover-preview"><h4>{cover?'Foto principal':'Logo'}</h4>{url?<img src={url} alt={cover?'Foto principal':'Logo da barbearia'}/>:<p className="muted">Nenhuma imagem.</p>}<div className="inline-actions"><Button type="button" className="secondary" disabled={!!editing} onClick={()=>edit(kind)}>{url?'Alterar foto':'Adicionar foto'}</Button>{url&&<><Button type="button" className="secondary" disabled={!!editing} onClick={()=>edit(kind,undefined,url)}>Ajustar enquadramento</Button><Button type="button" className="secondary" disabled={!!editing} onClick={()=>change(kind,'')}>Remover foto</Button></>}</div></article>})}</div><h4>Galeria · {images.length}/12</h4><div className="rc122-gallery-edit">{images.map((url,i)=><article key={url+i}>{https(url)&&<img src={https(url)} alt={'Foto '+(i+1)}/>}<strong>Foto {i+1}</strong><div className="inline-actions"><Button type="button" className="secondary" disabled={!!editing} onClick={()=>edit('gallery',i,url)}>Ajustar enquadramento</Button><Button type="button" className="secondary" disabled={!!editing} onClick={()=>edit('gallery',i)}>Substituir</Button><Button type="button" className="secondary" disabled={!!editing||i===0} onClick={()=>move(i,-1)} aria-label="Mover foto para trás">Anterior</Button><Button type="button" className="secondary" disabled={!!editing||i===images.length-1} onClick={()=>move(i,1)} aria-label="Mover foto para frente">Próxima</Button><Button type="button" className="secondary" disabled={!!editing} onClick={()=>change('gallery',images.filter((_,j)=>j!==i).join('\n'))}>Remover</Button></div></article>)}</div>{images.length<12&&<Button type="button" disabled={!!editing} onClick={()=>edit('gallery')}>Adicionar foto à galeria</Button>}{editing&&<div className="subpanel rc123-active-photo"><h4>{editing.kind==='logo_url'?'Editar logo':editing.kind==='photo_url'?'Editar foto principal':'Editar foto da galeria'}</h4><MediaField key={editing.kind+String(editing.index)} unitId={unitId} existing={editing.existing} label={editing.kind==='logo_url'?'Escolher logo':editing.kind==='gallery'?'Escolher foto da galeria':'Escolher foto principal'} onDone={save} onCancel={()=>setEditing(null)}/></div>}</section>
}
function PublicSiteActions({slug,published,preview,edit}:{slug:string;published:boolean;preview:()=>void;edit:()=>void}){const [copy,setCopy]=useState('');const url=publicSiteUrl(window.location.origin,slug);return <div className="public-site-actions"><span className="muted">{published?'Publicado':'Rascunho'}</span><div className="inline-actions"><Button type="button" className="secondary" disabled={!published||!url} onClick={async()=>{try{await navigator.clipboard.writeText(url);setCopy('Link copiado.')}catch{setCopy(url)}}}>Copiar link</Button>{published&&url?<a className="btn secondary" href={url} target="_blank" rel="noreferrer">Abrir site</a>:<Button type="button" className="secondary" disabled>Abrir site</Button>}<Button type="button" className="secondary" onClick={edit}>Editar site</Button><Button type="button" className="secondary" onClick={preview}>Pré-visualizar</Button></div>{copy&&<small role="status">{copy}</small>}</div>}
export function SiteEditor({ownerUnitId}:{ownerUnitId?:string}={}) {
  const { unitId:routeUnitId = '' } = useParams();
  const unitId=ownerUnitId??routeUnitId;
  const page = useQuery<Row>('page', 'get', { unit_id: unitId });
  const preview = useQuery<Row>('page', 'preview', { unit_id: unitId });
  const [revisionsOpen,setRevisionsOpen]=useState(false);
  const revisions=useQuery<Row[]>('page','revisions',{unit_id:unitId},revisionsOpen);
  const [mobile, setMobile] = useState(false);
  const [publication, setPublication] = useState(false);
  const [draftKey, setDraftKey] = useState(0);
  useEffect(()=>{if(page.data&&preview.data&&window.location.hash==='#site-preview')document.getElementById('site-preview')?.scrollIntoView({behavior:'smooth'});},[page.data,preview.data]);
  const initial = {
    ...obj(page.data?.draft),
    slug: str(obj(preview.data?.unit), 'slug')
  };
  const reload = () => {
    page.reload();
    preview.reload();
    setDraftKey((k) => k + 1);
  };
  return (
    <>
      <Heading
        title="Editor do agendamento público"
        description="Edite o rascunho, confira a prévia e publique quando estiver pronto."
      >{page.data&&preview.data&&<PublicSiteActions slug={str(obj(preview.data.unit),'slug')} published={Boolean(page.data.published_at)} edit={()=>document.getElementById('site-edit')?.scrollIntoView({behavior:'smooth'})} preview={()=>document.getElementById('site-preview')?.scrollIntoView({behavior:'smooth'})}/>}</Heading>
      <QueryState {...page} />
      <QueryState {...preview} />
      {page.data && preview.data && (
        <>
          <div id="site-edit"/>
          <Form
            key={unitId + draftKey}
            title="Identidade e informações públicas"
            fields={[...pageFields.filter(f=>!ownerUnitId||f.key!=='slug'),{key:'featured_services',label:'Ordem dos destaques',type:'hidden'}]}
            initial={initial}
            submit={(p) => {
              const { slug, ...draft } = p;
              if(publication&&!window.confirm("As alterações serão exibidas publicamente aos clientes. Confirma a publicação?"))throw Error("Publicação cancelada.");
              return cmd('page', publication ? 'publish' : 'save', {
                unit_id: unitId,
                slug,
                draft
              });
            }}
            onDone={()=>{reload();revisions.reload()}}
            label={publication ? 'Publicar site' : 'Salvar rascunho'}
          >
            {(values, change) => (
              <>
                <GalleryPreview unitId={unitId} values={values} change={change}/>
                <label>Cor principal <input type="color" value={/^#[0-9a-f]{6}$/i.test(String(values.accent_color))?String(values.accent_color):'#438CFF'} onChange={e=>change('accent_color',e.target.value)}/></label><Button type="button" className="secondary" onClick={()=>change('accent_color','')}>Restaurar cor padrão</Button><FeaturedEditor services={rows(preview.data,'services')} value={values.featured_services} change={v=>change('featured_services',v)}/>
                <label className="check-field">
                  <input
                    type="checkbox"
                    checked={publication}
                    onChange={(e) => setPublication(e.target.checked)}
                  />{' '}
                  Publicar esta versão ao salvar
                </label>
              </>
            )}
          </Form>
          <details className="panel" onToggle={e=>setRevisionsOpen(e.currentTarget.open)}><summary>Versões publicadas anteriores</summary>{revisionsOpen&&<><QueryState {...revisions}/>{(revisions.data??[]).map(r=><div key={str(r,'id')} className="inline-actions"><span>{dateTime(r.created_at,str(obj(preview.data?.unit),'timezone'))}</span><Action label="Restaurar no rascunho" confirm="Substituir o rascunho por esta versão? O site publicado não será alterado." run={()=>cmd('page','restore',{unit_id:unitId,revision_id:r.id})} after={reload}/></div>)}</>}</details>
          {rows(preview.data,'services').some(s=>!selectableService(str(s,'id'),rows(preview.data,'assignments'),rows(preview.data,'professionals')))&&<Alert>Há serviços publicados sem profissional vinculado. No painel da barbearia, acesse Configurações → Serviços e categorias → Serviços e vincule os profissionais.</Alert>}
          <div id="site-preview" className="inline-actions">
            <Button className="secondary" onClick={() => setMobile((v) => !v)}>
              {mobile ? 'Prévia desktop' : 'Prévia mobile'}
            </Button>
            {page.data.published_at ? (
              <>
                <Action
                  label="Despublicar"
                  confirm="Retirar a página pública do ar?"
                  run={() => cmd('page', 'unpublish', { unit_id: unitId })}
                  after={reload}
                />
              </>
            ) : (
              <span className="muted">Rascunho ainda não publicado.</span>
            )}
          </div>
          <div
            className={
              'booking-root editor-preview ' + (mobile ? 'mobile-preview' : '')
            } style={publicColor(obj(preview.data.page).accent_color)}
          >
            <div className="booking-container">
              <BookingFlow
                key={draftKey}
                data={preview.data}
                slug={str(obj(preview.data.unit), 'slug')}
                preview
              />
            </div>
          </div>
        </>
      )}
    </>
  );
}

function FeaturedEditor({services,value,change}:{services:Row[];value:unknown;change:(v:string)=>void}){const chosen=featuredServices(services,value);const ids=chosen.map(r=>str(r,'id'));const update=(next:string[])=>change(next.length?next.join(','):'none');return <section className="form-block"><h3>Serviços em destaque</h3><p className="muted">Escolha e ordene os serviços disponíveis. Por padrão, seis.</p>{chosen.map((r,i)=><div key={str(r,'id')} className="inline-actions"><span>{str(r,'name')}</span><Button type="button" className="secondary" disabled={!i} onClick={()=>{const next=[...ids];[next[i-1],next[i]]=[next[i]!,next[i-1]!];update(next)}}>Subir</Button><Button type="button" className="secondary" onClick={()=>update(ids.filter(x=>x!==r.id))}>Remover</Button></div>)}<label>Adicionar destaque<select value="" onChange={e=>{if(e.target.value)update([...ids,e.target.value])}}><option value="">Selecione</option>{services.filter(s=>!ids.includes(str(s,'id'))).map(s=><option key={str(s,'id')} value={str(s,'id')}>{str(s,'name')}</option>)}</select></label><Button type="button" className="secondary" onClick={()=>change('')}>Restaurar padrão</Button></section>}
function publicColor(value:unknown):CSSProperties{const hex=String(value??'');if(!/^#[0-9a-f]{6}$/i.test(hex))return {};return {'--public-accent':hex} as CSSProperties;}
