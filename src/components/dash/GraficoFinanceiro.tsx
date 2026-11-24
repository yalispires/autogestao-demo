"use client";
import { useState } from "react";
import type { PontoFinanceiro } from "@/domain/dashboards";
import { brl } from "@/lib/money";

const COR = { rec: "#0f766e", desp: "#be123c" } as const;
const curto = (c: number) => { const r = c / 100; return r >= 1_000_000 ? `${(r / 1_000_000).toFixed(1).replace(".", ",")} mi` : r >= 1000 ? `${(r / 1000).toFixed(r >= 10000 ? 0 : 1).replace(".", ",")} mil` : String(Math.round(r)); };
const topoDe = (max: number) => { if (max <= 0) return 100; const p = 10 ** Math.floor(Math.log10(max)); for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= max) return m * p; return max; };

/** Recebimentos × despesas pagas por período, com valores exatos ao passar o mouse ou focar, e a mesma informação em tabela. */
export function GraficoFinanceiro({ pontos, descricao }: { pontos: PontoFinanceiro[]; descricao: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const W = 640, H = 220, m = { e: 44, d: 8, t: 12, b: 26 };
  const topo = topoDe(Math.max(...pontos.flatMap((p) => [p.recebimentos, p.despesas]), 0));
  const area = { w: W - m.e - m.d, h: H - m.t - m.b };
  const n = pontos.length, slot = area.w / Math.max(1, n), larg = Math.max(2, Math.min(16, slot * 0.34));
  const y = (v: number) => m.t + area.h - (v / topo) * area.h;
  const passo = Math.max(1, Math.ceil(n / 10));
  const p = sel === null ? null : pontos[sel];
  const vazio = pontos.every((x) => x.recebimentos === 0 && x.despesas === 0);

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600" aria-hidden>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COR.rec }} />Recebimentos</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COR.desp }} />Despesas pagas</span>
      </div>
      {vazio ? <p className="rounded-xl bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">Nenhum recebimento ou despesa confirmado neste período.</p> : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={descricao} className="block h-auto w-full" onMouseLeave={() => setSel(null)}>
            {[0, topo / 2, topo].map((t) => (
              <g key={t}><line x1={m.e} x2={W - m.d} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#cbd5e1" : "#eef2f6"} /><text x={m.e - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#64748b" className="tabular-nums">{curto(t)}</text></g>
            ))}
            {pontos.map((x, i) => {
              const cx = m.e + slot * i + slot / 2;
              return (
                <g key={i} onMouseEnter={() => setSel(i)} onFocus={() => setSel(i)} onBlur={() => setSel(null)} tabIndex={0} role="img" aria-label={`${x.rotuloLongo}: recebimentos ${brl(x.recebimentos)}, despesas ${brl(x.despesas)}`} className="outline-none">
                  <rect x={cx - slot / 2} y={m.t} width={slot} height={area.h} fill={sel === i ? "#fff7ed" : "transparent"} />
                  <rect x={cx - larg - 1} y={y(x.recebimentos)} width={larg} height={Math.max(0, m.t + area.h - y(x.recebimentos))} rx={2} fill={COR.rec} />
                  <rect x={cx + 1} y={y(x.despesas)} width={larg} height={Math.max(0, m.t + area.h - y(x.despesas))} rx={2} fill={COR.desp} />
                  {i % passo === 0 && <text x={cx} y={H - 8} textAnchor="middle" fontSize={11} fill="#64748b">{x.rotulo}</text>}
                </g>
              );
            })}
          </svg>
          {p && (
            <div role="status" aria-live="polite" className="pointer-events-none absolute left-2 top-0 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-md">
              <p className="mb-1 font-semibold text-slate-900">{p.rotuloLongo}</p>
              <p className="tabular-nums" style={{ color: COR.rec }}>Recebimentos: {brl(p.recebimentos)}</p>
              <p className="tabular-nums" style={{ color: COR.desp }}>Despesas: {brl(p.despesas)}</p>
            </div>
          )}
        </div>
      )}
      <details className="mt-2 text-xs text-slate-500">
        <summary className="cursor-pointer rounded px-1 py-0.5 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-orange-600">Ver em tabela</summary>
        <div className="mt-2 max-h-56 overflow-auto">
          <table className="w-full text-left">
            <thead className="sticky top-0 bg-white text-slate-500"><tr><th className="py-1 font-medium">Período</th><th className="py-1 text-right font-medium">Recebimentos</th><th className="py-1 text-right font-medium">Despesas</th></tr></thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">{pontos.map((x, i) => <tr key={i}><td className="py-1">{x.rotuloLongo}</td><td className="py-1 text-right">{brl(x.recebimentos)}</td><td className="py-1 text-right">{brl(x.despesas)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
