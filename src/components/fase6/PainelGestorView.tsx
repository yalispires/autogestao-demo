"use client";
import { usePodeAbrir } from "@/components/navegacao";
import { lerFiltro } from "@/lib/destinos";
import { useEffect, useMemo, useState } from "react";
import { Icone } from "@/components/Icone";
import { Badge, Chips, PageHeader } from "@/components/ui";
import { PERIODOS, comValor, comparar, periodo, periodoAnterior, type BlocoPainel, type PeriodoId, type Valor } from "@/domain/indicadores";
import { alertasPainel, calcularPainel, type ResultadoIndicador } from "@/domain/painel";
import { DIAS_LONGOS, NOME_GRAN, mapaOcupacao, serieAprovacao, serieMatriculas } from "@/domain/painelGraficos";
import { HOJE } from "@/domain/relogio";
import { addDays, brl } from "@/lib/money";
import { btn2Cls, inputCls, useAbrirFicha, useIrPara, useStore } from "@/components/fase2/store";
import { useEscopoUnidade, useUsuarioAtual } from "@/components/fase3/shared";
import { COR, GraficoBarras, Legenda, MapaCalor, Moldura, Vazio } from "./graficos";

const BLOCOS: { id: BlocoPainel; titulo: string; icone: string }[] = [
  { id: "financeiro", titulo: "Financeiro", icone: "banknote" }, { id: "comercial", titulo: "Comercial", icone: "users" },
  { id: "pedagogico", titulo: "Pedagógico", icone: "graduation-cap" }, { id: "operacional", titulo: "Operacional", icone: "car" },
];
/** Para onde ir a partir de cada indicador (tela onde se age sobre os registros). */
const DESTINO: Record<string, { slug: string; label: string; intencao?: (unidade: string) => string }> = {
  vendas: { slug: "vendas", label: "Abrir vendas" }, recebimentos: { slug: "financeiro", label: "Abrir financeiro" }, despesas_pagas: { slug: "financeiro", label: "Abrir financeiro" },
  saldo: { slug: "financeiro", label: "Abrir financeiro" }, receber_vencido: { slug: "financeiro", label: "Cobrar no financeiro", intencao: (u) => `financeiro:receber:vencida:${u}` }, pagar_7d: { slug: "financeiro", label: "Pagar no financeiro", intencao: (u) => `financeiro:pagar:contas:${u}` },
  matriculas: { slug: "alunos", label: "Abrir alunos" }, conversao: { slug: "orcamentos", label: "Abrir a Central", intencao: (u) => `orcamentos:relatorios:${u}` }, aprov_teorica: { slug: "exames", label: "Abrir resultados", intencao: (u) => `exames:resultados:${u}` },
  aprov_pratica: { slug: "exames", label: "Abrir resultados", intencao: (u) => `exames:resultados:${u}` }, parados: { slug: "pedagogico", label: "Ver alunos parados" }, ocupacao_frota: { slug: "agenda", label: "Abrir agenda" },
};
const ABA_DA_FICHA: Record<string, string> = { receber_vencido: "lancamentos", aprov_teorica: "exames", aprov_pratica: "exames", parados: "pratica" };
export const fmt = (r: ResultadoIndicador, v: Valor) => v.tipo !== "ok" ? "—" : r.def.medida === "brl" ? brl(v.valor) : r.def.medida === "pct" ? `${String(v.valor).replace(".", ",")}%` : String(v.valor);
const dma = (d: string) => d.slice(0, 10).split("-").reverse().join("/");

function Cartao({ r, onAbrir }: { r: ResultadoIndicador; onAbrir: () => void }) {
  const c = r.comparacao;
  const cor = c.avaliacao === "bom" ? "text-emerald-700" : c.avaliacao === "ruim" ? "text-red-700" : "text-slate-500";
  const seta = c.tendencia === "subiu" ? "↑" : c.tendencia === "caiu" ? "↓" : "";
  return (
    <button type="button" onClick={onAbrir} className="group flex min-h-[8.5rem] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm ring-1 ring-slate-900/[0.04] transition hover:-translate-y-0.5 hover:shadow-md hover:ring-orange-300/70 focus-visible:outline-2 focus-visible:outline-orange-500">
      <span className="text-sm font-semibold text-slate-600">{r.def.nome}</span>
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

export function Detalhe({ r, rotuloPeriodo, rotuloAnterior, unidade = "", onFechar }: { r: ResultadoIndicador; rotuloPeriodo: string; rotuloAnterior: string; unidade?: string; onFechar: () => void }) {
  const podeAbrir = usePodeAbrir();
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
          {destino && podeAbrir(destino.slug) && <button className={btn2Cls} onClick={() => irPara(destino.slug, destino.intencao?.(unidade))}>{destino.label}</button>}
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
                    {x.alunoId && podeAbrir("alunos") && <button className={`${btn2Cls} !px-2.5 !py-1 text-xs`} onClick={() => abrirFicha(x.alunoId!, ABA_DA_FICHA[r.def.id])}>Ficha</button>}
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

/** Os seis números que o gestor olha primeiro. O resto fica logo abaixo dos gráficos. */
const PRINCIPAIS = ["matriculas", "vendas", "recebimentos", "ocupacao_frota", "aprov_pratica", "receber_vencido"];
const pctTxt = (n: number | null) => (n === null ? "sem provas" : `${String(n).replace(".", ",")}%`);
const hh = (h: number) => `${String(h).padStart(2, "0")}h`;

export function PainelGestorView() {
  const podeAbrir = usePodeAbrir();
  const { state } = useStore();
  const u = useUsuarioAtual();
  const irPara = useIrPara();
  const veio = lerFiltro(useStore().intencao);
  const [per, setPer] = useState<PeriodoId>(() => (PERIODOS.some((x) => x.id === veio?.per) ? (veio!.per as PeriodoId) : "mes"));
  const [pers, setPers] = useState(() => ({ de: veio?.de || addDays(HOJE, -30), ate: veio?.ate || HOJE }));
  const [unidadeSel, setUnidade] = useState(() => veio?.unidade ?? "");
  const esc = useEscopoUnidade(unidadeSel);
  const unidade = esc.efetiva;
  const [aberto, setAberto] = useState<string | null>(null);
  const p = useMemo(() => periodo(per, HOJE, pers), [per, pers]);
  const ant = periodoAnterior(p);
  const res = calcularPainel(state, p, { hoje: HOJE, unidade: unidade || undefined });
  const alertas = alertasPainel(res);
  const sel = res.find((r) => r.def.id === aberto);

  // Séries dos gráficos (dados reais, com as mesmas regras dos cartões).
  const chave = `${p.de}|${p.ate}|${unidade}`;
  const mat = useMemo(() => serieMatriculas(state, p, unidade || undefined), [state, p, unidade]);
  const mapa = useMemo(() => mapaOcupacao(state, p, unidade || undefined), [state, p, unidade]);
  const teorica = useMemo(() => serieAprovacao(state, p, "teorico", unidade || undefined), [state, p, unidade]);
  const pratica = useMemo(() => serieAprovacao(state, p, "pratico", unidade || undefined), [state, p, unidade]);
  const cmpMat = comparar(comValor(mat.total), comValor(mat.totalAnterior), "maior_melhor");

  const principais = PRINCIPAIS.map((id) => res.find((r) => r.def.id === id)).filter((r): r is ResultadoIndicador => !!r);
  const outros = res.filter((r) => !PRINCIPAIS.includes(r.def.id));

  const prova = (s: ReturnType<typeof serieAprovacao>, nome: string) => (
    <div className="min-w-0">
      <p className="text-sm font-semibold text-slate-800">{nome}: <span className="tabular-nums">{pctTxt(s.pct)}</span> <span className="font-normal text-slate-500">{s.pct === null ? "" : `(${s.aprovados} de ${s.aprovados + s.reprovados} na 1ª tentativa)`}</span></p>
      {s.aprovados + s.reprovados === 0
        ? <div className="mt-2"><Vazio>Nenhuma prova com resultado neste período.</Vazio></div>
        : s.pontos.length < 2
          ? <div className="mt-2"><Vazio>Escolha um período de 7 dias ou mais para ver a evolução.</Vazio></div>
          : <GraficoBarras chave={chave + s.tipo} altura={170} descricao={`${nome}: aprovados e reprovados na primeira tentativa, ${NOME_GRAN[s.gran]}`}
              series={[{ id: "a", nome: "Aprovados", cor: COR.aprovado }, { id: "r", nome: "Reprovados", cor: COR.reprovado }]}
              pontos={s.pontos.map((x) => ({ rotulo: x.rotulo, rotuloLongo: x.rotuloLongo, valores: [x.aprovados, x.reprovados] }))} />}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader titulo="Indicadores" subtitulo="Os números da empresa, comparados com o período anterior. Clique num cartão para ver de onde vem." />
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

      <section aria-label="Principais indicadores" className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">Principais indicadores</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {principais.map((r) => <Cartao key={r.def.id} r={r} onAbrir={() => setAberto(r.def.id)} />)}
        </div>
        {u.pode("fluxo_caixa") && podeAbrir("financeiro") && <p className="text-sm text-slate-600">O detalhe do dinheiro (entradas, saídas e projeção) está no <button type="button" className="font-semibold text-orange-700 underline-offset-2 hover:underline" onClick={() => irPara("financeiro", "financeiro:fluxo")}>Fluxo de caixa</button>.</p>}
      </section>

      <section aria-label="Evolução" className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">Evolução no período</h2>
        <div className="grid gap-4 lg:grid-cols-5">
          <Moldura className="lg:col-span-3" titulo="Matrículas ao longo do tempo"
            resumo={<>{mat.total} {mat.total === 1 ? "matrícula completa" : "matrículas completas"}, {NOME_GRAN[mat.gran]} · {cmpMat.texto}</>}
            legenda={<><Legenda cor={COR.marca} nome="Matrículas" /><Legenda cor={COR.anterior} nome="Período anterior" tracejado /></>}
            tabela={{ cabecalho: ["Intervalo", "Matrículas", "Período anterior"], linhas: mat.pontos.map((x) => [x.rotuloLongo, x.valor, x.anterior ?? "—"]) }}>
            {mat.pontos.length < 2
              ? <Vazio>Escolha um período de 7 dias ou mais para ver a evolução.</Vazio>
              : mat.total === 0 && mat.totalAnterior === 0
                ? <Vazio>Nenhuma matrícula completa neste período nem no anterior.</Vazio>
                : <GraficoBarras chave={chave} descricao={`Matrículas completas ${NOME_GRAN[mat.gran]}, com o período anterior marcado`} series={[{ id: "m", nome: "Matrículas", cor: COR.marca }]} marcadorNome="Período anterior"
                    pontos={mat.pontos.map((x) => ({ rotulo: x.rotulo, rotuloLongo: x.rotuloLongo, valores: [x.valor], marcador: x.anterior }))} />}
          </Moldura>

          <Moldura className="lg:col-span-2" titulo="Ocupação da agenda"
            resumo={mapa.longoDemais ? "Período longo demais para o mapa (até 400 dias)." : mapa.total.pct === null ? "Nenhum horário de grade no período." : <>{pctTxt(mapa.total.pct)} dos horários da grade foram usados ({mapa.total.aulas} aulas em {mapa.total.disponivel} horários).{mapa.maisCheio && mapa.maisVazio ? <> Mais cheio: {DIAS_LONGOS[mapa.maisCheio.dia]} {hh(mapa.maisCheio.hora)} ({pctTxt(mapa.maisCheio.pct)}). Mais vazio: {DIAS_LONGOS[mapa.maisVazio.dia]} {hh(mapa.maisVazio.hora)} ({pctTxt(mapa.maisVazio.pct)}).</> : null}</>}>
            {mapa.longoDemais || mapa.horas.length === 0
              ? <Vazio>{mapa.longoDemais ? "Escolha um período menor para ver o mapa de ocupação." : "Cadastre a grade de horários dos veículos para ver a ocupação."}</Vazio>
              : <MapaCalor mapa={mapa} chave={chave} />}
          </Moldura>
        </div>

        <Moldura titulo="Aprovação nas provas" resumo="Resultado da primeira tentativa de cada aluno, no período. Ausência não conta como tentativa."
          legenda={<><Legenda cor={COR.aprovado} nome="Aprovados" /><Legenda cor={COR.reprovado} nome="Reprovados" /></>}
          tabela={{ cabecalho: ["Prova", "Intervalo", "Aprovados", "Reprovados"], linhas: [...teorica.pontos.filter((x) => x.aprovados + x.reprovados > 0).map((x) => ["Teórica", x.rotuloLongo, x.aprovados, x.reprovados]), ...pratica.pontos.filter((x) => x.aprovados + x.reprovados > 0).map((x) => ["Prática", x.rotuloLongo, x.aprovados, x.reprovados])] }}>
          <div className="grid gap-6 md:grid-cols-2">{prova(teorica, "Teórica")}{prova(pratica, "Prática")}</div>
        </Moldura>
      </section>

      <section aria-label="Mais indicadores" className="space-y-4">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900">Mais indicadores</h2>
        {BLOCOS.map((b) => {
          const l = outros.filter((r) => r.def.bloco === b.id);
          if (l.length === 0) return null;
          return (
            <div key={b.id} className="space-y-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-600"><Icone nome={b.icone} className="h-4 w-4" />{b.titulo}</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {l.map((r) => <Cartao key={r.def.id} r={r} onAbrir={() => setAberto(r.def.id)} />)}
              </div>
            </div>
          );
        })}
      </section>

      {sel && <Detalhe r={sel} unidade={unidade} rotuloPeriodo={p.rotulo} rotuloAnterior={ant.rotulo} onFechar={() => setAberto(null)} />}
    </div>
  );
}
