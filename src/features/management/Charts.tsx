import {formatDateBR} from '../../../shared/dates';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent
} from 'react';
import {
  BarChart3,
  ChartSpline,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { Empty } from '../../components/ui';
import { money, num, str, Table, type Row } from './common';

type Measure = { key: string; label: string; color: string };
type ChartProps = {
  data: Row[];
  keys: Measure[];
  currency?: boolean;
  initial?: 'line' | 'bars';
  compact?: boolean;
  switchable?: boolean;
};
export const colors = [
  'var(--chart-blue)',
  'var(--chart-rose)',
  'var(--chart-mint)',
  'var(--chart-violet)',
  'var(--chart-amber)',
  'var(--chart-cyan)'
];
const numbers = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const shortNumbers = new Intl.NumberFormat('pt-BR', {
  notation: 'compact',
  maximumFractionDigits: 1
});
const dateLabel = formatDateBR;
function smooth(points: number[][]) {
  return points
    .map(([x, y], i) => {
      if (!i) return 'M ' + x + ' ' + y;
      const [px, py] = points[i - 1]!;
      const mid = (px! + x!) / 2;
      return ' C ' + mid + ' ' + py + ', ' + mid + ' ' + y + ', ' + x + ' ' + y;
    })
    .join('');
}
function groupRows(data: Row[], keys: Measure[], limit: number) {
  const size = Math.max(1, Math.ceil(data.length / limit));
  const groups: { first: string; last: string; values: number[] }[] = [];
  for (let i = 0; i < data.length; i += size) {
    const part = data.slice(i, i + size);
    groups.push({
      first: str(part[0]!, 'dt'),
      last: str(part.at(-1)!, 'dt'),
      values: keys.map((k) =>
        part.reduce((sum, row) => sum + num(row, k.key), 0)
      )
    });
  }
  return groups;
}
export function TimelineChart({
  data,
  keys,
  currency = true,
  initial = 'line',
  compact = false,
  switchable = true
}: ChartProps) {
  const [kind, setKind] = useState(initial),
    [width, setWidth] = useState(500),
    [selected, setSelected] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null),
    uid = useId().replace(/:/g, '');
  const hasData = data.some((r) => keys.some((k) => num(r, k.key) !== 0));
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () =>
      setWidth(Math.max(165, Math.floor(node.getBoundingClientRect().width)));
    measure();
    const obs = new ResizeObserver(measure);
    obs.observe(node);
    return () => obs.disconnect();
  }, [hasData]);
  const limit =
    kind === 'bars'
      ? Math.max(4, Math.floor((width - 62) / (keys.length * 10 + 9)))
      : Math.max(24, Math.floor(width / 5));
  const groups = useMemo(
    () => groupRows(data, keys, limit),
    [data, keys, limit]
  );
  const full = (n: number) => (currency ? money(n) : numbers.format(n));
  const short = (n: number) =>
    (currency ? 'R$ ' : '') + shortNumbers.format(currency ? n / 100 : n);
  const dateRange = (g: (typeof groups)[number]) =>
    dateLabel(g.first) + (g.first !== g.last ? ' – ' + dateLabel(g.last) : '');
  if (!hasData) return <Empty>Sem movimentações no período.</Empty>;
  const h = compact ? 150 : 215,
    left = Math.min(
      width / 3,
      Math.max(
        46,
        ...groups.flatMap((g) =>
          g.values.map((v) => short(v).length * 6.4 + 12)
        )
      )
    ),
    right = 12,
    top = 12,
    bottom = h - 24,
    plot = width - left - right;
  const low = Math.min(0, ...groups.flatMap((g) => g.values)),
    high = Math.max(0, ...groups.flatMap((g) => g.values));
  const range = high - low || 1;
  const y = (value: number) =>
    bottom - ((value - low) / range) * (bottom - top);
  const slot = plot / groups.length;
  const x = (i: number) =>
    kind === 'bars' || groups.length === 1
      ? left + (i + 0.5) * slot
      : left + (i * plot) / (groups.length - 1);
  const index =
    selected === null
      ? null
      : Math.min(groups.length - 1, Math.max(0, selected));
  const current = index === null ? null : groups[index]!;
  const ticks = [
    ...new Set([
      low,
      low + range / 2,
      high,
      ...(low < 0 && high > 0 ? [0] : [])
    ])
  ].sort((a, b) => a - b);
  const labelIndices = [
    ...new Set([
      0,
      ...(width >= 330 ? [Math.floor((groups.length - 1) / 2)] : []),
      groups.length - 1
    ])
  ];
  const hit = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const ratio = Math.min(1, Math.max(0, (px - left) / plot));
    setSelected(
      Math.min(
        groups.length - 1,
        kind === 'bars'
          ? Math.floor(ratio * groups.length)
          : Math.round(ratio * (groups.length - 1))
      )
    );
  };
  return (
    <div className={'data-chart ' + (compact ? 'chart-compact' : '')}>
      <div className="chart-head">
        <div className="chart-legend">
          {keys.map((k) => (
            <span key={k.key}>
              <i style={{ background: k.color }} />
              {k.label}
            </span>
          ))}
        </div>
        {switchable && (
          <div className="chart-switch" aria-label="Visualização do gráfico">
            <button
              type="button"
              aria-label="Gráfico de linha"
              aria-pressed={kind === 'line'}
              onClick={() => {
                setKind('line');
                setSelected(null);
              }}
            >
              <ChartSpline size={16} />
            </button>
            <button
              type="button"
              aria-label="Gráfico de barras"
              aria-pressed={kind === 'bars'}
              onClick={() => {
                setKind('bars');
                setSelected(null);
              }}
            >
              <BarChart3 size={16} />
            </button>
          </div>
        )}
      </div>
      <div className="chart-plot" ref={ref}>
        <svg
          role="img"
          aria-label={
            keys.map((k) => k.label).join(' e ') +
            '. Use as setas para consultar os valores.'
          }
          tabIndex={0}
          viewBox={'0 0 ' + width + ' ' + h}
          width="100%"
          height={h}
          onPointerMove={hit}
          onPointerDown={hit}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setSelected(null);
          }}
          onFocus={() => setSelected((i) => i ?? groups.length - 1)}
          onBlur={() => setSelected(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setSelected(null);
              return;
            }
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key))
              return;
            e.preventDefault();
            setSelected(
              e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? groups.length - 1
                  : Math.min(
                      groups.length - 1,
                      Math.max(
                        0,
                        (index ?? 0) + (e.key === 'ArrowRight' ? 1 : -1)
                      )
                    )
            );
          }}
        >
          <defs>
            {keys.map((k, i) => (
              <linearGradient
                key={k.key}
                id={uid + i}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor={k.color} stopOpacity=".38" />
                <stop offset="100%" stopColor={k.color} stopOpacity=".015" />
              </linearGradient>
            ))}
          </defs>
          {ticks.map((v, i) => (
            <g key={i}>
              <line
                className="chart-rule"
                x1={left}
                x2={width - right}
                y1={y(v)}
                y2={y(v)}
                strokeDasharray={v === 0 ? undefined : '3 5'}
              />
              <text x={left - 8} y={y(v) + 4} textAnchor="end">
                {short(v)}
              </text>
            </g>
          ))}
          {labelIndices.map((i) => (
            <text
              key={i}
              x={x(i)}
              y={h - 2}
              textAnchor={
                groups.length === 1
                  ? 'middle'
                  : i === 0
                    ? 'start'
                    : i === groups.length - 1
                      ? 'end'
                      : 'middle'
              }
            >
              {dateLabel(i===groups.length-1 && groups.length>1 ? groups[i]!.last : groups[i]!.first)}
            </text>
          ))}
          {keys.map((k, j) => {
            const points = groups.map((g, i) => [x(i), y(g.values[j]!)]);
            if (kind === 'line') {
              const path = smooth(points);
              return (
                <g className="chart-drawing" key={k.key}>
                  {keys.length === 1 && (
                    <path
                      d={
                        path +
                        ' L ' +
                        x(groups.length - 1) +
                        ' ' +
                        y(0) +
                        ' L ' +
                        x(0) +
                        ' ' +
                        y(0) +
                        ' Z'
                      }
                      fill={'url(#' + uid + j + ')'}
                    />
                  )}
                  <path
                    d={path}
                    stroke={k.color}
                    fill="none"
                    strokeWidth={compact ? 3.4 : 3}
                    strokeLinecap="round"
                  />
                  {(groups.length === 1 || index !== null) && (
                    <circle
                      cx={x(index ?? 0)}
                      cy={points[index ?? 0]![1]}
                      fill={k.color}
                      r="4"
                    />
                  )}
                </g>
              );
            }
            const band = Math.min(slot * 0.76, 56),
              bar = band / keys.length;
            return (
              <g key={k.key} className="chart-drawing">
                {groups.map((g, i) => {
                  const v = g.values[j]!;
                  return (
                    v !== 0 && (
                      <rect
                        key={i}
                        x={x(i) - band / 2 + j * bar}
                        y={Math.min(y(0), y(v))}
                        width={Math.max(0.8, bar - 2)}
                        height={Math.abs(y(0) - y(v))}
                        rx={Math.min(4, bar / 3)}
                        fill={k.color}
                      />
                    )
                  );
                })}
              </g>
            );
          })}
          {index !== null && (
            <line
              className="chart-guide"
              x1={x(index)}
              x2={x(index)}
              y1={top}
              y2={bottom}
              strokeDasharray="3 4"
            />
          )}
        </svg>
        {current && index !== null && (
          <div
            role="status"
            className={
              'chart-tip ' +
              (x(index) > width * 0.53 ? 'tip-left' : 'tip-right')
            }
            style={{ left: Math.max(1, Math.min(width - 1, x(index))) }}
          >
            <strong>{dateRange(current)}</strong>
            {keys.map((k, j) => (
              <span key={k.key}>
                <i style={{ background: k.color }} />
                {k.label} <b>{full(current.values[j]!)}</b>
              </span>
            ))}
          </div>
        )}
      </div>
      {!compact && <ChartTable data={data} keys={keys} format={full} />}
    </div>
  );
}
function ChartTable({
  data,
  keys,
  format
}: {
  data: Row[];
  keys: Measure[];
  format: (n: number) => string;
}) {
  const [open, setOpen] = useState(false),
    [page, setPage] = useState(0);
  const size = 15,
    last = Math.max(0, Math.ceil(data.length / size) - 1),
    shown = Math.min(page, last);
  return (
    <details
      className="chart-details"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>Valores por dia</summary>
      {open && (
        <>
          <Table
            data={data.slice(shown * size, (shown + 1) * size)}
            columns={[
              { label: 'Data', render: (r) => dateLabel(r.dt) },
              ...keys.map((k) => ({
                label: k.label,
                render: (r: Row) => format(num(r, k.key))
              }))
            ]}
          />
          {last > 0 && (
            <div className="chart-pager">
              <button
                aria-label="Dias anteriores"
                disabled={shown === 0}
                onClick={() => setPage(shown - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              {shown + 1} / {last + 1}
              <button
                aria-label="Próximos dias"
                disabled={shown === last}
                onClick={() => setPage(shown + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </details>
  );
}
type Breakdown = {
  data: Row[];
  valueKey?: string;
  currency?: boolean;
  totalLabel?: string;
};
export function Ranking({
  data,
  valueKey = 'cents',
  currency = true
}: Breakdown) {
  const ranked = [...data].sort(
    (a, b) =>
      num(b, valueKey) - num(a, valueKey) ||
      str(a, 'label').localeCompare(str(b, 'label'), 'pt-BR')
  );
  const max = Math.max(0, ...ranked.map((r) => Math.abs(num(r, valueKey))));
  if (!max) return <Empty>Sem registros no período.</Empty>;
  return (
    <ol className="rank-chart">
      {ranked.map((r, i) => {
        const v = num(r, valueKey);
        return (
          <li key={i}>
            <div>
              <span>{str(r, 'label')}</span>
              <b>{currency ? money(v) : numbers.format(v)}</b>
            </div>
            <span className="rank-track">
              <i
                style={{
                  width: (Math.abs(v) / max) * 100 + '%',
                  background: v < 0 ? colors[1] : colors[0]
                }}
              />
            </span>
          </li>
        );
      })}
    </ol>
  );
}
export function RingChart({
  data,
  valueKey = 'cents',
  currency = true,
  totalLabel = 'Total'
}: Breakdown) {
  const positive = data
    .filter((r) => num(r, valueKey) > 0)
    .sort((a, b) => num(b, valueKey) - num(a, valueKey));
  if (data.some((r) => num(r, valueKey) < 0))
    return <Ranking data={data} valueKey={valueKey} currency={currency} />;
  const total = positive.reduce((s, r) => s + num(r, valueKey), 0);
  if (!total) return <Empty>Sem registros no período.</Empty>;
  let start = 0;
  return (
    <div className="ring-chart">
      <div className="ring-figure">
        <svg
          viewBox="0 0 120 120"
          role="img"
          aria-label={
            totalLabel + ' ' + (currency ? money(total) : numbers.format(total))
          }
        >
          {positive.map((r, i) => {
            const amount = (num(r, valueKey) / total) * 100,
              offset = -start;
            start += amount;
            return (
              <circle
                key={i}
                cx="60"
                cy="60"
                r="48"
                fill="none"
                stroke={colors[i % colors.length]}
                strokeWidth="13"
                pathLength="100"
                strokeDasharray={amount + ' ' + (100 - amount)}
                strokeDashoffset={offset}
                transform="rotate(-90 60 60)"
              >
                <title>
                  {str(r, 'label') +
                    ' · ' +
                    (currency ? money(r[valueKey]) : num(r, valueKey))}
                </title>
              </circle>
            );
          })}
        </svg>
        <div>
          <strong title={currency ? money(total) : numbers.format(total)}>
            {currency
              ? 'R$ ' + shortNumbers.format(total / 100)
              : numbers.format(total)}
          </strong>
          <small>{totalLabel}</small>
        </div>
      </div>
      <ul>
        {positive.map((r, i) => (
          <li key={i}>
            <i style={{ background: colors[i % colors.length] }} />
            <span>{str(r, 'label')}</span>
            <strong>
              {currency ? money(r[valueKey]) : numbers.format(num(r, valueKey))}
            </strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
