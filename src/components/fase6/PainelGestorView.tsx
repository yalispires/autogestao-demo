"use client";
import { useEffect, useState } from "react";
import { Icone } from "@/components/Icone";
import { Badge, Chips, PageHeader } from "@/components/ui";
import { PERIODOS, periodo, periodoAnterior, type BlocoPainel, type PeriodoId, type Valor } from "@/domain/indicadores";
import { alertasPainel, calcularPainel, type ResultadoIndicador } from "@/domain/painel";
import { HOJE } from "@/domain/relogio";
import { addDays, brl } from "@/lib/money";
import { btn2Cls, inputCls, useAbrirFicha, useIrPara, useStore } from "@/components/fase2/store";
import { useEscopoUnidade } from "@/components/fase3/shared";

const BLOCOS: { id: BlocoPainel; titulo: string; icone: string }[] = [
  { id: "financeiro", titulo: "Financeiro", icone: "banknote" }, { id: "comercial", titulo: "Comercial", icone: "users" },
  { id: "pedagogico", titulo: "Pedagógico", icone: "graduation-cap" }, { id: "operacional", titulo: "Operacional", icone: "car" },
];
/** Para onde ir a partir de cada indicador (tela onde se age sobre os registros). */
const DESTINO: Record<string, { slug: string; label: string }> = {
  vendas: { slug: "vendas", label: "Abrir vendas" }, recebimentos: { slug: "financeiro", label: "Abrir financeiro" }, despesas_pagas: { slug: "financeiro", label: "Abrir financeiro" },
  saldo: { slug: "financeiro", label: "Abrir financeiro" }, receber_vencido: { slug: "financeiro", label: "Cobrar no financeiro" }, pagar_7d: { slug: "financeiro", label: "Pagar no financeiro" },
  matriculas: { slug: "alunos", label: "Abrir alunos" }, conversao: { slug: "orcamentos", label: "Abrir orçamentos" }, aprov_teorica: { slug: "exames", label: "Abrir exames" },
  aprov_pratica: { slug: "exames", label: "Abrir exames" }, parados: { slug: "agenda", label: "Marcar aulas" }, ocupacao_frota: { slug: "agenda", label: "Abrir agenda" },
};
const fmt = (r: ResultadoIndicador, v: Valor) => v.tipo !== "ok" ? "—" : r.def.medida === "brl" ? brl(v.valor) : r.def.medida === "pct" ? `${String(v.valor).replace(".", ",")}%` : String(v.valor);
const dma = (d: string) => d.slice(0, 10).split("-").reverse().join("/");

function Cartao({ r, onAbrir }: { r: ResultadoIndicador; onAbrir: () => void }) {
  const c = r.comparacao;
  const cor = c.avaliacao === "bom" ? "text-emerald-700" : c.avaliacao === "ruim" ? "text-red-700" : "text-slate-500";
  const seta = c.tendencia === "subiu" ? "↑" : c.tendencia === "caiu" ? "↓" : "";
  return (
    <button type="button" onClick={onAbrir} className="group flex min-h-[8.5rem] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm ring-1 ring-slate-900/[0.04] transition hover:-translate-y-0.5 hover:shadow-md hover:ring-orange-300/70 focus-visible:outline-2 focus-visible:outline-orange-500">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{r.def.nome}</span>
      <span>
        {r.valor.tipo === "ok"
          ? <span className="block text-2xl font-bold leading-tight tabular-nums text-slate-900">{fmt(r, r.valor)}</span>
          : <span className="block text-sm font-medium text-slate-500">{r.valor.motivo}</span>}
        {r.nota && <span className="mt-0.5 block text-xs text-slate-500">{r.nota}</span>}
      </span>
      <span className="mt-2 flex items-center justify-between gap-2 text-xs">
        <span className={`font-medium ${cor}`}>{seta && <span aria-hidden>{seta} </span>}{c.texto}</span>
        <span className="shrink-0 font-semibold text-orange-700 opacity-70 transition group-hover:opacity-100">Ver {r.registros.length} →</span>
      </span>
    </button>
  );
}

function Detalhe({ r, rotuloPeriodo, rotuloAnterior, onFechar }: { r: ResultadoIndicador; rotuloPeriodo: string; rotuloAnterior: string; onFechar: () => void }) {
  const abrirFicha = useAbrirFicha();
  const irPara = useIrPara();
  const [limite, setLimite] = useState(40);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onFechar]);
  const destino = DESTINO[r.def.id];
  const valorReg = (v?: number) => v === undefined ? null : r.def.medida === "pct" ? null : r.def.medida === "brl" ? brl(v) : null;
  return (
    <div className="fixed inset-0 z-[65] flex justify-end bg-slate-900/40 backdrop-blur-[2px]" role="dialog" aria-modal aria-label={r.def.nome} onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{rotuloPeriodo}</p>
            <h2 className="text-lg font-bold text-slate-900">{r.def.nome}</h2>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{r.valor.tipo === "ok" ? fmt(r, r.valor) : r.valor.motivo}</p>
            <p className="text-xs text-slate-500">Antes ({rotuloAnterior}): {r.anterior.tipo === "ok" ? fmt(r, r.anterior) : r.anterior.motivo} · {r.comparacao.texto}</p>
          </div>
          <button className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" onClick={onFechar} aria-label="Fechar"><Icone nome="x" className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <details className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
            <summary className="cursor-pointer font-semibold text-slate-800">Como é calculado</summary>
            <p className="mt-2"><strong>Origem:</strong> {r.def.origem}</p>
            <p className="mt-1"><strong>Fórmula:</strong> {r.def.formula}</p>
            {r.def.limitacao && <p className="mt-1 text-slate-500">{r.def.limitacao}</p>}
          </details>
          {r.aviso && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{r.aviso}</p>}
          {destino && <button className={btn2Cls} onClick={() => irPara(destino.slug)}>{destino.label} →</button>}
          {r.registros.length === 0 ? <p className="text-sm text-slate-500">Nenhum registro neste período.</p> : (
            <ul className="divide-y divide-slate-100">
              {r.registros.slice(0, limite).map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{x.titulo}</p>
                    <p className="truncate text-xs text-slate-500">{x.data ? `${dma(x.data)} · ` : ""}{x.detalhe}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {x.selo && <Badge tom={x.selo.tom}>{x.selo.texto}</Badge>}
                    {valorReg(x.valor) && <strong className="tabular-nums">{valorReg(x.valor)}</strong>}
                    {x.alunoId && <button className={`${btn2Cls} !px-2.5 !py-1 text-xs`} onClick={() => abrirFicha(x.alunoId!)}>Ficha</button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {r.registros.length > limite && <button className={btn2Cls} onClick={() => setLimite(limite + 40)}>Mostrar mais ({r.registros.length - limite})</button>}
        </div>
      </div>
    </div>
  );
}

export function PainelGestorView() {
  const { state } = useStore();
  const [per, setPer] = useState<PeriodoId>("mes");
  const [pers, setPers] = useState({ de: addDays(HOJE, -30), ate: HOJE });
  const [unidadeSel, setUnidade] = useState("");
  const esc = useEscopoUnidade(unidadeSel);
  const unidade = esc.efetiva;
  const [aberto, setAberto] = useState<string | null>(null);
  const p = periodo(per, HOJE, pers);
  const ant = periodoAnterior(p);
  const res = calcularPainel(state, p, { hoje: HOJE, unidade: unidade || undefined });
  const alertas = alertasPainel(res);
  const sel = res.find((r) => r.def.id === aberto);

  return (
    <div className="space-y-5">
      <PageHeader titulo="Painel do gestor" subtitulo="Os números da empresa, comparados com o período anterior. Clique num cartão para ver de onde vem." />
      <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <Chips small label="Período" value={per} onChange={setPer} options={PERIODOS} />
          {per === "personalizado" && <>
            <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">De</span><input type="date" className={`${inputCls} !w-40 !py-1.5`} value={pers.de} max={HOJE} onChange={(e) => setPers({ ...pers, de: e.target.value })} /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Até</span><input type="date" className={`${inputCls} !w-40 !py-1.5`} value={pers.ate} max={HOJE} onChange={(e) => setPers({ ...pers, ate: e.target.value })} /></label>
          </>}
        </div>
        <Chips small label="Unidade" value={unidade} onChange={setUnidade} options={esc.opcoes} />
        <p className="text-xs text-slate-500"><strong className="text-slate-700">{p.rotulo}</strong> · comparando com {ant.rotulo}. Nada aqui é lucro: só caixa e competência.</p>
      </div>

      {alertas.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Pede atenção">
          {alertas.map((a) => (
            <button key={a.id} type="button" onClick={() => setAberto(a.id)} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium ring-1 ring-inset transition hover:brightness-95 ${a.tom === "alta" ? "bg-red-50 text-red-800 ring-red-200" : "bg-amber-50 text-amber-900 ring-amber-200"}`}>
              <Icone nome="bell" className="h-4 w-4" />{a.texto}
            </button>
          ))}
        </div>
      )}

      {BLOCOS.map((b) => {
        const l = res.filter((r) => r.def.bloco === b.id);
        return (
          <section key={b.id} aria-label={b.titulo}>
            <h2 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-500"><Icone nome={b.icone} className="h-4 w-4" />{b.titulo}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {l.map((r) => <Cartao key={r.def.id} r={r} onAbrir={() => setAberto(r.def.id)} />)}
            </div>
          </section>
        );
      })}

      {sel && <Detalhe r={sel} rotuloPeriodo={p.rotulo} rotuloAnterior={ant.rotulo} onFechar={() => setAberto(null)} />}
    </div>
  );
}
