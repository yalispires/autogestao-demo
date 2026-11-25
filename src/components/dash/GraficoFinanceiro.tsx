"use client";
import { useId, useState } from "react";
import type { PontoFinanceiro } from "@/domain/dashboards";
import { brl } from "@/lib/money";

const COR = { rec: "var(--serie-laranja, #ea580c)", desp: "var(--serie-azul, #2563eb)" } as const;
const curto = (c: number) => { const r = c / 100; return r >= 1_000_000 ? `${(r / 1_000_000).toFixed(1).replace(".", ",")} mi` : r >= 1000 ? `${(r / 1000).toFixed(r >= 10000 ? 0 : 1).replace(".", ",")} mil` : String(Math.round(r)); };
const topoDe = (max: number) => { if (max <= 0) return 100; const p = 10 ** Math.floor(Math.log10(max)); for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= max) return m * p; return max; };

/** Recebimentos × despesas pagas por período, com valores exatos ao passar o mouse ou focar, e a mesma informação em tabela. */
export function GraficoFinanceiro({ pontos, descricao }: { pontos: PontoFinanceiro[]; descricao: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const id = useId().replace(/:/g, "");
  const W = 560, H = 280, m = { e: 46, d: 10, t: 12, b: 26 };
  const topo = topoDe(Math.max(...pontos.flatMap((p) => [p.recebimentos, p.despesas]), 0));
  const area = { w: W - m.e - m.d, h: H - m.t - m.b };
  const n = pontos.length, slot = area.w / Math.max(1, n);
  const x = (i: number) => m.e + slot * i + slot / 2;
  const y = (v: number) => m.t + area.h - (Math.max(0, v) / topo) * area.h;
  const passo = Math.max(1, Math.ceil(n / 8));
  const p = sel === null ? null : pontos[sel];
  const vazio = pontos.every((v) => v.recebimentos === 0 && v.despesas === 0);
  const linha = (k: "recebimentos" | "despesas") => pontos.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v[k]).toFixed(1)}`).join(" ");
  const series = [["recebimentos", COR.rec, `r${id}`], ["despesas", COR.desp, `d${id}`]] as const;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-700" aria-hidden>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COR.rec }} />Recebimentos</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COR.desp }} />Despesas pagas</span>
      </div>
      {vazio ? <p className="rounded-xl border border-dashed border-slate-200 px-4 py-16 text-center text-sm text-slate-500">Nenhum recebimento ou despesa confirmado neste período.</p> : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={descricao} className="block h-auto w-full" onMouseLeave={() => setSel(null)}>
            <defs>{series.map(([, cor, gid]) => <linearGradient key={gid} id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: cor, stopOpacity: 0.38 }} /><stop offset="1" style={{ stopColor: cor, stopOpacity: 0.02 }} /></linearGradient>)}</defs>
            {[0, 0.25, 0.5, 0.75, 1].map((f) => (
              <g key={f}><line x1={m.e} x2={W - m.d} y1={y(topo * f)} y2={y(topo * f)} className={f === 0 ? "stroke-slate-300" : "stroke-slate-100"} /><text x={m.e - 7} y={y(topo * f) + 4} textAnchor="end" fontSize={11} className="fill-slate-500 tabular-nums">{curto(topo * f)}</text></g>
            ))}
            {n > 1 && series.map(([k, cor, gid]) => (
              <g key={k} className="anim-surgir"><path d={`${linha(k)} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#${gid})`} /><path d={linha(k)} fill="none" style={{ stroke: cor }} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={k === "despesas" ? "6 3" : undefined} /></g>
            ))}
            {series.map(([k, cor]) => pontos.map((v, i) => ((n <= 14 && v[k] > 0) || sel === i) && <circle key={`${k}${i}`} cx={x(i)} cy={y(v[k])} r={sel === i ? 4.5 : 3} style={{ fill: cor }} />))}
            {pontos.map((v, i) => (
              <g key={i} onMouseEnter={() => setSel(i)} onFocus={() => setSel(i)} onBlur={() => setSel(null)} tabIndex={0} role="img" aria-label={`${v.rotuloLongo}: recebimentos ${brl(v.recebimentos)}, despesas ${brl(v.despesas)}`} className="outline-none">
                <rect x={x(i) - slot / 2} y={m.t} width={slot} height={area.h} fill="transparent" />
                {sel === i && <line x1={x(i)} x2={x(i)} y1={m.t} y2={m.t + area.h} className="pointer-events-none stroke-slate-400" strokeDasharray="3 3" />}
                {i % passo === 0 && <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} className="fill-slate-500">{v.rotulo}</text>}
              </g>
            ))}
          </svg>
          {p && (
            <div role="status" aria-live="polite" className="pointer-events-none absolute left-12 top-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs shadow-lg">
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
            <tbody className="divide-y divide-slate-100 tabular-nums">{pontos.map((v, i) => <tr key={i}><td className="py-1">{v.rotuloLongo}</td><td className="py-1 text-right">{brl(v.recebimentos)}</td><td className="py-1 text-right">{brl(v.despesas)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
