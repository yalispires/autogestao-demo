"use client";
import { AlertaCapacidade } from "./AlertaCapacidade";
import { useAbrirPendencia } from "@/components/navegacao";
import { aberta, filtrarOportunidades, oportunidadesVisiveis } from "@/domain/propostas";
import { vencidasParaCobrar } from "@/domain/finance";
import { useState } from "react";
import { BotaoEncaixe, GavetaEncaixe } from "./Encaixe";
import { useIrPara, useStore } from "@/components/fase2/store";
import { Detalhe, fmt } from "@/components/fase6/PainelGestorView";
import { useFiltroPeriodo } from "@/components/fase6/FiltroPeriodo";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { agendaOperacional, decisoesPendentes, pendenciasPorArea, progressoMeta, proporcoesFinanceiras, resumoBancas, resumoCaixasUnidade, supervisaoEquipe, type EstadoHorario } from "@/domain/dashboards";
import { periodoAnterior } from "@/domain/indicadores";
import { calcularPainel } from "@/domain/painel";
import { HOJE } from "@/domain/relogio";
import { useSaudacao } from "@/lib/saudacao";
import { brl } from "@/lib/money";
import { Anel, BarrasCor, CabecalhoPainel, FaixaMetricas, LinhaItem, ListaCurta, Metrica, MetricaDeIndicador, Secao, Superficie, Vazio, dm, pctTxt, type Cor } from "./blocos";
import { PainelPropostas } from "@/components/propostas/Painel";

const ESTADO: Record<EstadoHorario, { sigla: string; nome: string; cls: string }> = {
  livre: { sigla: "livre", nome: "Livre", cls: "bg-white text-slate-500 ring-1 ring-inset ring-slate-200" },
  agendado: { sigla: "aula", nome: "Agendado", cls: "bg-sky-100 text-sky-900" },
  realizado: { sigla: "feita", nome: "Realizado", cls: "bg-emerald-100 text-emerald-900" },
  falta: { sigla: "falta", nome: "Falta", cls: "bg-amber-100 text-amber-900" },
  bloqueado: { sigla: "bloq.", nome: "Bloqueado", cls: "bg-slate-200 text-slate-700" },
  deslocamento: { sigla: "viag.", nome: "Deslocamento", cls: "bg-violet-100 text-violet-900" },
};
const CORES_AREA: Cor[] = ["laranja", "azul", "ambar", "violeta", "ciano", "verde"];
const CARTAO = "min-w-0 rounded-xl border border-slate-200 bg-white p-4";
const FUNCAO: Record<string, string> = { gestor: "Gestor", gerente: "Gerente", atendente: "Atendente" };

/** Gestão da unidade: o dia da operação, a equipe e o que precisa ser resolvido. */
export function DashGerente() {
  const { state } = useStore();
  const irPara = useIrPara();
  const saudacao = useSaudacao();
  const u = useUsuarioAtual();
  const eu = state.funcionarios.find((f) => f.id === u.id);
  const { p, unidade, barra } = useFiltroPeriodo("hoje", eu?.unidade ?? "", true);
  const ant = periodoAnterior(p);
  const [aberto, setAberto] = useState<string | null>(null);
  const [vaga, setVaga] = useState<{ veiculoId: string; data: string; hora: string } | null>(null);
  const podeEnvelopes = u.pode("conferir_envelopes");
  const res = calcularPainel(state, p, { hoje: HOJE, unidade });
  const r = (id: string) => res.find((x) => x.def.id === id)!;
  const sel = res.find((x) => x.def.id === aberto);
  const f = { de: p.de, ate: p.ate };
  const equipe = supervisaoEquipe(state, { hoje: HOJE, ...f, unidade });
  const areas = pendenciasPorArea(state, { hoje: HOJE, unidade });
  const agenda = agendaOperacional(state, { data: HOJE, unidade });
  const bancas = resumoBancas(state, { hoje: HOJE, unidade });
  const caixas = resumoCaixasUnidade(state, { hoje: HOJE, unidade });
  const unidades = (unidade ? [unidade] : undefined);
  const solicitacoes = decisoesPendentes(state, { hoje: HOJE, unidades }).filter((d) => d.destino.slug !== "conferencia" || u.pode("conferir_envelopes"));
  const meta = progressoMeta(state, { hoje: HOJE, unidade });
  const pend = areas.flatMap((a) => a.itens);
  const urgentes = pend.filter((x) => x.prioridade === "alta").length;
  const cobrancas = vencidasParaCobrar(state, HOJE, unidade).length;
  const abrirPendencia = useAbrirPendencia();
  const negociacoes = filtrarOportunidades(oportunidadesVisiveis(state, u.id, HOJE), { unidade }).filter((x) => aberta(x.etapa)).length;
  const nome = eu?.nome.split(" ")[0] ?? "";
  const dia = new Date(`${HOJE}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const prop = proporcoesFinanceiras(state, p, HOJE, unidade);
  const ind = (id: string, cor: Cor, icone: string, anel?: { pct: number | null; legenda: string }) => <MetricaDeIndicador r={r(id)} fmt={(x) => fmt(x, x.valor)} onAbrir={() => setAberto(id)} cor={cor} icone={icone} anel={anel} />;
  const parte = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);
  const horariosDoDia = agenda.mapa.reduce((a, v) => a + v.horarios.length, 0);
  const maxArea = Math.max(1, ...areas.map((a) => a.total));
  const mediaAbertas = equipe.length ? equipe.reduce((a, x) => a + x.abertas, 0) / equipe.length : 0;
  const sobrecarregado = (x: (typeof equipe)[number]) => x.atrasadas >= 3 || (x.abertas >= 6 && x.abertas > mediaAbertas * 1.5);

  return (
    <div className="space-y-6">
      <CabecalhoPainel titulo="Gestão da unidade" saudacao={`${saudacao}, ${nome}`} contexto={`${unidade ? unidade.replace("Unidade ", "") : "Todas as unidades"} · ${dia}`}>
        {barra}
      </CabecalhoPainel>

      <AlertaCapacidade unidade={unidade || undefined} />

      <Secao id="m-resumo" titulo={p.id === "hoje" ? "Hoje na unidade" : p.rotulo} sub={`Comparando com ${ant.rotulo}. Meta e aulas usam sempre o mês e o dia de hoje.`} solta>
        <FaixaMetricas colunas="lg:grid-cols-3">
          {ind("vendas", "laranja", "shopping-bag", { pct: meta?.pct ?? null, legenda: "da meta deste mês" })}
          {ind("recebimentos", "azul", "wallet", { pct: prop.parcelasPagasPct, legenda: "das parcelas vencidas no período já pagas" })}
          {ind("matriculas", "verde", "users")}
          <Metrica rotulo="Negociações em aberto" cor="violeta" icone="receipt" valor={String(negociacoes)} nota="com ou sem orçamento" onAbrir={() => irPara("orcamentos", `orcamentos:abertas:${unidade ?? ""}`)} rotuloAbrir="Ver a lista" />
          <Metrica rotulo="Aulas de hoje" cor="ciano" icone="calendar" valor={String(agenda.aulas)} anel={{ pct: parte(agenda.realizadas, agenda.aulas), legenda: "já feitas" }} nota={`${agenda.realizadas} feita(s) · ${agenda.restantes} por fazer`} onAbrir={() => irPara("agenda")} rotuloAbrir="Abrir a agenda" />
          <Metrica rotulo="Pendências urgentes" cor="vermelho" icone="bell" valor={String(urgentes)} anel={{ pct: parte(urgentes, pend.length), legenda: "das pendências abertas" }} nota={`${pend.length} abertas no total`} tom={urgentes ? "alerta" : undefined} onAbrir={() => irPara("pendencias", "pendencias:urgentes")} rotuloAbrir="Abrir as urgentes" />
        </FaixaMetricas>
        <div className="mt-3"><FaixaMetricas colunas={podeEnvelopes ? "lg:grid-cols-4" : "lg:grid-cols-3"}>
          <Metrica rotulo="Horários vagos hoje" cor="verde" icone="calendar" valor={String(agenda.horariosLivres)} anel={{ pct: parte(agenda.horariosLivres, horariosDoDia), legenda: "da grade de hoje" }} nota={`${agenda.veiculosAtivos} veículo(s) ativo(s)`} onAbrir={() => irPara("agenda")} rotuloAbrir="Abrir a agenda" />
          <Metrica rotulo="Exames a registrar" cor="ambar" icone="clipboard-check" valor={String(bancas.resultadosARegistrar)} nota="provas que já passaram" tom={bancas.resultadosARegistrar ? "alerta" : undefined} onAbrir={() => irPara("exames", `exames:resultados:${unidade ?? ""}`)} rotuloAbrir="Ver os resultados a lançar" />
          <Metrica rotulo="Cobranças em atraso" cor="vermelho" icone="banknote" valor={String(cobrancas)} anel={{ pct: prop.vencidoPct, legenda: "do valor em aberto já venceu" }} nota="parcelas vencidas" tom={cobrancas ? "alerta" : undefined} onAbrir={() => irPara("financeiro", `financeiro:receber:vencida:${unidade ?? ""}`)} rotuloAbrir="Abrir as parcelas vencidas" />
          {podeEnvelopes && <Metrica rotulo="Envelopes a conferir" cor="laranja" icone="clipboard-check" valor={String(caixas.envelopesPendentes)} nota={caixas.envelopesAtrasados ? `${caixas.envelopesAtrasados} com mais de 2 dias` : "nenhum atrasado"} tom={caixas.envelopesAtrasados ? "alerta" : undefined} onAbrir={() => irPara("conferencia")} rotuloAbrir="Abrir a conferência" />}
        </FaixaMetricas></div>
      </Secao>

      <div className="grid gap-4 lg:grid-cols-3">
        <Secao id="m-meta" titulo="Meta da unidade (mês)">
          <Superficie>
            {meta ? (
              <>
                <div className="flex items-center gap-4"><Anel pct={meta.pct} cor={meta.pct >= 100 ? "verde" : "laranja"} tamanho={104} /><p><span className="block text-2xl font-bold tabular-nums text-slate-900">{pctTxt(meta.pct)}</span><span className="text-sm text-slate-600">de {brl(meta.metaCents)}</span></p></div>
                <p className="mt-3 text-sm text-slate-600">Vendido {brl(meta.vendidoCents)}. Faltam {brl(meta.restanteCents)} em {meta.diasUteisRestantes} dia(s) útil(eis){meta.ritmoNecessarioCents ? `, cerca de ${brl(meta.ritmoNecessarioCents)} por dia` : ""}.</p>
              </>
            ) : <Vazio>A meta desta unidade ainda não foi definida pelo gestor.</Vazio>}
          </Superficie>
        </Secao>
        <Secao id="m-solicitacoes" titulo={`Solicitações${solicitacoes.length ? ` (${solicitacoes.length})` : ""}`}>
          <Superficie>
            <ListaCurta itens={solicitacoes} inicial={3} vazio="Nenhuma solicitação aguardando." render={(d) => (
              <LinhaItem key={d.id} rotulo={`${d.tipo}: ${d.titulo}`} onClick={() => irPara(d.destino.slug, d.destino.intencao)} principal={d.titulo} secundario={`${d.tipo}${d.detalhe ? ` · ${d.detalhe}` : ""}`} direita={<span className={`text-xs font-semibold ${d.prioridade === "alta" ? "text-red-700" : "text-amber-700"}`}>{d.prioridade === "alta" ? "urgente" : "atenção"}</span>} />
            )} />
            {solicitacoes.length > 0 && <p className="mt-2 text-xs text-slate-500">O que passar da sua alçada vai para o gestor.</p>}
          </Superficie>
        </Secao>
        <Secao id="m-caixas" titulo="Caixas da unidade">
          <Superficie>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-slate-500">Caixas</dt><dd className="font-semibold tabular-nums">{caixas.caixas}</dd></div>
              <div><dt className="text-xs text-slate-500">Vendendo hoje</dt><dd className="font-semibold tabular-nums">{caixas.comMovimentoHoje}</dd></div>
              {podeEnvelopes && <><div><dt className="text-xs text-slate-500">Envelopes a conferir</dt><dd className="font-semibold tabular-nums">{caixas.envelopesPendentes}</dd></div>
              <div><dt className="text-xs text-slate-500">Com diferença (14 dias)</dt><dd className={`font-semibold tabular-nums ${caixas.comDiferenca ? "text-red-700" : ""}`}>{caixas.comDiferenca}</dd></div></>}
            </dl>
            {podeEnvelopes ? <button type="button" className="mt-3 rounded text-sm font-medium text-orange-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("conferencia")}>Conferir envelopes</button> : <p className="mt-3 text-xs text-slate-500">A conferência dos envelopes é feita pelo gestor.</p>}
          </Superficie>
        </Secao>
      </div>

      <PainelPropostas perfil="gerente" unidade={unidade || undefined} periodo={p} />

      <Secao id="m-equipe" titulo="Equipe" acao={<button type="button" className="rounded underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("pendencias")}>Redistribuir tarefas</button>}>
        <Superficie className="-mx-4 sm:-mx-5">
          {equipe.length === 0 ? <div className="p-4"><Vazio>Nenhum funcionário ativo nesta unidade.</Vazio></div> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500"><tr><th className="px-4 py-2.5 font-medium">Pessoa</th><th className="px-2 font-medium">Vendas</th><th className="px-2 text-right font-medium">Vendido</th><th className="px-2 text-right font-medium">Tarefas abertas</th><th className="px-2 text-right font-medium">Atrasadas</th><th className="px-4 text-right font-medium">Situação</th></tr></thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {equipe.map((x) => (
                    <tr key={x.funcionarioId}>
                      <td className="px-4 py-2.5"><span className="font-medium text-slate-900">{x.nome}</span> <span className="text-xs text-slate-500">{FUNCAO[x.cargo] ?? x.cargo}</span></td>
                      <td className="px-2">{x.vendas}</td><td className="px-2 text-right">{brl(x.vendidoCents)}</td><td className="px-2 text-right">{x.abertas}</td>
                      <td className={`px-2 text-right ${x.atrasadas ? "font-semibold text-red-700" : ""}`}>{x.atrasadas}</td>
                      <td className="px-4 text-right"><span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${sobrecarregado(x) ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>{sobrecarregado(x) ? "muitas tarefas" : "normal"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Superficie>
        <p className="mt-2 text-xs text-slate-500">As vendas são de quem conduziu a negociação. O sistema não mede presença nem produtividade por quantidade de tarefas; “muitas tarefas” só avisa quando há 3 ou mais atrasadas, ou bem mais abertas que a média da equipe.</p>
      </Secao>

      <Secao id="m-supervisao" titulo="O que precisa ser resolvido" solta>
        {areas.length === 0 ? <div className={CARTAO}><Vazio>Nenhuma pendência aberta. Bom trabalho!</Vazio></div> : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            <div className={`${CARTAO} md:col-span-2 xl:col-span-3`}><h3 className="mb-3 text-sm font-semibold text-slate-900">Pendências por área</h3><div className="grid gap-x-8 gap-y-3 md:grid-cols-2 [&_ul]:contents">
              <BarrasCor itens={areas.map((a, n) => ({ id: a.area, cor: CORES_AREA[n % CORES_AREA.length], rotulo: a.area, meio: a.atrasadas ? `${a.atrasadas} atrasada(s)` : undefined, valor: String(a.total), pct: (a.total / maxArea) * 100 }))} />
            </div></div>
            {areas.map((a) => (
              <div key={a.area} className={CARTAO}>
                <h3 className="mb-1 flex items-baseline justify-between text-sm font-semibold text-slate-900"><span>{a.area}</span><span className="tabular-nums text-slate-600">{a.total}{a.atrasadas ? <span className="ml-1 text-xs font-semibold text-red-700"> · {a.atrasadas} atrasada(s)</span> : null}</span></h3>
                <ListaCurta itens={a.itens} inicial={2} passo={4} vazio="" render={(x) => (
                  <LinhaItem key={x.id} rotulo={`${x.titulo}. Abrir`} principal={x.titulo} secundario={`${state.funcionarios.find((f) => f.id === x.responsavelId)?.nome.split(" ")[0] ?? "—"} · prazo ${dm(x.prazo)}`} onClick={() => abrirPendencia.abrir(x)} direita={x.prazo < HOJE ? <span className="text-xs font-semibold text-red-700">atrasada</span> : undefined} />
                )} />
              </div>
            ))}
          </div>
        )}
      </Secao>

      <div className="grid gap-4 lg:grid-cols-3">
        <Secao id="m-agenda" titulo="Agenda de hoje" className="lg:col-span-2" acao={<span className="flex items-center gap-2"><BotaoEncaixe unidade={unidade} /><button type="button" className="rounded underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("agenda")}>Abrir a agenda</button></span>}>
          <Superficie>
            <p className="mb-3 text-sm text-slate-600">{agenda.aulas} aula(s): {agenda.realizadas} feita(s), {agenda.restantes} por fazer, {agenda.canceladas} cancelada(s), {agenda.faltas} falta(s). {agenda.horariosLivres} horário(s) livre(s).</p>
            {agenda.mapa.length === 0 ? <Vazio>{agenda.veiculosAtivos === 0 ? "Nenhum veículo ativo cadastrado nesta unidade." : "Nenhum horário de grade hoje (dia sem expediente ou grade bloqueada)."}</Vazio> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] border-separate border-spacing-y-1 text-xs">
                  <tbody>
                    {agenda.mapa.map((v) => (
                      <tr key={v.veiculoId}>
                        <th scope="row" className="w-32 whitespace-nowrap pr-3 text-left font-medium text-slate-700">{v.nome}</th>
                        <td><div className="flex gap-1">
                          {v.horarios.map((h) => (
                            <button key={h.hora} type="button" onClick={() => (h.estado === "livre" ? setVaga({ veiculoId: v.veiculoId, data: HOJE, hora: h.hora }) : irPara("agenda"))} aria-label={`${v.nome} às ${h.hora}: ${ESTADO[h.estado].nome}. ${h.estado === "livre" ? "Ver quem quer encaixe" : "Abrir a agenda"}`} className={`min-w-[3.1rem] flex-1 rounded-md px-1 py-1 text-center leading-tight transition-colors hover:brightness-95 focus-visible:outline-2 focus-visible:outline-orange-600 ${ESTADO[h.estado].cls}`}><span className="block font-semibold tabular-nums">{h.hora}</span><span className="block">{ESTADO[h.estado].sigla}</span></button>
                          ))}
                        </div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {agenda.liberados.length > 0 && <div className="mt-3 border-t border-slate-100 pt-2"><p className="text-xs font-medium text-slate-600">Horários liberados por cancelamento</p><ul className="mt-1 text-sm text-slate-700">{agenda.liberados.map((l) => <li key={l.aulaId}>{l.hora} · veículo {l.veiculo} · era de {state.alunos.find((a) => a.id === l.alunoId)?.nome.split(" ")[0] ?? "—"}</li>)}</ul><p className="mt-1 text-xs text-slate-500">Clique num horário livre do mapa, ou em “Quem quer encaixe”, para ver quem se interessou.</p></div>}
          </Superficie>
        </Secao>
        <Secao id="m-bancas" titulo="Exames e bancas">
          <Superficie>
            <ListaCurta itens={bancas.proximas} inicial={3} vazio="Nenhuma prova marcada nas próximas 3 semanas." render={(b) => (
              <LinhaItem key={`${b.data}${b.local}${b.tipo}${b.categoria}`} rotulo={`${b.tipo} em ${dm(b.data)}. Abrir exames`} onClick={() => irPara("exames")} aux={dm(b.data).slice(0, 5)} principal={`${b.tipo === "teorico" ? "Teórico" : "Prático"}${b.categoria ? ` ${b.categoria}` : ""} · ${b.local}`} secundario={`${b.alunos} aluno(s)`} />
            )} />
            <dl className="mt-3 space-y-1 border-t border-slate-100 pt-2 text-sm">
              <div className="flex justify-between"><dt className="text-slate-600">Resultados a registrar</dt><dd className={`font-semibold tabular-nums ${bancas.resultadosARegistrar ? "text-red-700" : ""}`}>{bancas.resultadosARegistrar}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-600">Reprovados para acompanhar</dt><dd className="font-semibold tabular-nums">{bancas.reprovadosAcompanhar}</dd></div>
            </dl>
          </Superficie>
        </Secao>
      </div>

      {vaga && <GavetaEncaixe inicial={vaga} onFechar={() => setVaga(null)} />}
      {sel && <Detalhe r={sel} unidade={unidade} rotuloPeriodo={p.rotulo} rotuloAnterior={ant.rotulo} onFechar={() => setAberto(null)} />}
    </div>
  );
}
