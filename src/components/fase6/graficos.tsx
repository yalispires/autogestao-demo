"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { DIAS_LONGOS, chaveCelula, type MapaOcupacao } from "@/domain/painelGraficos";

/** Cores validadas (daltonismo e contraste): marca para volume, verde-água × vermelho-rosa para aprovado × reprovado, cinza para o período anterior. */
export const COR = { marca: "#c2410c", aprovado: "#0d9488", reprovado: "#be123c", anterior: "#64748b" } as const;

/** Largura real do espaço do gráfico (em pixels), para desenhar com texto do tamanho certo, inclusive no celular. */
function useLargura() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => { const b = el.getBoundingClientRect(); setW(Math.floor(b.width)); setH(Math.floor(b.height)); };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w, h] as const;
}

/** Moldura de um gráfico: título, resumo em uma frase, legenda e, no fim, os números em tabela (para leitura por leitor de tela e conferência). */
export function Moldura({ titulo, resumo, legenda, children, tabela, className = "" }: { titulo: string; resumo?: ReactNode; legenda?: ReactNode; children: ReactNode; tabela?: { cabecalho: string[]; linhas: (string | number)[][] }; className?: string }) {
  return (
    <section aria-label={titulo} className={`flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-900/[0.04] sm:p-5 ${className}`}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h3 className="text-base font-semibold tracking-tight text-slate-900">{titulo}</h3>
          {resumo && <p className="mt-0.5 text-sm text-slate-600">{resumo}</p>}
        </div>
        {legenda && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">{legenda}</div>}
      </div>
      <div className="flex flex-1 flex-col">{children}</div>
      {tabela && tabela.linhas.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-xs font-medium text-slate-500 hover:text-slate-800">Ver os números</summary>
          <div className="mt-2 max-h-64 overflow-auto rounded-xl ring-1 ring-slate-900/[0.08]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-slate-500"><tr>{tabela.cabecalho.map((c, i) => <th key={c} className={`px-3 py-1.5 font-medium ${i > 0 ? "text-right" : ""}`}>{c}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{tabela.linhas.map((l, i) => <tr key={i}>{l.map((c, j) => <td key={j} className={`px-3 py-1.5 ${j > 0 ? "text-right tabular-nums" : ""}`}>{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}

export const Legenda = ({ cor, nome, tracejado }: { cor: string; nome: string; tracejado?: boolean }) => (
  <span className="inline-flex items-center gap-1.5">
    <svg width="14" height="10" aria-hidden>{tracejado ? <line x1="0" x2="14" y1="5" y2="5" stroke={cor} strokeWidth="2" strokeDasharray="3 2" /> : <rect width="14" height="10" rx="3" fill={cor} />}</svg>{nome}
  </span>
);

export const Vazio = ({ children }: { children: ReactNode }) => <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">{children}</p>;

// ---------------- Barras (simples ou empilhadas), com marcador do período anterior ----------------
export interface SerieBarra { id: string; nome: string; cor: string }
export interface PontoBarra { rotulo: string; rotuloLongo: string; valores: number[]; marcador?: number }

/** Maior valor "redondo" para o eixo (0 a 4: inteiros; acima, múltiplos de 2, 5, 10...). */
function eixoMax(max: number) {
  if (max <= 4) return Math.max(2, Math.ceil(max));
  const p = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= max) return m * p;
  return Math.ceil(max);
}

export function GraficoBarras({ pontos, series, chave, marcadorNome, altura = 210, descricao, unidade = "" }: { pontos: PontoBarra[]; series: SerieBarra[]; chave: string; marcadorNome?: string; altura?: number; descricao: string; unidade?: string }) {
  const [ref, w, hMedida] = useLargura();
  const [hover, setHover] = useState<number | null>(null);
  const alt = Math.max(altura, hMedida); // ocupa a altura que o vizinho der, nunca menos que o mínimo
  const m = { e: 30, d: 6, t: 20, b: 26 };
  const n = pontos.length;
  const totais = pontos.map((p) => p.valores.reduce((a, x) => a + x, 0));
  const topo = eixoMax(Math.max(1, ...totais, ...pontos.map((p) => p.marcador ?? 0)));
  const area = { x: m.e, y: m.t, w: Math.max(0, w - m.e - m.d), h: alt - m.t - m.b };
  const slot = n ? area.w / n : 0;
  const larg = Math.max(3, Math.min(34, slot * 0.68));
  const y = (v: number) => area.y + area.h - (v / topo) * area.h;
  const passo = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 56))));
  const mostrarValor = slot >= 22;
  const ticks = topo <= 4 ? Array.from({ length: topo + 1 }, (_, i) => i) : [0, topo / 2, topo];
  const h = hover === null ? null : pontos[hover];

  return (
    <div ref={ref} className="relative w-full flex-1" style={{ minHeight: altura }}>
      {w > 0 && (
        <svg key={chave} width={w} height={alt} role="img" aria-label={descricao} className="absolute inset-0 block overflow-visible" onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={area.x} x2={w - m.d} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#cbd5e1" : "#eef2f6"} strokeWidth={1} />
              <text x={area.x - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#64748b">{t}</text>
            </g>
          ))}
          {pontos.map((p, i) => {
            const cx = area.x + slot * i + slot / 2;
            let base = 0;
            const segs = p.valores.map((v, k) => { const alt = (v / topo) * area.h; const seg = { v, k, y0: base, alt }; base += v; return seg; }).filter((s) => s.v > 0);
            return (
              <g key={i}>
                {i % passo === 0 && <text x={cx} y={alt - 8} textAnchor="middle" fontSize={11} fill="#64748b">{p.rotulo}</text>}
                {segs.map((s, idx) => {
                  const ultimo = idx === segs.length - 1;
                  const yTop = y(s.y0 + s.v), alt = Math.max(1, s.alt - (idx > 0 ? 2 : 0)); // 2px de respiro entre as partes empilhadas
                  const r = Math.min(3, larg / 2, alt);
                  const x0 = cx - larg / 2, x1 = cx + larg / 2, yb = yTop + alt;
                  const d = ultimo ? `M${x0},${yb} V${yTop + r} Q${x0},${yTop} ${x0 + r},${yTop} H${x1 - r} Q${x1},${yTop} ${x1},${yTop + r} V${yb} Z` : `M${x0},${yb} V${yTop} H${x1} V${yb} Z`;
                  return <path key={s.k} d={d} fill={series[s.k].cor} opacity={hover === null || hover === i ? 1 : 0.55} className="anim-barra" style={{ animationDelay: `${Math.min(i, 24) * 14}ms` }} />;
                })}
                {mostrarValor && totais[i] > 0 && <text x={cx} y={y(totais[i]) - 5} textAnchor="middle" fontSize={11} fontWeight={600} fill="#334155" className="anim-surgir" style={{ animationDelay: `${Math.min(i, 24) * 14 + 200}ms` }}>{totais[i]}</text>}
                {p.marcador !== undefined && p.marcador > 0 && <line x1={cx - Math.max(larg / 2 + 2, 6)} x2={cx + Math.max(larg / 2 + 2, 6)} y1={y(p.marcador)} y2={y(p.marcador)} stroke={COR.anterior} strokeWidth={2} strokeDasharray="3 2" />}
                <rect x={area.x + slot * i} y={area.y} width={slot} height={area.h} fill="transparent" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onTouchStart={() => setHover(i)} />
              </g>
            );
          })}
        </svg>
      )}
      {h && hover !== null && (
        <div className="pointer-events-none absolute top-0 z-10 w-44 rounded-xl border border-slate-200 bg-white p-2.5 text-xs shadow-lg" style={{ left: Math.min(Math.max(0, area.x + slot * hover + slot / 2 - 88), Math.max(0, w - 176)) }}>
          <p className="mb-1 font-semibold text-slate-900">{h.rotuloLongo}</p>
          {series.map((s, k) => <p key={s.id} className="flex items-center justify-between gap-2"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: s.cor }} />{s.nome}</span><strong className="tabular-nums text-slate-900">{h.valores[k]}{unidade}</strong></p>)}
          {h.marcador !== undefined && marcadorNome && <p className="mt-1 flex items-center justify-between gap-2 border-t border-slate-100 pt-1 text-slate-500"><span>{marcadorNome}</span><span className="tabular-nums">{h.marcador}{unidade}</span></p>}
        </div>
      )}
    </div>
  );
}

// ---------------- Mapa de ocupação: a grade da agenda (dias × horários) pintada pelo uso ----------------
const RAMPA = ["#fff7ed", "#ffedd5", "#fed7aa", "#fdba74", "#fb923c", "#f97316", "#ea580c", "#c2410c", "#9a3412"];
const passoDe = (pct: number) => Math.min(RAMPA.length - 1, Math.floor((pct / 100) * RAMPA.length));
const DIA_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function MapaCalor({ mapa, chave }: { mapa: MapaOcupacao; chave: string }) {
  return (
    <div>
      <div className="overflow-x-auto">
        <table key={chave} className="w-full table-fixed border-separate border-spacing-[3px] text-center" aria-label="Ocupação por dia da semana e horário">
          <thead>
            <tr>
              <th className="w-11 sm:w-14" />
              {mapa.dias.map((d) => <th key={d} scope="col" className="pb-1 text-xs font-medium text-slate-500">{DIA_CURTO[d]}</th>)}
            </tr>
          </thead>
          <tbody>
            {mapa.horas.map((h) => (
              <tr key={h}>
                <th scope="row" className="pr-1 text-right text-xs font-medium tabular-nums text-slate-500">{String(h).padStart(2, "0")}h</th>
                {mapa.dias.map((d, ci) => {
                  const c = mapa.celulas[chaveCelula(d, h)];
                  if (!c || c.disponivel === 0) return <td key={d} className="h-8 rounded-md border border-dashed border-slate-200 text-[11px] text-slate-300" title={`${DIAS_LONGOS[d]}, ${h}h: sem horário na grade`}>–</td>;
                  const pct = c.pct ?? 0;
                  const i = pct === 0 ? -1 : passoDe(pct);
                  return (
                    <td key={d} title={`${DIAS_LONGOS[d]}, ${String(h).padStart(2, "0")}h: ${c.aulas} aula(s) em ${c.disponivel} horário(s) (${String(pct).replace(".", ",")}%)`}
                      className="anim-surgir h-8 rounded-md text-xs font-semibold tabular-nums" style={{ background: i < 0 ? "#f1f5f9" : RAMPA[i], color: i >= 7 ? "#ffffff" : "#1c1917", animationDelay: `${ci * 40}ms` }}>
                      {Math.round(pct)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">0%<span aria-hidden className="h-2.5 w-24 rounded-full" style={{ background: `linear-gradient(90deg, ${RAMPA.join(",")})` }} />100%</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block h-3 w-4 rounded border border-dashed border-slate-300" />sem horário na grade</span>
      </div>
    </div>
  );
}
