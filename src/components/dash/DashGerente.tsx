"use client";
import { AlertaCapacidade } from "./AlertaCapacidade";
import { useAbrirPendencia } from "@/components/navegacao";
import { NOME_ETAPA, aberta, filtrarOportunidades, oportunidadesVisiveis } from "@/domain/propostas";
import { vencidasParaCobrar } from "@/domain/finance";
import { useState } from "react";
import { BotaoEncaixe, GavetaEncaixe } from "./Encaixe";
import { useAbrirFicha, useIrPara, useStore } from "@/components/fase2/store";
import { JanelaDoPainel } from "./JanelaDoPainel";
import { envelopesPendentes } from "@/domain/conferencia";
import { abertoRecebivel } from "@/domain/finance";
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

/** Os cartões do topo que abrem uma lista na janela. */
type Janela = "negociacoes" | "aulas" | "urgentes" | "vagos" | "resultados" | "cobrancas" | "envelopes";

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
  const [janela, setJanela] = useState<Janela | null>(null);
  const abrirFicha = useAbrirFicha();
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
  const vencidas = vencidasParaCobrar(state, HOJE, unidade);
  const cobrancas = vencidas.length;
  const abrirPendencia = useAbrirPendencia();
  const emAberto = filtrarOportunidades(oportunidadesVisiveis(state, u.id, HOJE), { unidade }).filter((x) => aberta(x.etapa));
  const negociacoes = emAberto.length;
  const nome = eu?.nome.split(" ")[0] ?? "";
  const dia = new Date(`${HOJE}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const prop = proporcoesFinanceiras(state, p, HOJE, unidade);
  const ind = (id: string, cor: Cor, icone: string, anel?: { pct: number | null; legenda: string }) => <MetricaDeIndicador r={r(id)} fmt={(x) => fmt(x, x.valor)} onAbrir={() => setAberto(id)} cor={cor} icone={icone} anel={anel} />;
  const parte = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);
  const horariosDoDia = agenda.mapa.reduce((a, v) => a + v.horarios.length, 0);
  const maxArea = Math.max(1, ...areas.map((a) => a.total));
  const mediaAbertas = equipe.length ? equipe.reduce((a, x) => a + x.abertas, 0) / equipe.length : 0;
  const sobrecarregado = (x: (typeof equipe)[number]) => x.atrasadas >= 3 || (x.abertas >= 6 && x.abertas > mediaAbertas * 1.5);

  // o conteúdo só é montado para a janela aberta; a contagem usa o mesmo critério do cartão
  const alunoDe = (id: string) => state.alunos.find((a) => a.id === id);
  const nomeAluno = (id: string) => alunoDe(id)?.nome ?? "—";
  const primeiroNomeDe = (id: string) => state.funcionarios.find((x) => x.id === id)?.nome.split(" ")[0] ?? "—";
  const sair = (ir: () => void) => () => { setJanela(null); ir(); };
  const conteudo = (j: Janela): { titulo: string; sub: string; vazio: string; tela: { rotulo: string; onClick: () => void }; linhas: React.ReactNode[] } => {
    switch (j) {
      case "negociacoes": return { titulo: "Negociações em aberto", sub: "Com ou sem orçamento. Toque para abrir.", vazio: "Nenhuma negociação em aberto.", tela: { rotulo: "Abrir a Central de Propostas", onClick: () => irPara("orcamentos", `orcamentos:abertas:${unidade ?? ""}`) },
        linhas: emAberto.map((x) => <LinhaItem key={x.lead.id} inteiro rotulo={`Negociação de ${x.lead.nome}. Abrir`} onClick={sair(() => irPara("orcamentos", `orcamentos:ver:${x.lead.id}`))} principal={x.lead.nome} secundario={`${NOME_ETAPA[x.etapa]} · ${primeiroNomeDe(x.responsavelId)}${x.proximoContato ? ` · retorno ${dm(x.proximoContato)}` : ""} · ${x.lead.whatsapp}`} direita={<>{x.totalCents > 0 && <span className="block font-semibold tabular-nums">{brl(x.totalCents)}</span>}{x.atrasada && <span className="block text-[11px] font-semibold text-red-700">retorno atrasado</span>}</>} />) };
      case "aulas": return { titulo: "Aulas de hoje", sub: "Toque para abrir a ficha do aluno.", vazio: "Nenhuma aula hoje.", tela: { rotulo: "Abrir a agenda", onClick: () => irPara("agenda") },
        linhas: state.agenda.aulas.filter((a) => a.data === HOJE && a.status !== "cancelada" && (!unidade || alunoDe(a.alunoId)?.unidade === unidade)).sort((a, b) => a.hora.localeCompare(b.hora)).map((a) => <LinhaItem key={a.id} inteiro rotulo={`Aula às ${a.hora}, ${nomeAluno(a.alunoId)}. Abrir a ficha`} onClick={sair(() => abrirFicha(a.alunoId, "pratica"))} aux={a.hora} principal={nomeAluno(a.alunoId)} secundario={`${primeiroNomeDe(a.instrutorId)} · ${a.cidade}`} direita={<span className="text-xs font-semibold text-slate-600">{a.status === "realizada" ? "feita" : a.status === "falta" ? "falta" : "marcada"}</span>} />) };
      case "urgentes": return { titulo: "Pendências urgentes", sub: "Prioridade alta. Toque para resolver.", vazio: "Nenhuma pendência urgente.", tela: { rotulo: "Abrir pendências", onClick: () => irPara("pendencias", "pendencias:urgentes") },
        linhas: pend.filter((x) => x.prioridade === "alta").map((x) => <LinhaItem key={x.id} inteiro rotulo={`${x.titulo}. Abrir`} onClick={sair(() => abrirPendencia.abrir(x))} principal={x.titulo} secundario={`${x.alunoId ? `${nomeAluno(x.alunoId)} · ` : ""}${primeiroNomeDe(x.responsavelId)} · prazo ${dm(x.prazo)}${x.descricao ? ` · ${x.descricao}` : ""}`} direita={x.prazo < HOJE ? <span className="text-xs font-semibold text-red-700">atrasada</span> : undefined} />) };
      case "vagos": return { titulo: "Horários vagos hoje", sub: "Toque em um horário para ver quem quer encaixe.", vazio: "Nenhum horário vago hoje.", tela: { rotulo: "Abrir a agenda", onClick: () => irPara("agenda") },
        linhas: agenda.mapa.flatMap((v) => v.horarios.filter((h) => h.estado === "livre").map((h) => <LinhaItem key={`${v.veiculoId}${h.hora}`} inteiro rotulo={`${v.nome} às ${h.hora}. Ver quem quer encaixe`} onClick={sair(() => setVaga({ veiculoId: v.veiculoId, data: HOJE, hora: h.hora }))} aux={h.hora} principal={v.nome} />)) };
      case "resultados": return { titulo: "Exames a registrar", sub: "Provas que já passaram sem resultado.", vazio: "Nenhum resultado para registrar.", tela: { rotulo: "Lançar os resultados", onClick: () => irPara("exames", `exames:resultados:${unidade ?? ""}`) },
        linhas: state.agenda.exames.filter((e) => e.status === "marcado" && e.data < HOJE && (!unidade || alunoDe(e.alunoId)?.unidade === unidade)).sort((a, b) => a.data.localeCompare(b.data)).map((e) => <LinhaItem key={e.id} inteiro rotulo={`Exame de ${nomeAluno(e.alunoId)} em ${dm(e.data)}. Lançar o resultado`} onClick={sair(() => irPara("exames", `exames:resultados:${unidade ?? ""}`))} aux={dm(e.data).slice(0, 5)} principal={nomeAluno(e.alunoId)} secundario={`${e.tipo === "teorico" ? "Teórico" : e.tipo === "pratico" ? "Prático" : e.tipo}${e.categoria ? ` ${e.categoria}` : ""} · ${e.local || e.cidade}`} />) };
      case "cobrancas": return { titulo: "Cobranças em atraso", sub: "Parcelas vencidas. Toque para abrir as parcelas do aluno.", vazio: "Nenhuma parcela vencida.", tela: { rotulo: "Abrir no financeiro", onClick: () => irPara("financeiro", `financeiro:receber:vencida:${unidade ?? ""}`) },
        linhas: [...vencidas].sort((a, b) => a.vencimento.localeCompare(b.vencimento)).map((x) => <LinhaItem key={x.id} inteiro rotulo={`${nomeAluno(x.alunoId)}, ${brl(abertoRecebivel(x))}. Abrir parcelas`} onClick={sair(() => abrirFicha(x.alunoId, "lancamentos"))} principal={nomeAluno(x.alunoId)} secundario={`${x.descricao} · ${alunoDe(x.alunoId)?.telefone ?? ""}`} direita={<><span className="block font-semibold tabular-nums">{brl(abertoRecebivel(x))}</span><span className="block text-[11px] font-semibold text-red-700">venceu {dm(x.vencimento)}</span></>} />) };
      case "envelopes": return { titulo: "Envelopes a conferir", sub: "Do mais antigo para o mais novo.", vazio: "Nenhum envelope esperando.", tela: { rotulo: "Abrir a conferência", onClick: () => irPara("conferencia") },
        linhas: envelopesPendentes(state, { hoje: HOJE, dias: 60, unidades }).map((x) => <LinhaItem key={`${x.contaId}${x.data}`} inteiro rotulo={`Envelope de ${x.donoNome} em ${dm(x.data)}. Conferir`} onClick={sair(() => irPara("conferencia"))} aux={dm(x.data).slice(0, 5)} principal={x.donoNome} secundario={`${x.unidade.replace("Unidade ", "")}${x.emAndamento ? " · dia em andamento" : ""}`} />) };
    }
  };
  const lista = janela ? conteudo(janela) : null;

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
          <Metrica rotulo="Negociações em aberto" cor="violeta" icone="receipt" valor={String(negociacoes)} nota="com ou sem orçamento" onAbrir={() => setJanela("negociacoes")} rotuloAbrir="Ver a lista" />
          <Metrica rotulo="Aulas de hoje" cor="ciano" icone="calendar" valor={String(agenda.aulas)} anel={{ pct: parte(agenda.realizadas, agenda.aulas), legenda: "já feitas" }} nota={`${agenda.realizadas} feita(s) · ${agenda.restantes} por fazer`} onAbrir={() => setJanela("aulas")} rotuloAbrir="Ver a lista" />
          <Metrica rotulo="Pendências urgentes" cor="vermelho" icone="bell" valor={String(urgentes)} anel={{ pct: parte(urgentes, pend.length), legenda: "das pendências abertas" }} nota={`${pend.length} abertas no total`} tom={urgentes ? "alerta" : undefined} onAbrir={() => setJanela("urgentes")} rotuloAbrir="Ver a lista" />
        </FaixaMetricas>
        <div className="mt-3"><FaixaMetricas colunas={podeEnvelopes ? "lg:grid-cols-4" : "lg:grid-cols-3"}>
          <Metrica compacto rotulo="Horários vagos hoje" cor="verde" icone="calendar" valor={String(agenda.horariosLivres)} anel={{ pct: parte(agenda.horariosLivres, horariosDoDia), legenda: "da grade de hoje" }} nota={`${agenda.veiculosAtivos} veículo(s) ativo(s)`} onAbrir={() => setJanela("vagos")} rotuloAbrir="Ver os horários" />
          <Metrica compacto rotulo="Exames a registrar" cor="ambar" icone="clipboard-check" valor={String(bancas.resultadosARegistrar)} nota="provas que já passaram" tom={bancas.resultadosARegistrar ? "alerta" : undefined} onAbrir={() => setJanela("resultados")} rotuloAbrir="Ver os resultados a lançar" />
          <Metrica compacto rotulo="Cobranças em atraso" cor="vermelho" icone="banknote" valor={String(cobrancas)} anel={{ pct: prop.vencidoPct, legenda: "do valor em aberto já venceu" }} nota="parcelas vencidas" tom={cobrancas ? "alerta" : undefined} onAbrir={() => setJanela("cobrancas")} rotuloAbrir="Ver as parcelas vencidas" />
          {podeEnvelopes && <Metrica compacto rotulo="Envelopes a conferir" cor="laranja" icone="clipboard-check" valor={String(caixas.envelopesPendentes)} nota={caixas.envelopesAtrasados ? `${caixas.envelopesAtrasados} com mais de 2 dias` : "nenhum atrasado"} tom={caixas.envelopesAtrasados ? "alerta" : undefined} onAbrir={() => setJanela("envelopes")} rotuloAbrir="Ver os envelopes" />}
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

      {lista && (
        <JanelaDoPainel titulo={`${lista.titulo} (${lista.linhas.length})`} sub={lista.sub} acao={lista.tela} onFechar={() => setJanela(null)}>
          {lista.linhas.length === 0 ? <Vazio>{lista.vazio}</Vazio> : <ul className="divide-y divide-slate-100">{lista.linhas}</ul>}
        </JanelaDoPainel>
      )}
      {vaga && <GavetaEncaixe inicial={vaga} onFechar={() => setVaga(null)} />}
      {sel && <Detalhe r={sel} unidade={unidade} rotuloPeriodo={p.rotulo} rotuloAnterior={ant.rotulo} onFechar={() => setAberto(null)} />}
    </div>
  );
}
