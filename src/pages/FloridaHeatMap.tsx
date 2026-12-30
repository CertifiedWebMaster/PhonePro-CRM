import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, ArrowRight } from 'lucide-react';
import { FLORIDA_COUNTY_STATS } from '../lib/crmSuite';
import { PageHeader } from '../components/PageHeader';
import { fmtCurrency } from '../types';

type HeatLayer = 'signups' | 'stormScore' | 'approved' | 'revenue';

const LAYER_LABELS: Record<HeatLayer, string> = {
  signups: 'Customer Signups',
  stormScore: 'Storm Exposure Index',
  approved: 'Approved Claims',
  revenue: 'Revenue Potential',
};

export function FloridaHeatMap() {
  const navigate = useNavigate();
  const [layer, setLayer] = useState<HeatLayer>('signups');
  const [selectedId, setSelectedId] = useState<string>(FLORIDA_COUNTY_STATS[0].id);

  const maxVal = useMemo(
    () => Math.max(1, ...FLORIDA_COUNTY_STATS.map((c) => c[layer])),
    [layer]
  );

  const sorted = useMemo(
    () => [...FLORIDA_COUNTY_STATS].sort((a, b) => b[layer] - a[layer]),
    [layer]
  );

  const active = FLORIDA_COUNTY_STATS.find((c) => c.id === selectedId) || sorted[0];

  const formatMetric = (val: number) => {
    if (layer === 'revenue') return fmtCurrency(val);
    if (layer === 'stormScore') return `${val}/100`;
    return val.toLocaleString();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Florida Heat Map"
        subtitle="County-level signup intensity, storm wind/hail corridors, approved claim clusters, and revenue density."
        actions={
          <button
            type="button"
            onClick={() => navigate('/map')}
            className="btn-primary text-xs"
          >
            <MapPin size={14} />
            Open Live Google Map
          </button>
        }
      />

      {/* Layer Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(LAYER_LABELS) as HeatLayer[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setLayer(k)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              layer === k
                ? 'bg-[#8BF000] text-[#070A05]'
                : 'bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {LAYER_LABELS[k]}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* Interactive Florida SVG Heat Map */}
        <section className="lg:col-span-7 surface-panel p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              {LAYER_LABELS[layer]} Density
            </h2>
            <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
              <span>Low</span>
              <span className="h-2.5 w-24 rounded-full bg-gradient-to-r from-sky-500 via-[#8BF000] via-amber-400 to-rose-500" />
              <span>High</span>
            </div>
          </div>

          <div className="flex items-center justify-center py-2">
            <svg
              viewBox="0 0 240 270"
              className="w-full max-w-[400px] h-[360px]"
              role="img"
              aria-label="Interactive Florida county heat map"
            >
              <defs>
                <radialGradient id="flHot">
                  <stop offset="0%" stopColor="#EF4444" stopOpacity="0.95" />
                  <stop offset="42%" stopColor="#F59E0B" stopOpacity="0.7" />
                  <stop offset="76%" stopColor="#8BF000" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="flMed">
                  <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.85" />
                  <stop offset="55%" stopColor="#8BF000" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
                </radialGradient>
                <radialGradient id="flCool">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.75" />
                  <stop offset="65%" stopColor="#2563EB" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Florida State Outline */}
              <path
                d="M 16 32 L 122 28 L 154 34 L 166 56 L 178 92 L 191 128 L 201 164 L 204 198 L 196 226 L 184 242 L 170 228 L 156 212 L 142 192 L 130 166 L 118 144 L 115 112 L 106 86 L 86 68 L 54 58 L 24 54 L 12 42 Z"
                fill="rgba(56, 189, 248, 0.14)"
                stroke="#38BDF8"
                strokeOpacity="0.65"
                strokeWidth="2"
                strokeLinejoin="round"
              />

              {FLORIDA_COUNTY_STATS.map((c) => {
                const ratio = c[layer] / maxVal;
                const grad = ratio >= 0.78 ? 'url(#flHot)' : ratio >= 0.5 ? 'url(#flMed)' : 'url(#flCool)';
                const isSelected = c.id === active.id;
                const rad = Math.round(c.radius * (0.7 + ratio * 0.7));
                return (
                  <g
                    key={c.id}
                    onClick={() => setSelectedId(c.id)}
                    className="cursor-pointer"
                  >
                    <circle cx={c.cx} cy={c.cy} r={isSelected ? rad + 5 : rad} fill={grad} />
                    <circle
                      cx={c.cx}
                      cy={c.cy}
                      r={isSelected ? 5 : 3.2}
                      fill="#FFFFFF"
                      stroke={isSelected ? '#8BF000' : '#0F172A'}
                      strokeWidth="1.5"
                    />
                    {isSelected && (
                      <text
                        x={c.cx}
                        y={c.cy - 9}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill="currentColor"
                        className="font-display"
                      >
                        {c.name}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* County Detail + Rankings */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="surface-panel p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-[var(--text-muted)]">{active.region}</div>
                <h3 className="font-display text-xl font-extrabold text-[var(--text-primary)]">
                  {active.name} County
                </h3>
              </div>
              <span className="font-mono text-lg font-extrabold text-[var(--accent-lime-text)] tabular-nums">
                {formatMetric(active[layer])}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[var(--bg-elevated)]">
                <div className="text-[var(--text-muted)]">Signups</div>
                <div className="font-mono text-base font-bold text-[var(--text-primary)] tabular-nums">
                  {active.signups}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-elevated)]">
                <div className="text-[var(--text-muted)]">Approved Claims</div>
                <div className="font-mono text-base font-bold text-emerald-500 dark:text-[#8BF000] tabular-nums">
                  {active.approved}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-elevated)]">
                <div className="text-[var(--text-muted)]">Storm Score</div>
                <div className="font-mono text-base font-bold text-amber-500 tabular-nums">
                  {active.stormScore}/100
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-elevated)]">
                <div className="text-[var(--text-muted)]">Avg. Roof Age</div>
                <div className="font-mono text-base font-bold text-[var(--text-primary)] tabular-nums">
                  {active.avgRoofAge} yrs
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/map')}
              className="btn-secondary text-xs w-full"
            >
              Inspect {active.name} Homes on Live Map
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="surface-panel p-5 space-y-2.5 max-h-[300px] overflow-y-auto">
            <div className="text-xs font-bold text-[var(--text-secondary)]">
              Top Counties by {LAYER_LABELS[layer]}
            </div>
            {sorted.map((c, idx) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs transition-colors ${
                  c.id === active.id
                    ? 'bg-[#8BF000]/15 border border-[#8BF000]/45 font-bold text-[var(--text-primary)]'
                    : 'hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                <span className="truncate">
                  {idx + 1}. {c.name} · <span className="opacity-70">{c.region}</span>
                </span>
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {formatMetric(c[layer])}
                </span>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
