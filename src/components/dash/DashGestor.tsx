"use client";
import { useState } from "react";
import { Chips } from "@/components/ui";
import { Dinheiro } from "@/components/Dinheiro";
import { Aviso, btnCls, useIrPara, useStore } from "@/components/fase2/store";
import { Detalhe, fmt } from "@/components/fase6/PainelGestorView";
import { useFiltroPeriodo } from "@/components/fase6/FiltroPeriodo";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { resumoVendas, vendasPorResponsavel } from "@/domain/comercial";
import { METRICAS_UNIDADE, comparativoUnidades, decisoesPendentes, definirMetaVendas, metaDoEscopo, progressoMeta, resumoCaixasUnidade, serieFinanceira, type MetricaUnidade } from "@/domain/dashboards";
import { fluxoProjetado } from "@/domain/fluxo";
import { periodoAnterior } from "@/domain/indicadores";
import { alertasPainel, calcularPainel } from "@/domain/painel";
import { faltasECancelamentos } from "@/domain/pedagogico";
import { HOJE } from "@/domain/relogio";
import { useSaudacao } from "@/lib/saudacao";
import { addDays, brl, parseBrl, toInput } from "@/lib/money";
import { Alerta, Barra, CabecalhoPainel, AcoesRapidas, FaixaMetricas, ListaCurta, LinhaItem, Metrica, MetricaDeIndicador, Secao, Superficie, Vazio, dm, pctTxt } from "./blocos";
import { GraficoFinanceiro } from "./GraficoFinanceiro";

const FINANCEIROS = ["vendas", "recebimentos", "despesas_pagas", "saldo", "receber_vencido", "pagar_7d"];
const DESTINO_ALERTA: Record<string, [string, string]> = { receber_vencido: ["financeiro", "Cobrar"], pagar_7d: ["financeiro", "Ver contas"], parados: ["pedagogico", "Ver alunos"] };
const SUBTITULO_META = (mes: string) => { const m = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][+mes.slice(5, 7) - 1]; return `${m} de ${mes.slice(0, 4)}`; };

function MetaComercial({ unidade }: { unidade?: string }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const irPara = useIrPara();
  const pm = progressoMeta(state, { hoje: HOJE, unidade });
  const [valor, setValor] = useState(toInput(metaDoEscopo(state, unidade) ?? 0));
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const salvar = () => { const r = run((s) => definirMetaVendas(s, { unidade, valorCents: parseBrl(valor), usuarioId: u.id, hoje: HOJE })); setMsg(r.ok ? { t: "Meta salva.", ok: true } : { t: r.erro, ok: false }); };
  const podeEditar = state.funcionarios.find((f) => f.id === u.id)?.cargo === "gestor";
  const editor = podeEditar && (
    <details className="mt-3 text-sm" open={!pm}>
      <summary className="cursor-pointer rounded text-xs font-medium text-slate-500 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-orange-600">{pm ? "Alterar a meta" : "Definir a meta do mês"}</summary>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="block"><span className="mb-1 block text-xs text-slate-600">Meta mensal de vendas {unidade ? `(${unidade.replace("Unidade ", "")})` : "(empresa)"}</span><Dinheiro className="w-40 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm" aria-label="Meta mensal de vendas" value={valor} onChange={(e) => setValor(e.target.value)} /></label>
        <button type="button" className={btnCls} onClick={salvar}>Salvar meta</button>
      </div>
    </details>
  );
  const aviso = msg.t ? <div className="mt-2"><Aviso msg={msg.t} ok={msg.ok} /></div> : null;
  if (!pm) return <div><p className="text-sm text-slate-600">Ainda não há meta de vendas para {unidade ? "esta unidade" : "a empresa"}.</p>{editor ?? <p className="mt-1 text-xs text-slate-500">O gestor define a meta em Visão geral.</p>}{aviso}</div>;
  const tom = pm.pct >= 100 ? "ok" : pm.projecaoCents !== null && pm.projecaoCents < pm.metaCents * 0.85 ? "atencao" : "marca";
  return (
    <div>
      <p className="text-sm text-slate-500">{SUBTITULO_META(HOJE)}</p>
      <p className="mt-1 flex items-baseline gap-2"><span className="text-3xl font-semibold tabular-nums text-slate-900">{pctTxt(pm.pct)}</span><span className="text-sm text-slate-600">da meta de {brl(pm.metaCents)}</span></p>
      <div className="mt-2"><Barra pct={pm.pct} rotulo="Progresso da meta comercial" tom={tom} /></div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div><dt className="text-xs text-slate-500">Vendido</dt><dd className="font-semibold tabular-nums">{brl(pm.vendidoCents)}</dd></div>
        <div><dt className="text-xs text-slate-500">Falta</dt><dd className="font-semibold tabular-nums">{brl(pm.restanteCents)}</dd></div>
        <div><dt className="text-xs text-slate-500">Dias úteis que restam</dt><dd className="font-semibold tabular-nums">{pm.diasUteisRestantes}</dd></div>
        <div><dt className="text-xs text-slate-500">Ritmo para bater</dt><dd className="font-semibold tabular-nums">{pm.ritmoNecessarioCents === null ? "—" : `${brl(pm.ritmoNecessarioCents)} por dia`}</dd></div>
      </dl>
      <p className="mt-2 text-xs text-slate-500">{pm.projecaoCents === null ? "A projeção aparece depois de 5 dias úteis no mês." : `No ritmo atual, o mês fecha em ${brl(pm.projecaoCents)}.`}</p>
      {editor}{aviso}
      <button type="button" className="mt-2 rounded text-xs font-medium text-orange-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("comercial")}>Ver o comercial</button>
    </div>
  );
}

function Comparativo({ per, unidades }: { per: ReturnType<typeof useFiltroPeriodo>["p"]; unidades?: string[] }) {
  const { state } = useStore();
  const irPara = useIrPara();
  const [metrica, setMetrica] = useState<MetricaUnidade>("vendas");
  const def = METRICAS_UNIDADE.find((m) => m.id === metrica)!;
  const linhas = comparativoUnidades(state, per, HOJE, unidades);
  const vals = linhas.map((l) => l.valores[metrica]);
  const max = Math.max(1, ...vals.map((v) => v ?? 0));
  const mostra = (v: number | null) => (v === null ? "sem dados" : def.medida === "brl" ? brl(v) : def.medida === "pct" ? pctTxt(v) : String(v));
  const melhor = def.maiorMelhor === null ? null : [...linhas].filter((l) => l.valores[metrica] !== null).sort((a, b) => ((b.valores[metrica] as number) - (a.valores[metrica] as number)) * (def.maiorMelhor ? 1 : -1))[0]?.unidade;
  return (
    <div>
      <div className="mb-3"><Chips small label="Indicador" value={metrica} onChange={setMetrica} options={METRICAS_UNIDADE.map((m) => ({ id: m.id, label: m.nome }))} /></div>
      <ul className="space-y-2.5">
        {linhas.map((l) => {
          const v = l.valores[metrica];
          return (
            <li key={l.unidade}>
              <button type="button" onClick={() => irPara("indicadores")} aria-label={`${l.nome}: ${mostra(v)}. Abrir análise`} className="group block w-full rounded-lg px-1 py-0.5 text-left hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-orange-600">
                <span className="flex items-baseline justify-between gap-3 text-sm"><span className="font-medium text-slate-800">{l.nome}{melhor === l.unidade && linhas.length > 1 && <span className="ml-2 text-[11px] font-semibold text-emerald-700">melhor</span>}</span><span className={`tabular-nums ${v === null ? "text-slate-400" : "font-semibold text-slate-900"}`}>{mostra(v)}</span></span>
                <span className="mt-1 block h-2 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-[#1e3a5f] transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${v === null ? 0 : Math.max(2, ((v) / max) * 100)}%` }} /></span>
              </button>
            </li>
          );
        })}
      </ul>
      {def.medida === "pct" && <p className="mt-2 text-xs text-slate-500">Cada percentual usa os números da própria unidade; não é média entre unidades.</p>}
    </div>
  );
}

function Projecao({ unidade }: { unidade?: string }) {
  const { state } = useStore();
  const irPara = useIrPara();
  const linhas = [7, 30, 90].map((d) => ({ d, p: fluxoProjetado(state, { hoje: HOJE, ate: addDays(HOJE, d), unidade }) }));
  const neg = linhas.find((l) => l.p.resultado.base.primeiroNegativo);
  return (
    <div>
      <div className="overflow-x-auto"><table className="w-full min-w-[300px] text-sm">
        <thead className="text-xs text-slate-500"><tr><th className="py-1 text-left font-medium">Em</th><th className="py-1 text-right font-medium">Entradas</th><th className="py-1 text-right font-medium">Saídas</th><th className="py-1 text-right font-medium">Saldo previsto</th></tr></thead>
        <tbody className="divide-y divide-slate-100 tabular-nums">{linhas.map(({ d, p }) => <tr key={d}><td className="py-1.5">{d} dias</td><td className="py-1.5 text-right">{brl(p.resultado.base.entradas)}</td><td className="py-1.5 text-right">{brl(p.resultado.base.saidas)}</td><td className={`py-1.5 text-right font-semibold ${p.resultado.base.saldoFinal < 0 ? "text-red-700" : ""}`}>{brl(p.resultado.base.saldoFinal)}</td></tr>)}</tbody>
      </table></div>
      <p className="mt-2 text-xs text-slate-500">Previsto (cenário base), a partir do saldo de hoje de {brl(linhas[0].p.saldoAtual)}. Dinheiro entrando e saindo; não é lucro.</p>
      {neg && <p className="mt-1 text-xs font-medium text-red-700">O saldo fica negativo em {dm(neg.p.resultado.base.primeiroNegativo!)}.</p>}
      <button type="button" className="mt-1 rounded text-xs font-medium text-orange-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("financeiro", "financeiro:fluxo")}>Abrir o fluxo de caixa</button>
    </div>
  );
}

/** Visão geral do gestor: a empresa em números, o que decidir e onde olhar. */
export function DashGestor() {
  const { state } = useStore();
  const irPara = useIrPara();
  const saudacao = useSaudacao();
  const u = useUsuarioAtual();
  const { p, unidade, barra } = useFiltroPeriodo("mes", "", true);
  const ant = periodoAnterior(p);
  const [aberto, setAberto] = useState<string | null>(null);
  const unidades = (unidade ? [unidade] : undefined);
  const res = calcularPainel(state, p, { hoje: HOJE, unidade });
  const r = (id: string) => res.find((x) => x.def.id === id)!;
  const f = { de: p.de, ate: p.ate, unidade };
  const serie = serieFinanceira(state, p, unidade);
  const vendas = resumoVendas(state, f);
  const equipe = vendasPorResponsavel(state, f);
  const faltas = faltasECancelamentos(state, f);
  const decisoes = decisoesPendentes(state, { hoje: HOJE, unidades });
  const caixas = resumoCaixasUnidade(state, { hoje: HOJE, unidade });
  const sel = res.find((x) => x.def.id === aberto);
  const alertas = alertasPainel(res);
  const nome = state.funcionarios.find((x) => x.id === u.id)?.nome.split(" ")[0] ?? "";
  const dia = new Date(`${HOJE}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const abrir = (id: string) => () => setAberto(id);
  const ind = (id: string) => <MetricaDeIndicador r={r(id)} fmt={(x) => fmt(x, x.valor)} onAbrir={abrir(id)} />;
  const projNegativa = fluxoProjetado(state, { hoje: HOJE, ate: addDays(HOJE, 30), unidade }).resultado.base.primeiroNegativo;

  return (
    <div className="space-y-6">
      <CabecalhoPainel titulo="Visão geral" saudacao={`${saudacao}, ${nome}`} contexto={`${state.cadastro.empresa?.nome ? `${state.cadastro.empresa.nome} · ` : ""}${dia}`}>
        <AcoesRapidas perfil="gestor" />
        {barra}
        <p className="text-xs text-slate-500">Comparando com {ant.rotulo}. Nada aqui é lucro: só vendas, caixa e competência.</p>
      </CabecalhoPainel>

      <Secao id="g-resumo" titulo="Resumo financeiro">
        <FaixaMetricas>{FINANCEIROS.map((id) => <span key={id} className="contents">{ind(id)}</span>)}</FaixaMetricas>
      </Secao>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Secao id="g-evolucao" titulo="Recebimentos e despesas no período" className="lg:col-span-2" acao={<span>{serie.gran === "dia" ? "por dia" : serie.gran === "semana" ? "por semana" : "por mês"}</span>}>
          <Superficie>
            <GraficoFinanceiro pontos={serie.pontos} descricao={`Recebimentos e despesas pagas ${serie.gran === "dia" ? "por dia" : serie.gran === "semana" ? "por semana" : "por mês"}, de ${dm(p.de)} a ${dm(p.ate)}`} />
            <p className="mt-2 text-xs text-slate-500">Total do período: {brl(serie.recebimentos)} recebidos e {brl(serie.despesas)} pagos. Transferências entre contas e repasses ao Detran ficam de fora.</p>
          </Superficie>
        </Secao>
        <Secao id="g-meta" titulo="Meta comercial do mês"><Superficie><MetaComercial unidade={unidade || undefined} /></Superficie></Secao>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Secao id="g-unidades" titulo="Comparativo entre unidades"><Superficie><Comparativo per={p} unidades={unidades} /></Superficie></Secao>
        <Secao id="g-decisoes" titulo={`Depende de você${decisoes.length ? ` (${decisoes.length})` : ""}`} acao={<button type="button" className="rounded underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("pendencias")}>Todas as pendências</button>}>
          <Superficie>
            <ListaCurta itens={decisoes} inicial={3} vazio="Nenhuma decisão esperando por você." render={(d) => (
              <LinhaItem key={d.id} rotulo={`${d.tipo}: ${d.titulo}`} onClick={() => irPara(d.destino.slug, d.destino.intencao)} principal={d.titulo} secundario={`${d.tipo} · ${d.unidade.replace("Unidade ", "")}${d.detalhe ? ` · ${d.detalhe}` : ""}`} direita={<span className={`text-xs font-semibold ${d.prioridade === "alta" ? "text-red-700" : "text-amber-700"}`}>{d.prioridade === "alta" ? "urgente" : "atenção"}</span>} />
            )} />
            <p className="mt-2 text-xs text-slate-500">Pedidos de exceção de prazo e envelopes com diferença. Descontos e renegociações já seguem as alçadas de cada tela; não há fila própria para eles ainda.</p>
          </Superficie>
        </Secao>
      </div>

      <Secao id="g-estrategicos" titulo="Indicadores estratégicos">
        <FaixaMetricas colunas="sm:grid-cols-4">
          {ind("matriculas")}{ind("conversao")}
          <Metrica rotulo="Ticket médio" valor={vendas.ticketMedioCents === null ? "—" : brl(vendas.ticketMedioCents)} semDado={vendas.ticketMedioCents === null ? "Nenhuma venda no período" : undefined} nota={vendas.ticketMatriculaCents === null ? "por venda" : `matrícula: ${brl(vendas.ticketMatriculaCents)}`} dica="Valor vendido ÷ número de vendas do período." onAbrir={() => irPara("comercial")} rotuloAbrir="Abrir o comercial" />
          {ind("ocupacao_frota")}{ind("aprov_teorica")}{ind("aprov_pratica")}{ind("parados")}
          <Metrica rotulo="Faltas e cancelamentos" valor={`${faltas.faltas + faltas.canceladas}`} semDado={faltas.faltasPct === null ? "Nenhuma aula com desfecho" : undefined} nota={faltas.faltasPct === null ? undefined : `faltas ${pctTxt(faltas.faltasPct)} · cancelamentos ${pctTxt(faltas.canceladasPct)}`} dica="Aulas com falta do aluno ou canceladas, no período." onAbrir={() => irPara("pedagogico")} rotuloAbrir="Abrir o pedagógico" />
        </FaixaMetricas>
      </Secao>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Secao id="g-alertas" titulo="Alertas">
          <Superficie>
            <ul className="space-y-2">
              {alertas.map((a) => <Alerta key={a.id} tom={a.tom} titulo={a.texto} acao={DESTINO_ALERTA[a.id]?.[1]} onAcao={() => irPara(DESTINO_ALERTA[a.id]?.[0] ?? "indicadores")} />)}
              {projNegativa && <Alerta tom="alta" titulo={`Saldo previsto negativo em ${dm(projNegativa)}`} detalhe="Segundo o fluxo projetado dos próximos 30 dias (cenário base)." acao="Ver fluxo" onAcao={() => irPara("financeiro", "financeiro:fluxo")} />}
              {caixas.envelopesAtrasados > 0 && <Alerta tom="media" titulo={`${caixas.envelopesAtrasados} envelope(s) esperando conferência há mais de 2 dias`} acao="Conferir" onAcao={() => irPara("conferencia")} />}
              {caixas.comDiferenca > 0 && <Alerta tom="media" titulo={`${caixas.comDiferenca} caixa(s) com diferença nos últimos 14 dias`} acao="Ver" onAcao={() => irPara("conferencia")} />}
              {alertas.length === 0 && !projNegativa && caixas.envelopesAtrasados === 0 && caixas.comDiferenca === 0 && <Vazio>Nenhum alerta agora.</Vazio>}
            </ul>
          </Superficie>
        </Secao>
        <Secao id="g-equipe" titulo="Vendas por responsável" acao={<button type="button" className="rounded underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("comercial")}>Ver comercial</button>}>
          <Superficie>
            <ListaCurta itens={equipe} inicial={4} vazio="Nenhuma venda ou orçamento no período." render={(l) => (
              <LinhaItem key={l.funcionarioId} rotulo={`${state.funcionarios.find((x) => x.id === l.funcionarioId)?.nome}: ${brl(l.comercialCents)}`} principal={state.funcionarios.find((x) => x.id === l.funcionarioId)?.nome ?? "—"} secundario={`${l.vendas} venda(s) · conversão ${pctTxt(l.conversaoPct)}`} direita={<span className="font-semibold tabular-nums">{brl(l.comercialCents)}</span>} />
            )} />
            <p className="mt-2 text-xs text-slate-500">O crédito vai para quem conduziu a negociação.</p>
          </Superficie>
        </Secao>
        <Secao id="g-projecao" titulo="Projeção de caixa"><Superficie><Projecao unidade={unidade || undefined} /></Superficie></Secao>
      </div>

      {sel && <Detalhe r={sel} rotuloPeriodo={p.rotulo} rotuloAnterior={ant.rotulo} onFechar={() => setAberto(null)} />}
    </div>
  );
}
