"use client";
import { useState } from "react";
import { Badge, Card, Chips, StatCard } from "@/components/ui";
import { CENARIOS_PADRAO, NOME_CENARIO, cenariosDe, definirCenarios, fluxoProjetado, fluxoRealizado, type CenarioId, type DiaProjetado } from "@/domain/fluxo";
import { nomeDaCategoria } from "@/domain/despesas";
import { periodo, type PeriodoId } from "@/domain/indicadores";
import { HOJE } from "@/domain/relogio";
import { addDays, brl } from "@/lib/money";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useEscopoUnidade, useUsuarioAtual } from "@/components/fase3/shared";

const IDS: CenarioId[] = ["conservador", "base", "otimista"];
/** Paleta validada (validate_palette.js: passa em visão normal, daltonismo e contraste). O conservador também é tracejado. */
const COR: Record<CenarioId, string> = { conservador: "#c2410c", base: "#2563eb", otimista: "#0d9488" };
const HORIZONTES = [{ id: "7", label: "7 dias" }, { id: "30", label: "30 dias" }, { id: "60", label: "60 dias" }, { id: "90", label: "90 dias" }, { id: "p", label: "Até uma data" }] as const;
const PER_REAL: { id: PeriodoId; label: string }[] = [{ id: "7d", label: "7 dias" }, { id: "mes", label: "Este mês" }, { id: "mes_anterior", label: "Mês anterior" }, { id: "90d", label: "90 dias" }, { id: "personalizado", label: "Personalizado" }];
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const lbl = "mb-1 block text-xs font-medium text-slate-600";
const kBrl = (c: number) => { const v = c / 100; return Math.abs(v) >= 1000 ? `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : `R$ ${Math.round(v)}`; };

function GraficoSaldo({ dias }: { dias: DiaProjetado[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720, H = 240, L = 64, R = 92, T = 14, B = 28;
  const vals = dias.flatMap((d) => IDS.map((c) => d.saldo[c]));
  // Escala pelos próprios valores (a linha do zero só aparece quando o saldo chega perto ou fica negativo).
  let min = Math.min(...vals), max = Math.max(...vals);
  if (min > 0 && min < (max - min) * 0.5) min = 0;
  if (min === max) { min -= 10000; max += 10000; }
  const pad = (max - min) * 0.1; min -= min === 0 ? 0 : pad; max += pad;
  const x = (i: number) => L + (dias.length <= 1 ? 0 : (i / (dias.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const ticks = Array.from({ length: 4 }, (_, i) => min + ((max - min) * i) / 3);
  const xs = [0, Math.floor((dias.length - 1) / 2), dias.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  // Rótulos na ponta das linhas, afastados para não se sobreporem.
  const fim = IDS.map((c) => ({ c, y: y(dias.at(-1)!.saldo[c]) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < fim.length; i++) if (fim[i].y - fim[i - 1].y < 14) fim[i].y = fim[i - 1].y + 14;
  const h = hover === null ? null : dias[hover];
  return (
    <div className="-mx-1 overflow-x-auto px-1"><div className="relative min-w-[560px]">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Saldo projetado por dia nos três cenários"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W; const i = Math.round(((px - L) / (W - L - R)) * (dias.length - 1)); setHover(Math.max(0, Math.min(dias.length - 1, i))); }}>
        {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={1} /><text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#64748b">{kBrl(t)}</text></g>)}
        {min <= 0 && <><line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="#475569" strokeWidth={1} strokeDasharray="4 3" /><text x={L + 4} y={y(0) - 4} fontSize={10} fill="#475569">zero</text></>}
        {xs.map((i) => <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? "start" : i === dias.length - 1 ? "end" : "middle"} fontSize={11} fill="#64748b">{dm(dias[i].data)}</text>)}
        {IDS.map((c) => <polyline key={c} fill="none" stroke={COR[c]} strokeWidth={2} strokeLinejoin="round" strokeDasharray={c === "conservador" ? "6 4" : undefined} points={dias.map((d, i) => `${x(i)},${y(d.saldo[c])}`).join(" ")} />)}
        {fim.map((f) => <g key={f.c}><circle cx={x(dias.length - 1)} cy={y(dias.at(-1)!.saldo[f.c])} r={4} fill={COR[f.c]} stroke="#fff" strokeWidth={2} /><text x={W - R + 8} y={f.y + 4} fontSize={11} fill="#334155" fontWeight={600}>{NOME_CENARIO[f.c]}</text></g>)}
        {hover !== null && <g><line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="#94a3b8" strokeWidth={1} />{IDS.map((c) => <circle key={c} cx={x(hover)} cy={y(dias[hover].saldo[c])} r={4} fill={COR[c]} stroke="#fff" strokeWidth={2} />)}</g>}
        <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="transparent" />
      </svg>
      {h && hover !== null && (
        <div className="pointer-events-none absolute top-2 z-10 w-52 rounded-xl border border-slate-200 bg-white p-2.5 text-xs shadow-lg" style={{ left: `${Math.min(64, (x(hover) / W) * 100)}%` }}>
          <p className="mb-1 font-semibold text-slate-900">{h.data.split("-").reverse().join("/")}</p>
          {IDS.map((c) => <p key={c} className="flex items-center justify-between gap-2"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: COR[c] }} />{NOME_CENARIO[c]}</span><strong className={`tabular-nums ${h.saldo[c] < 0 ? "text-red-700" : "text-slate-900"}`}>{brl(h.saldo[c])}</strong></p>)}
          {(h.entradas > 0 || h.saidas > 0) && <p className="mt-1 border-t border-slate-100 pt-1 text-slate-500">No dia: +{brl(h.entradas)} previsto · −{brl(h.saidas)}</p>}
        </div>
      )}
    </div></div>
  );
}

export function FluxoCaixaView() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [unidadeSel, setUnidade] = useState("");
  const esc = useEscopoUnidade(unidadeSel);
  const unidade = esc.efetiva;
  const [hz, setHz] = useState<(typeof HORIZONTES)[number]["id"]>("30");
  const [ateP, setAteP] = useState(addDays(HOJE, 45));
  const [vencidas, setVencidas] = useState(false);
  const [verItens, setVerItens] = useState(false);
  const [perReal, setPerReal] = useState<PeriodoId>("mes");
  const [pers, setPers] = useState({ de: addDays(HOJE, -30), ate: HOJE });
  const cen = cenariosDe(state);
  const [editCen, setEditCen] = useState<Record<CenarioId, string> | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });

  const ate = hz === "p" ? (ateP > HOJE ? ateP : HOJE) : addDays(HOJE, Number(hz));
  const p = fluxoProjetado(state, { hoje: HOJE, ate, unidade: unidade || undefined, incluirVencidas: vencidas });
  const per = periodo(perReal, HOJE, pers);
  const r = fluxoRealizado(state, { de: per.de, ate: per.ate, unidade: unidade || undefined });
  const pctReal = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "sem base");
  const alerta = IDS.map((c) => ({ c, d: p.resultado[c].primeiroNegativo })).filter((x) => x.d);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div><span className={lbl}>Unidade</span><Chips small label="Unidade" value={unidade} onChange={setUnidade} options={esc.opcoes} /></div>
      </div>

      {/* ---------------- Projetado ---------------- */}
      <Card title="Fluxo projetado (o que deve acontecer)">
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div><span className={lbl}>Horizonte</span><Chips small label="Horizonte" value={hz} onChange={setHz} options={[...HORIZONTES]} /></div>
            {hz === "p" && <label className="block"><span className={lbl}>Até</span><input type="date" className={`${inputCls} !w-44`} min={HOJE} value={ateP} onChange={(e) => setAteP(e.target.value)} /></label>}
            <label className="flex items-center gap-2 pb-2 text-sm text-slate-700"><input type="checkbox" className="h-4 w-4 accent-orange-600" checked={vencidas} onChange={(e) => setVencidas(e.target.checked)} /> Contar parcelas vencidas ({brl(p.receberVencido)})</label>
          </div>

          {alerta.length > 0 ? (
            <p role="status" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">O saldo fica <strong>negativo</strong> {alerta.map((a) => `no cenário ${NOME_CENARIO[a.c].toLowerCase()} em ${dm(a.d!)}`).join("; ")}. Veja as contas a pagar perto dessas datas ou antecipe recebimentos.</p>
          ) : <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">O saldo não fica negativo em nenhum cenário até {dm(p.ate)}.</p>}

          <div className="grid gap-3 sm:grid-cols-3">
            {IDS.map((c) => { const x = p.resultado[c]; return (
              <div key={c} className="rounded-2xl border border-slate-200 p-4" style={{ borderTop: `3px solid ${COR[c]}` }}>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{NOME_CENARIO[c]} · recebe {p.cenarios[c]}%</p>
                <p className={`mt-1 text-2xl font-semibold tabular-nums ${x.saldoFinal < 0 ? "text-red-700" : "text-slate-900"}`}>{brl(x.saldoFinal)}</p>
                <p className="text-xs text-slate-500">saldo em {dm(p.ate)}</p>
                <p className="mt-2 text-xs text-slate-600">Entra {brl(x.entradas)} · sai {brl(x.saidas)}</p>
                <p className="text-xs text-slate-600">Menor saldo: <strong className={x.menorSaldo < 0 ? "text-red-700" : ""}>{brl(x.menorSaldo)}</strong> em {dm(x.diaMenorSaldo)}</p>
              </div>
            ); })}
          </div>

          <div>
            <div className="mb-1 flex flex-wrap items-center gap-3 text-xs text-slate-600">
              {IDS.map((c) => <span key={c} className="flex items-center gap-1.5"><svg width="18" height="6" aria-hidden><line x1="0" x2="18" y1="3" y2="3" stroke={COR[c]} strokeWidth="2" strokeDasharray={c === "conservador" ? "5 3" : undefined} /></svg>{NOME_CENARIO[c]} ({p.cenarios[c]}%)</span>)}
            </div>
            <GraficoSaldo dias={p.dias} />
          </div>

          <div className="rounded-xl bg-slate-50 p-3 text-sm">
            <p className="mb-2 font-semibold text-slate-800">Premissas do cálculo</p>
            <ul className="grid gap-x-6 gap-y-1 text-slate-700 sm:grid-cols-2">
              <li className="flex justify-between gap-2"><span>Saldo confirmado hoje</span><strong className="tabular-nums">{brl(p.saldoAtual)}</strong></li>
              <li className="flex justify-between gap-2"><span>+ Pix/cartão aguardando confirmação (100%)</span><strong className="tabular-nums">{brl(p.pendentesConfirmacao)}</strong></li>
              <li className="flex justify-between gap-2"><span>+ Parcelas a vencer (× % do cenário)</span><strong className="tabular-nums">{brl(p.receberNoPeriodo)}</strong></li>
              <li className="flex justify-between gap-2"><span>+ Parcelas vencidas {vencidas ? "(× % do cenário)" : "(fora)"}</span><strong className="tabular-nums">{brl(p.receberVencido)}</strong></li>
              <li className="flex justify-between gap-2"><span>− Contas a pagar no período</span><strong className="tabular-nums">{brl(p.pagarNoPeriodo)}</strong></li>
              <li className="flex justify-between gap-2"><span>− Contas vencidas (saem hoje)</span><strong className="tabular-nums">{brl(p.pagarVencido)}</strong></li>
              <li className="flex justify-between gap-2"><span>− Recorrentes ainda não lançadas (estimado)</span><strong className="tabular-nums">{brl(p.recorrenciasEstimadas)}</strong></li>
              <li className="flex justify-between gap-2"><span>− Taxas do Detran a repassar (hoje)</span><strong className="tabular-nums">{brl(p.repassesPendentes)}</strong></li>
            </ul>
            <p className="mt-2 text-xs text-slate-500">Despesas saem sempre 100%. Nada aqui é lucro: é o dinheiro previsto nas contas.</p>
            <div className="mt-3 flex flex-wrap items-end gap-2">
              {editCen ? (<>
                {IDS.map((c) => <label key={c} className="block"><span className={lbl}>{NOME_CENARIO[c]} (%)</span><input className={`${inputCls} !w-24`} inputMode="numeric" value={editCen[c]} onChange={(e) => setEditCen({ ...editCen, [c]: e.target.value })} /></label>)}
                <button className={btnCls} onClick={() => { const res = run((s) => definirCenarios(s, { conservador: Number(editCen.conservador), base: Number(editCen.base), otimista: Number(editCen.otimista), usuarioId: u.id, hoje: HOJE })); setMsg(res.ok ? { t: "Cenários salvos.", ok: true } : { t: res.erro, ok: false }); if (res.ok) setEditCen(null); }}>Salvar</button>
                <button className={btn2Cls} onClick={() => setEditCen({ conservador: String(CENARIOS_PADRAO.conservador), base: String(CENARIOS_PADRAO.base), otimista: String(CENARIOS_PADRAO.otimista) })}>Voltar ao padrão</button>
                <button className={btn2Cls} onClick={() => setEditCen(null)}>Cancelar</button>
              </>) : u.gerencia && <button className={btn2Cls} onClick={() => setEditCen({ conservador: String(cen.conservador), base: String(cen.base), otimista: String(cen.otimista) })}>Alterar % dos cenários</button>}
            </div>
            {msg.t && <div className="mt-2"><Aviso msg={msg.t} ok={msg.ok} /></div>}
          </div>

          <div>
            <button className={btn2Cls} onClick={() => setVerItens(!verItens)}>{verItens ? "Ocultar" : "Ver"} lançamentos previstos ({p.itens.length})</button>
            {verItens && (
              <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm">
                <thead className="text-xs uppercase text-slate-500"><tr><th className="py-1.5">Data</th><th>Lançamento</th><th className="text-right">Valor</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{p.itens.map((i, k) => (
                  <tr key={k}><td className="py-1.5 tabular-nums">{dm(i.data)}</td><td>{i.descricao} {i.tipo === "pendente" && <Badge tom="media">aguardando</Badge>}{i.estimado && <Badge tom="baixa">estimado</Badge>}</td><td className={`text-right tabular-nums ${i.tipo === "pagar" || i.tipo === "repasse" ? "text-red-700" : "text-emerald-700"}`}>{i.tipo === "pagar" || i.tipo === "repasse" ? "−" : "+"}{brl(i.valor)}</td></tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
        </div>
      </Card>

      {/* ---------------- Realizado ---------------- */}
      <Card title="Fluxo realizado (o que aconteceu)">
        <div className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div><span className={lbl}>Período</span><Chips small label="Período" value={perReal} onChange={setPerReal} options={PER_REAL} /></div>
            {perReal === "personalizado" && <>
              <label className="block"><span className={lbl}>De</span><input type="date" className={`${inputCls} !w-40`} value={pers.de} onChange={(e) => setPers({ ...pers, de: e.target.value })} /></label>
              <label className="block"><span className={lbl}>Até</span><input type="date" className={`${inputCls} !w-40`} value={pers.ate} onChange={(e) => setPers({ ...pers, ate: e.target.value })} /></label>
            </>}
          </div>
          <p className="text-xs text-slate-500">{per.rotulo}. Só movimentos confirmados; transferências entre contas não contam.</p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard label="Saldo inicial" value={brl(r.saldoInicial)} />
            <StatCard label="Entradas" value={brl(r.entradas)} />
            <StatCard label="Saídas" value={brl(r.saidas)} note="Despesas" />
            <StatCard label="Repasses" value={brl(r.repasses)} note="Taxas Detran" />
            <StatCard label="Saldo final" value={brl(r.saldoFinal)} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4 text-sm">
              <p className="mb-2 font-semibold text-slate-800">Previsto × realizado no período</p>
              <p className="flex justify-between"><span>Parcelas que venciam</span><strong className="tabular-nums">{brl(r.previstoReceber)}</strong></p>
              <p className="flex justify-between"><span>Já recebido delas</span><strong className="tabular-nums">{brl(r.recebidoDoPrevisto)} <span className="font-normal text-slate-500">({pctReal(r.recebidoDoPrevisto, r.previstoReceber)})</span></strong></p>
              <p className="mt-2 flex justify-between border-t border-slate-100 pt-2"><span>Contas que venciam</span><strong className="tabular-nums">{brl(r.previstoPagar)}</strong></p>
              <p className="flex justify-between"><span>Já pago delas</span><strong className="tabular-nums">{brl(r.pagoDoPrevisto)} <span className="font-normal text-slate-500">({pctReal(r.pagoDoPrevisto, r.previstoPagar)})</span></strong></p>
              <p className="mt-2 text-xs text-slate-500">O % recebido ajuda a calibrar os cenários.</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-4 text-sm">
              <p className="mb-2 font-semibold text-slate-800">Saídas por categoria</p>
              {r.saidasPorCategoria.length === 0 ? <p className="text-slate-500">Nenhuma saída no período.</p> : (
                <ul className="space-y-1">{r.saidasPorCategoria.slice(0, 8).map((c) => <li key={c.categoria} className="flex justify-between gap-2"><span>{nomeDaCategoria(state, c.categoria)}</span><strong className="tabular-nums">{brl(c.valor)}</strong></li>)}</ul>
              )}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
