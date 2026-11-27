"use client";
import { AlertaCapacidade } from "./AlertaCapacidade";
import { comFiltro } from "@/lib/destinos";
import { useState } from "react";
import { Chips } from "@/components/ui";
import { Dinheiro } from "@/components/Dinheiro";
import { Aviso, btnCls, useAbrirFicha, useIrPara, useStore } from "@/components/fase2/store";
import { Detalhe, fmt } from "@/components/fase6/PainelGestorView";
import { useFiltroPeriodo } from "@/components/fase6/FiltroPeriodo";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { funilComercial, resumoVendas, vendasDoPeriodo, vendasPorResponsavel } from "@/domain/comercial";
import { JanelaDoPainel } from "./JanelaDoPainel";
import { progressoPessoal } from "@/domain/metas";
import { METRICAS_UNIDADE, comparativoUnidades, decisoesPendentes, definirMetaVendas, metaDoEscopo, progressoMeta, proporcoesFinanceiras, resumoCaixasUnidade, serieFinanceira, type MetricaUnidade } from "@/domain/dashboards";
import { fluxoProjetado } from "@/domain/fluxo";
import { periodoAnterior } from "@/domain/indicadores";
import { alertasPainel, calcularPainel } from "@/domain/painel";
import { faltasECancelamentos } from "@/domain/pedagogico";
import { HOJE } from "@/domain/relogio";
import { useSaudacao } from "@/lib/saudacao";
import { addDays, brl, parseBrl, toInput } from "@/lib/money";
import { Alerta, Barra, BarrasCor, CabecalhoPainel, Destaques, FaixaMetricas, ListaCurta, LinhaItem, Metrica, MetricaDeIndicador, Secao, Superficie, Vazio, dm, pctTxt, type Cor } from "./blocos";
import { PainelPropostas } from "@/components/propostas/Painel";
import { GraficoFinanceiro } from "./GraficoFinanceiro";

const CORES_SERIE: Cor[] = ["laranja", "azul", "verde", "violeta", "ambar", "ciano"];
const CORES_FUNIL: Cor[] = ["ciano", "azul", "laranja", "ambar", "verde"];
const DESTINO_ALERTA: Record<string, [string, string, (u: string) => string]> = { receber_vencido: ["financeiro", "Cobrar", (u) => `financeiro:receber:vencida:${u}`], pagar_7d: ["financeiro", "Ver contas", (u) => `financeiro:pagar:contas:${u}`], parados: ["pedagogico", "Ver alunos", (u) => comFiltro("mes", u)] };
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
      <BarrasCor itens={linhas.map((l, n) => {
        const v = l.valores[metrica];
        return { id: l.unidade, cor: CORES_SERIE[n % CORES_SERIE.length], rotulo: l.nome, valor: mostra(v), pct: v === null ? 0 : (v / max) * 100, sub: melhor === l.unidade && linhas.length > 1 ? "Melhor resultado neste indicador" : undefined, onClick: () => irPara("indicadores", comFiltro(per.id, l.unidade, per.de, per.ate)), ariaLabel: `${l.nome}: ${mostra(v)}. Abrir análise` };
      })} />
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
  const filtroAtual = comFiltro(p.id, unidade, p.de, p.ate);
  const [aberto, setAberto] = useState<string | null>(null);
  const [janela, setJanela] = useState<"ticket" | "faltas" | null>(null);
  const abrirFicha = useAbrirFicha();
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
  const proj30 = fluxoProjetado(state, { hoje: HOJE, ate: addDays(HOJE, 30), unidade }).resultado.base;
  const projNegativa = proj30.primeiroNegativo;
  const prop = proporcoesFinanceiras(state, p, HOJE, unidade);
  const pm = progressoMeta(state, { hoje: HOJE, unidade });
  const funil = funilComercial(state, f);
  const maxFunil = Math.max(1, ...funil.passos.map((x) => x.valor));
  const maiorVenda = comparativoUnidades(state, p, HOJE, unidades).filter((l) => (l.valores.vendas ?? 0) > 0).sort((a, b) => (b.valores.vendas as number) - (a.valores.vendas as number))[0];
  const valorPct = (id: string) => { const v = r(id).valor; return v.tipo === "ok" ? v.valor : null; };
  const pagar7 = valorPct("pagar_7d"), saldo = valorPct("saldo");
  const comprometido = pagar7 !== null && saldo !== null && saldo > 0 ? (pagar7 / saldo) * 100 : null;
  const kpi = (id: string, cor: Cor, icone: string, anel?: { pct: number | null; legenda: string }) => <MetricaDeIndicador r={r(id)} fmt={(x) => fmt(x, x.valor)} onAbrir={abrir(id)} cor={cor} icone={icone} anel={anel} />;

  const kpiC = (id: string, cor: Cor, icone: string, anel?: { pct: number | null; legenda: string }) => <MetricaDeIndicador compacto r={r(id)} fmt={(x) => fmt(x, x.valor)} onAbrir={abrir(id)} cor={cor} icone={icone} anel={anel} />;
  const nomeDe = (id: string) => state.funcionarios.find((x) => x.id === id)?.nome ?? "—";
  const alunoDe = (id: string) => state.alunos.find((a) => a.id === id);
  const verFicha = (id: string, aba?: string) => () => { setJanela(null); abrirFicha(id, aba); };
  const linhasDaJanela = janela === "ticket"
    ? vendasDoPeriodo(state, f).map((v) => <LinhaItem key={v.id} inteiro rotulo={`Venda de ${alunoDe(v.alunoId)?.nome ?? "—"}. Abrir a ficha`} onClick={verFicha(v.alunoId, "lancamentos")} principal={alunoDe(v.alunoId)?.nome ?? "—"} secundario={`${dm(v.criadaEm)} · ${v.tipo === "matricula_completa" ? "matrícula" : "venda avulsa"} · negociou ${nomeDe(v.negociadorId)}`} direita={<span className="font-semibold tabular-nums">{brl(v.comercialCents)}</span>} />)
    : janela === "faltas"
      ? state.agenda.aulas.filter((a) => (a.status === "falta" || a.status === "cancelada") && a.data >= p.de && a.data <= p.ate && (!unidade || alunoDe(a.alunoId)?.unidade === unidade)).sort((a, b) => b.data.localeCompare(a.data) || b.hora.localeCompare(a.hora)).map((a) => <LinhaItem key={a.id} inteiro rotulo={`${alunoDe(a.alunoId)?.nome ?? "—"}, aula de ${dm(a.data)}. Abrir a ficha`} onClick={verFicha(a.alunoId, "pratica")} principal={alunoDe(a.alunoId)?.nome ?? "—"} secundario={`${dm(a.data)} às ${a.hora} · ${nomeDe(a.instrutorId)}${a.cancelamento?.justificativa ? ` · ${a.cancelamento.justificativa}` : ""}`} direita={<span className={`text-xs font-semibold ${a.status === "falta" ? "text-red-700" : "text-amber-700"}`}>{a.status === "falta" ? "falta" : "cancelada"}</span>} />)
      : [];
  const link = "rounded font-semibold text-orange-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600";

  return (
    <div className="space-y-4">
      <CabecalhoPainel titulo="Visão geral" saudacao={`${saudacao}, ${nome}`} contexto={`${state.cadastro.empresa?.nome ? `${state.cadastro.empresa.nome} · ` : ""}${dia}`}>
        {barra}
        <p className="text-xs text-slate-500">Comparando com {ant.rotulo}. Nada aqui é lucro: só vendas, caixa e competência.</p>
      </CabecalhoPainel>

      <AlertaCapacidade unidade={unidade || undefined} />

      <Secao id="g-resumo" titulo="Resumo financeiro" solta>
        <FaixaMetricas colunas="lg:grid-cols-3">
          {kpi("vendas", "laranja", "shopping-bag", { pct: pm?.pct ?? null, legenda: "da meta deste mês" })}
          {kpi("recebimentos", "azul", "wallet", { pct: prop.parcelasPagasPct, legenda: "das parcelas vencidas no período já pagas" })}
          {kpi("saldo", "verde", "banknote")}
          {kpi("despesas_pagas", "ambar", "receipt", { pct: prop.despesasSobreEntradasPct, legenda: "do que entrou no período" })}
          {kpi("receber_vencido", "vermelho", "clipboard-check", { pct: prop.vencidoPct, legenda: "do que está em aberto já venceu" })}
          {kpi("pagar_7d", "violeta", "calendar", { pct: comprometido, legenda: "do saldo de hoje" })}
        </FaixaMetricas>
      </Secao>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-12">
        <Secao id="g-funil" titulo="Funil de vendas" sub="Do interessado até a venda, no período" className="order-2 xl:order-1 xl:col-span-3" acao={<button type="button" className={link} onClick={() => irPara("comercial", filtroAtual)}>Detalhes</button>}>
          <BarrasCor itens={funil.passos.map((x, n) => ({ id: x.id, cor: CORES_FUNIL[n % CORES_FUNIL.length], rotulo: x.rotulo, meio: x.pctDoAnterior === null ? undefined : pctTxt(x.pctDoAnterior), valor: String(x.valor), pct: (x.valor / maxFunil) * 100 }))} />
          <p className="mt-auto rounded-lg bg-slate-50 px-3 py-2 text-center text-sm font-semibold text-emerald-700">{funil.conversaoOrcamentos === null ? "Sem orçamentos no período" : `${pctTxt(funil.conversaoOrcamentos)} dos orçamentos viraram venda`}</p>
          <p className="mt-2 text-xs text-slate-500">A porcentagem cinza é em relação à etapa anterior.</p>
        </Secao>
        <Secao id="g-evolucao" titulo="Recebimentos e despesas no período" sub={`Dinheiro confirmado, ${serie.gran === "dia" ? "por dia" : serie.gran === "semana" ? "por semana" : "por mês"}`} className="order-1 lg:col-span-2 xl:order-2 xl:col-span-6">
          <GraficoFinanceiro pontos={serie.pontos} descricao={`Recebimentos e despesas pagas ${serie.gran === "dia" ? "por dia" : serie.gran === "semana" ? "por semana" : "por mês"}, de ${dm(p.de)} a ${dm(p.ate)}`} />
          <p className="mt-2 text-xs text-slate-500">Total do período: {brl(serie.recebimentos)} recebidos e {brl(serie.despesas)} pagos. Transferências entre contas e repasses ao Detran ficam de fora.</p>
        </Secao>
        <Secao id="g-unidades" titulo="Comparativo entre unidades" className="order-3 xl:col-span-3"><Comparativo per={p} unidades={unidades} /></Secao>
      </div>

      <PainelPropostas perfil="gestor" unidade={unidade || undefined} periodo={p} />

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-12">
        <Secao id="g-equipe" titulo="Vendas por responsável" sub="O crédito vai para quem conduziu a negociação" className="lg:col-span-2 xl:col-span-5" acao={<button type="button" className={link} onClick={() => irPara("comercial", filtroAtual)}>Ver comercial</button>}>
          {equipe.length === 0 ? <Vazio>Nenhuma venda ou orçamento no período.</Vazio> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-sm">
                <thead className="border-b border-slate-200 text-left text-xs text-slate-500"><tr><th className="py-2 pr-2 font-semibold">Pessoa</th><th className="px-2 text-right font-semibold">Vendas</th><th className="px-2 text-right font-semibold">Vendido</th><th className="px-2 text-right font-semibold">Conversão</th><th className="py-2 pl-2 text-right font-semibold">Meta do mês</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {equipe.slice(0, 6).map((l) => {
                    const mp = progressoPessoal(state, l.funcionarioId, HOJE.slice(0, 7));
                    return (
                      <tr key={l.funcionarioId}>
                        <td className="py-2.5 pr-2 font-medium text-slate-900">{nomeDe(l.funcionarioId)}</td>
                        <td className="px-2 text-right">{l.vendas}</td>
                        <td className="px-2 text-right font-semibold text-slate-900">{brl(l.comercialCents)}</td>
                        <td className="px-2 text-right">{pctTxt(l.conversaoPct)}</td>
                        <td className="py-2.5 pl-2 text-right"><span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${!mp ? "bg-slate-100 text-slate-600" : mp.nivelAtual > 0 ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{!mp ? "sem meta" : mp.nivelAtual > 0 ? `nível ${mp.nivelAtual} batido` : "em andamento"}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Secao>
        <Secao id="g-decisoes" titulo={`Depende de você${decisoes.length ? ` (${decisoes.length})` : ""}`} className={`xl:col-span-4 ${decisoes.length ? "!border-orange-300" : ""}`} acao={<button type="button" className={link} onClick={() => irPara("pendencias")}>Todas as pendências</button>}>
          <ListaCurta itens={decisoes} inicial={3} vazio="Nenhuma decisão esperando por você." render={(d) => (
            <LinhaItem key={d.id} rotulo={`${d.tipo}: ${d.titulo}`} onClick={() => irPara(d.destino.slug, d.destino.intencao)} principal={d.titulo} secundario={`${d.tipo} · ${d.unidade.replace("Unidade ", "")}${d.detalhe ? ` · ${d.detalhe}` : ""}`} direita={<span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${d.prioridade === "alta" ? "bg-red-50 text-red-700" : "bg-amber-100 text-amber-800"}`}>{d.prioridade === "alta" ? "urgente" : "atenção"}</span>} />
          )} />
          <p className="mt-2 text-xs text-slate-500">Pedidos de exceção de prazo e envelopes com diferença. Descontos e renegociações já seguem as alçadas de cada tela; não há fila própria para eles ainda.</p>
        </Secao>
        <Secao id="g-alertas" titulo="Alertas" className="xl:col-span-3">
          <ul>
            {alertas.map((a) => <Alerta key={a.id} tom={a.tom} titulo={a.texto} acao={DESTINO_ALERTA[a.id]?.[1]} onAcao={() => irPara(DESTINO_ALERTA[a.id]?.[0] ?? "indicadores", DESTINO_ALERTA[a.id]?.[2](unidade ?? ""))} />)}
            {projNegativa && <Alerta tom="alta" titulo={`Saldo previsto negativo em ${dm(projNegativa)}`} detalhe="Fluxo projetado de 30 dias, cenário base." acao="Ver fluxo" onAcao={() => irPara("financeiro", "financeiro:fluxo")} />}
            {caixas.envelopesAtrasados > 0 && <Alerta tom="media" titulo={`${caixas.envelopesAtrasados} envelope(s) esperando conferência há mais de 2 dias`} acao="Conferir" onAcao={() => irPara("conferencia")} />}
            {caixas.comDiferenca > 0 && <Alerta tom="media" titulo={`${caixas.comDiferenca} caixa(s) com diferença nos últimos 14 dias`} acao="Ver" onAcao={() => irPara("conferencia")} />}
            {alertas.length === 0 && !projNegativa && caixas.envelopesAtrasados === 0 && caixas.comDiferenca === 0 && <li><Vazio>Nenhum alerta agora.</Vazio></li>}
          </ul>
        </Secao>
      </div>

      <Secao id="g-estrategicos" titulo="Indicadores estratégicos" solta>
        <FaixaMetricas colunas="lg:grid-cols-4">
          {kpiC("matriculas", "azul", "users")}
          {kpiC("conversao", "laranja", "users", { pct: valorPct("conversao"), legenda: "" })}
          <Metrica compacto rotulo="Ticket médio" cor="verde" icone="banknote" valor={vendas.ticketMedioCents === null ? "—" : brl(vendas.ticketMedioCents)} semDado={vendas.ticketMedioCents === null ? "Nenhuma venda no período" : undefined} nota={vendas.ticketMatriculaCents === null ? "por venda" : `matrícula: ${brl(vendas.ticketMatriculaCents)}`} dica="Valor vendido ÷ número de vendas do período." onAbrir={() => setJanela("ticket")} rotuloAbrir="Ver as vendas" />
          {kpiC("ocupacao_frota", "ciano", "calendar", { pct: valorPct("ocupacao_frota"), legenda: "dos horários usados" })}
          {kpiC("aprov_teorica", "violeta", "clipboard-check", { pct: valorPct("aprov_teorica"), legenda: "" })}
          {kpiC("aprov_pratica", "verde", "clipboard-check", { pct: valorPct("aprov_pratica"), legenda: "" })}
          {kpiC("parados", "ambar", "users")}
          <Metrica compacto rotulo="Faltas e cancelamentos" cor="vermelho" icone="calendar" valor={`${faltas.faltas + faltas.canceladas}`} semDado={faltas.faltasPct === null ? "Nenhuma aula com desfecho" : undefined} nota={faltas.faltasPct === null ? undefined : `faltas ${pctTxt(faltas.faltasPct)} · cancelamentos ${pctTxt(faltas.canceladasPct)}`} dica="Aulas com falta do aluno ou canceladas, no período." onAbrir={() => setJanela("faltas")} rotuloAbrir="Ver as aulas" />
        </FaixaMetricas>
      </Secao>

      <div className="grid gap-4 lg:grid-cols-2">
        <Secao id="g-meta" titulo="Meta comercial do mês"><Superficie><MetaComercial unidade={unidade || undefined} /></Superficie></Secao>
        <Secao id="g-projecao" titulo="Projeção de caixa"><Superficie><Projecao unidade={unidade || undefined} /></Superficie></Secao>
      </div>

      <Destaques itens={[
        { rotulo: "Meta do mês", valor: pm ? `${brl(pm.vendidoCents)} de ${brl(pm.metaCents)} (${pctTxt(pm.pct)})` : "Ainda não definida" },
        { rotulo: "Fechamento do mês no ritmo atual", valor: pm?.projecaoCents != null ? brl(pm.projecaoCents) : pm ? "Aparece após 5 dias úteis" : "Precisa de uma meta" },
        { rotulo: "Unidade que mais vendeu no período", valor: maiorVenda ? `${maiorVenda.nome}, ${brl(maiorVenda.valores.vendas as number)}` : "Sem vendas no período" },
        { rotulo: "Saldo previsto em 30 dias", valor: brl(proj30.saldoFinal), tom: proj30.saldoFinal < 0 ? "alerta" : "ok" },
      ]} />

      {janela && (
        <JanelaDoPainel titulo={`${janela === "ticket" ? "Vendas do período" : "Faltas e cancelamentos"} (${linhasDaJanela.length})`} sub={janela === "ticket" ? `${p.rotulo}. Ticket médio: ${vendas.ticketMedioCents === null ? "—" : brl(vendas.ticketMedioCents)}.` : p.rotulo} onFechar={() => setJanela(null)}
          acao={janela === "ticket" ? { rotulo: "Abrir o comercial", onClick: () => irPara("comercial", filtroAtual) } : { rotulo: "Abrir o pedagógico", onClick: () => irPara("pedagogico", filtroAtual) }}>
          {linhasDaJanela.length === 0 ? <Vazio>Nada neste período.</Vazio> : <ul className="divide-y divide-slate-100">{linhasDaJanela}</ul>}
        </JanelaDoPainel>
      )}
      {sel && <Detalhe r={sel} unidade={unidade ?? ""} rotuloPeriodo={p.rotulo} rotuloAnterior={ant.rotulo} onFechar={() => setAberto(null)} />}
    </div>
  );
}
