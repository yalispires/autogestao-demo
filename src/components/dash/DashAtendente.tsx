"use client";
import { useAbrirPendencia } from "@/components/navegacao";
import { podeVer } from "@/domain/propostas";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { acoesDoPerfil } from "@/lib/menu";
import { BotaoEncaixe } from "./Encaixe";
import { JanelaDoPainel } from "./JanelaDoPainel";
import { Chips } from "@/components/ui";
import { useAbrirFicha, useIrPara, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { calcularComissoes } from "@/domain/comissoes";
import { vendasPorResponsavel } from "@/domain/comercial";
import { alunosParaAgendar, areaDaPendencia, progressoMeta, resumoBancas } from "@/domain/dashboards";
import { resumoDoCaixa } from "@/domain/despesas";
import { calcularOrcamento } from "@/domain/engine";
import { abertoRecebivel, gavetaDoCaixa } from "@/domain/finance";
import { todasPendencias, type Pendencia } from "@/domain/pendencias";
import { HOJE } from "@/domain/relogio";
import { useSaudacao } from "@/lib/saudacao";
import { brl } from "@/lib/money";
import { MinhaMeta } from "./QuadroMeta";
import { Anel, Barra, BarrasCor, CabecalhoPainel, FaixaMetricas, LinhaItem, ListaCurta, Metrica, Secao, Superficie, Vazio, dm, pctTxt } from "./blocos";
import { PainelPropostas } from "@/components/propostas/Painel";

type Filtro = "todas" | "hoje" | "atrasadas" | "comercial" | "cobrancas" | "documentacao";
const FILTROS: { id: Filtro; label: string }[] = [{ id: "todas", label: "Todas" }, { id: "hoje", label: "Para hoje" }, { id: "atrasadas", label: "Atrasadas" }, { id: "comercial", label: "Comercial" }, { id: "cobrancas", label: "Cobranças" }, { id: "documentacao", label: "Documentação" }];
const casa = (f: Filtro, p: Pendencia) => f === "todas" ? true : f === "hoje" ? p.prazo === HOJE : f === "atrasadas" ? p.prazo < HOJE : f === "comercial" ? areaDaPendencia(p) === "Comercial" : f === "cobrancas" ? p.tipo === "cobranca" : areaDaPendencia(p) === "Documentação";
/** O que cada cartão do topo abre na janela. */
type Janela = "comercial" | "cobrancas" | "agendar" | "atrasadas" | "documentacao";
const JANELAS: Record<Janela, { titulo: string; sub: string; vazio: string }> = {
  comercial: { titulo: "Retornos comerciais", sub: "Suas tarefas comerciais. Toque em uma para fazer o retorno.", vazio: "Nenhum retorno comercial agora." },
  cobrancas: { titulo: "Cobranças de hoje", sub: "Parcelas vencidas ou vencendo hoje. Toque para abrir as parcelas do aluno.", vazio: "Nenhuma parcela vencida ou vencendo hoje." },
  agendar: { titulo: "Alunos para agendar", sub: "Têm aula a usar e nada marcado. Toque para agendar.", vazio: "Todos os alunos com aula a usar já têm horário." },
  atrasadas: { titulo: "Tarefas atrasadas", sub: "Suas tarefas com prazo vencido. Toque em uma para resolver.", vazio: "Nenhuma tarefa atrasada." },
  documentacao: { titulo: "Documentos pendentes", sub: "Contrato e exame toxicológico. Toque em uma para resolver.", vazio: "Nenhum documento pendente." },
};
const diasDe = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86400000);

/** Meu dia: a estação de trabalho da atendente. Atalhos, o que fazer agora, agenda, cobranças, meu caixa e meus resultados. */
export function DashAtendente() {
  const { state } = useStore();
  const irPara = useIrPara();
  const abrirFicha = useAbrirFicha();
  const saudacao = useSaudacao();
  const u = useUsuarioAtual();
  const eu = state.funcionarios.find((f) => f.id === u.id);
  const unidade = eu?.unidade;
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [janela, setJanela] = useState<Janela | null>(null);
  const nomeAluno = (id: string) => state.alunos.find((a) => a.id === id)?.nome ?? "—";
  const nomeFunc = (id: string) => state.funcionarios.find((f) => f.id === id)?.nome.split(" ")[0] ?? "—";
  const doAluno = (id: string) => !unidade || state.alunos.find((a) => a.id === id)?.unidade === unidade;

  const minhas = todasPendencias(state, HOJE).filter((p) => p.responsavelId === u.id);
  const lista = minhas.filter((p) => casa(filtro, p));
  const paraAgendar = alunosParaAgendar(state, { hoje: HOJE, unidade });
  const retornos = minhas.filter((p) => casa("comercial", p)).length; // o mesmo critério da lista que o cartão abre
  const atrasadas = minhas.filter((p) => p.prazo < HOJE).length;
  const docs = minhas.filter((p) => areaDaPendencia(p) === "Documentação").length;
  const abertos = state.fin.recebiveis.filter((r) => !r.substituidoPor && !r.cancelado && abertoRecebivel(r) > 0 && (!unidade || r.unidade === unidade));
  const cobrar = abertos.filter((r) => r.vencimento <= HOJE).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const aulasHoje = state.agenda.aulas.filter((a) => a.data === HOJE && a.status !== "cancelada" && doAluno(a.alunoId));
  const examesHoje = state.agenda.exames.filter((e) => e.data === HOJE && e.status === "marcado" && doAluno(e.alunoId));
  const agenda = [
    ...aulasHoje.map((a) => ({ k: `a${a.id}`, hora: a.hora, tipo: a.status === "realizada" ? "Aula feita" : a.status === "falta" ? "Falta" : "Aula", aluno: a.alunoId, det: `${nomeFunc(a.instrutorId)} · ${a.cidade}` })),
    ...examesHoje.map((e) => ({ k: `e${e.id}`, hora: e.hora, tipo: "Exame", aluno: e.alunoId, det: `${e.tipo} · ${e.cidade}` })),
  ].sort((a, b) => a.hora.localeCompare(b.hora));
  const orcAbertos = state.orcamentos.filter((o) => state.leads.some((l) => l.id === o.leadId && podeVer(state, u.id, l)) && (o.status === "rascunho" || o.status === "enviado" || o.status === "negociacao" || o.status === "aprovado") && (!unidade || state.leads.find((l) => l.id === o.leadId)?.unidade === unidade));
  const valorOrc = (o: (typeof orcAbertos)[number]) => { const v = o.versoes[o.versoes.length - 1]; return calcularOrcamento(state, v.itens, v.descontoCents, v.entradaCents, v.parcelas, state.funcionarios.find((x) => x.id === o.responsavelId)?.cargo ?? "atendente").total; };
  const semPagamento = state.vendas.filter((v) => v.pagamentoPendente && (!unidade || v.unidade === unidade));
  const bancas = resumoBancas(state, { hoje: HOJE, dias: 14, unidade });

  const mes = { de: `${HOJE.slice(0, 8)}01`, ate: HOJE };
  const meu = vendasPorResponsavel(state, mes).find((x) => x.funcionarioId === u.id);
  const comissao = calcularComissoes(state, mes).find((x) => x.funcionarioId === u.id);
  const meta = progressoMeta(state, { hoje: HOJE, unidade });
  const caixa = state.fin.contas.find((c) => c.tipo === "caixa" && c.donoId === u.id && c.ativa !== false);
  const rc = caixa ? resumoDoCaixa(state, caixa.id, HOJE) : null;
  const nome = eu?.nome.split(" ")[0] ?? "";
  const dia = new Date(`${HOJE}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const abrirTarefa = useAbrirPendencia().abrir;
  const abrirJanela = (j: Janela) => () => setJanela(j);
  const telefone = (id?: string) => state.alunos.find((a) => a.id === id)?.telefone;
  const comContato = (partes: (string | undefined)[]) => partes.filter(Boolean).join(" · ");
  // as mesmas linhas aparecem na lista da página e na janela
  const linhaTarefa = (p: Pendencia, detalhada = false) => (
    <LinhaItem key={p.id} inteiro={detalhada} rotulo={`${p.titulo}. Abrir`} onClick={() => { setJanela(null); abrirTarefa(p); }} principal={p.titulo} secundario={detalhada ? comContato([p.alunoId ? nomeAluno(p.alunoId) : undefined, telefone(p.alunoId), p.descricao]) : `${p.alunoId ? `${nomeAluno(p.alunoId)} · ` : ""}${areaDaPendencia(p)}`} direita={<span className={`text-xs font-semibold ${p.prazo < HOJE ? "text-red-700" : p.prazo === HOJE ? "text-amber-700" : "text-slate-500"}`}>{p.prazo < HOJE ? `atrasada ${diasDe(p.prazo, HOJE)}d` : p.prazo === HOJE ? "hoje" : dm(p.prazo).slice(0, 5)}</span>} />
  );
  const linhaCobranca = (r: (typeof cobrar)[number], detalhada = false) => (
    <LinhaItem key={r.id} inteiro={detalhada} rotulo={`${nomeAluno(r.alunoId)}, ${brl(abertoRecebivel(r))}. Abrir parcelas`} onClick={() => { setJanela(null); abrirFicha(r.alunoId, "lancamentos"); }} principal={nomeAluno(r.alunoId)} secundario={detalhada ? comContato([r.descricao, telefone(r.alunoId)]) : r.descricao} direita={<><span className="block font-semibold tabular-nums">{brl(abertoRecebivel(r))}</span><span className={`block text-[11px] font-semibold ${r.vencimento < HOJE ? "text-red-700" : "text-amber-700"}`}>{r.vencimento < HOJE ? `${diasDe(r.vencimento, HOJE)} dia(s) de atraso` : "vence hoje"}</span></>} />
  );
  const linhaAgendar = (a: (typeof paraAgendar)[number], detalhada = false) => (
    <LinhaItem key={a.alunoId} inteiro={detalhada} rotulo={`${a.nome}: ${a.creditos} aula(s) a usar. Agendar`} onClick={() => { setJanela(null); abrirFicha(a.alunoId, "pratica"); }} principal={a.nome} secundario={detalhada ? comContato([`${a.creditos} aula(s) a usar`, telefone(a.alunoId)]) : `${a.creditos} aula(s) a usar`} />
  );
  const linhasDaJanela = !janela ? [] : janela === "cobrancas" ? cobrar.map((r) => linhaCobranca(r, true)) : janela === "agendar" ? paraAgendar.map((a) => linhaAgendar(a, true)) : minhas.filter((p) => casa(janela, p)).map((p) => linhaTarefa(p, true));

  return (
    <div className="space-y-6">
      <CabecalhoPainel titulo="Meu dia" saudacao={`${saudacao}, ${nome}`} contexto={`${unidade ? unidade.replace("Unidade ", "") : "Empresa"} · ${dia}${caixa ? ` · caixa com ${brl(gavetaDoCaixa(state, caixa.id))}` : ""}`} />

      <section aria-label="Atalhos do dia">
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
          {acoesDoPerfil("atendente").map((a, i) => (
            <li key={a.id}>
              <button type="button" onClick={() => irPara(a.slug, a.intencao)} className={`flex h-full min-h-14 w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 ${i === 0 ? "border-orange-700 bg-orange-700 text-white hover:bg-orange-800" : "border-slate-200 bg-white text-slate-800 hover:border-orange-400 hover:bg-orange-50"}`}>
                <span aria-hidden className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${i === 0 ? "bg-white/15" : "bg-orange-100 text-orange-700"}`}><Icone nome={a.icone} className="h-[18px] w-[18px]" /></span>
                <span className="leading-tight text-pretty">{a.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <Secao id="a-atividades" titulo="Minhas atividades" solta>
        <FaixaMetricas colunas="lg:grid-cols-3 xl:grid-cols-5">
          <Metrica rotulo="Retornos comerciais" cor="laranja" icone="users" valor={String(retornos)} nota={retornos ? "tarefas comerciais suas" : "nenhum agora"} onAbrir={abrirJanela("comercial")} rotuloAbrir="Ver a lista" />
          <Metrica rotulo="Cobranças de hoje" cor="vermelho" icone="banknote" valor={String(cobrar.length)} anel={{ pct: cobrar.length ? (cobrar.filter((r) => r.vencimento < HOJE).length / cobrar.length) * 100 : null, legenda: "já em atraso" }} nota="vencidas ou vencendo hoje" tom={cobrar.some((r) => r.vencimento < HOJE) ? "alerta" : undefined} onAbrir={abrirJanela("cobrancas")} rotuloAbrir="Ver a lista" />
          <Metrica rotulo="Alunos para agendar" cor="azul" icone="calendar" valor={String(paraAgendar.length)} nota="com aula a usar e nada marcado" onAbrir={abrirJanela("agendar")} rotuloAbrir="Ver a lista" />
          <Metrica rotulo="Tarefas atrasadas" cor="ambar" icone="bell" valor={String(atrasadas)} anel={{ pct: minhas.length ? (atrasadas / minhas.length) * 100 : null, legenda: "das minhas tarefas" }} nota={`${minhas.length} no total`} tom={atrasadas ? "alerta" : undefined} onAbrir={abrirJanela("atrasadas")} rotuloAbrir="Ver a lista" />
          <Metrica rotulo="Documentos pendentes" cor="violeta" icone="clipboard-check" valor={String(docs)} nota="contrato, exame toxicológico" onAbrir={abrirJanela("documentacao")} rotuloAbrir="Ver a lista" />
        </FaixaMetricas>
      </Secao>

      <div className="grid gap-4 lg:grid-cols-5">
        <Secao id="a-trabalho" titulo={`Minha lista de trabalho (${lista.length})`} className="scroll-mt-20 lg:col-span-3" acao={<button type="button" className="rounded underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("pendencias")}>Abrir pendências</button>}>
          <Superficie>
            <div className="mb-2"><Chips small label="Mostrar" value={filtro} onChange={setFiltro} options={FILTROS.map((f) => ({ id: f.id, label: `${f.label} (${minhas.filter((p) => casa(f.id, p)).length})` }))} /></div>
            <ListaCurta itens={lista} inicial={5} passo={8} vazio={filtro === "todas" ? "Nenhuma tarefa para você. Bom trabalho!" : "Nada nesta lista."} render={(p) => linhaTarefa(p)} />
            <p className="mt-2 text-xs text-slate-500">Fazer o contato não quita a parcela nem fecha a venda: a tarefa só some quando o motivo é resolvido ou você marca “aguardando retorno”.</p>
          </Superficie>
        </Secao>
        <Secao id="a-agenda" titulo="Agenda de hoje" className="lg:col-span-2" acao={<span className="flex items-center gap-2"><BotaoEncaixe unidade={unidade} /><button type="button" className="rounded underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("agenda")}>Abrir a agenda</button></span>}>
          <Superficie>
            <ListaCurta itens={agenda} inicial={5} vazio={<>Nenhuma aula ou exame para hoje. <button type="button" className="rounded font-medium text-orange-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("agenda", "agenda:rapido")}>Agendar uma aula</button></>} render={(x) => (
              <LinhaItem key={x.k} rotulo={`${x.tipo} às ${x.hora}, ${nomeAluno(x.aluno)}. Abrir a ficha`} onClick={() => abrirFicha(x.aluno)} aux={x.hora} principal={nomeAluno(x.aluno)} secundario={`${x.tipo} · ${x.det}`} />
            )} />
          </Superficie>
        </Secao>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-12">
        <Secao id="a-meta" titulo="Minha meta do mês" className="lg:col-span-2 xl:col-span-5"><Superficie><MinhaMeta funcionarioId={u.id} /></Superficie></Secao>
        <Secao id="a-caixa" titulo="Meu caixa" sub="Recebido hoje, por forma de pagamento" className="xl:col-span-4" acao={<button type="button" className="rounded font-semibold text-orange-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("caixa")}>Abrir meu caixa</button>}>
          {!rc ? <Vazio>Você ainda não tem um caixa cadastrado. Peça ao gestor.</Vazio> : (() => {
            const maior = Math.max(1, rc.dinheiroCents, rc.pixCents, rc.cartaoCents, rc.despesasCents);
            const sangrias = state.fin.fechamentos.filter((f) => f.contaId === caixa!.id && f.data === HOJE && f.sangria).reduce((a, f) => a + f.valorEnvelopeCents, 0);
            return (
              <>
                <BarrasCor itens={[
                  { id: "din", rotulo: "Dinheiro", cor: "verde", valor: brl(rc.dinheiroCents), pct: (rc.dinheiroCents / maior) * 100 },
                  { id: "pix", rotulo: "Pix", cor: "ciano", valor: brl(rc.pixCents), pct: (rc.pixCents / maior) * 100 },
                  { id: "car", rotulo: "Cartão", cor: "violeta", valor: brl(rc.cartaoCents), pct: (rc.cartaoCents / maior) * 100 },
                  { id: "des", rotulo: "Despesas pagas", cor: "vermelho", valor: brl(rc.despesasCents), pct: (rc.despesasCents / maior) * 100 },
                ]} />
                <dl className="mt-3 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <div><dt className="text-xs text-slate-500">Dinheiro na gaveta</dt><dd className="font-bold tabular-nums text-slate-900">{brl(gavetaDoCaixa(state, caixa!.id))}</dd></div>
                  <div><dt className="text-xs text-slate-500">Sangrias</dt><dd className="font-semibold tabular-nums">{brl(sangrias)}</dd></div>
                </dl>
                <p className="mt-2 text-xs text-slate-500">Pix e cartão não entram no dinheiro da gaveta.</p>
              </>
            );
          })()}
        </Secao>
        <Secao id="a-resultados" titulo="Meus resultados no mês" sub="Só você vê este quadro." className="xl:col-span-3">
          <div className="flex items-center gap-3">
            {meu?.conversaoPct != null && <><Anel pct={meu.conversaoPct} cor="laranja" /><p className="text-xs text-slate-500">de conversão dos meus orçamentos</p></>}
          </div>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-slate-600">Vendas</dt><dd className="font-bold tabular-nums text-slate-900">{meu?.vendas ?? 0}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-600">Vendido</dt><dd className="font-bold tabular-nums text-slate-900">{brl(meu?.comercialCents ?? 0)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-600">Conversão</dt><dd className="font-bold tabular-nums text-slate-900">{pctTxt(meu?.conversaoPct ?? null)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-600">Minha comissão</dt><dd className="font-bold tabular-nums text-emerald-700">{comissao ? brl(comissao.comissaoCents) : "—"}</dd></div>
          </dl>
          {meta && (
            <div className="mt-3 border-t border-slate-100 pt-3"><p className="mb-1 flex flex-wrap justify-between gap-x-2 text-xs text-slate-600"><span>Meta da unidade no mês</span><span className="tabular-nums">{pctTxt(meta.pct)} de {brl(meta.metaCents)}</span></p><Barra pct={meta.pct} rotulo="Meta da unidade no mês" tom={meta.pct >= 100 ? "ok" : "marca"} /></div>
          )}
          <p className="mt-2 text-xs text-slate-500">A comissão é calculada sobre o dinheiro já confirmado.</p>
        </Secao>
      </div>

      <PainelPropostas perfil="atendente" />

      <div className="grid gap-4 lg:grid-cols-2">
        <Secao id="a-cobrancas" titulo={`Cobranças (${cobrar.length})`} className="scroll-mt-20" acao={<button type="button" className="rounded underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("pendencias")}>Marcar como cobrado</button>}>
          <Superficie>
            <ListaCurta itens={cobrar} inicial={4} passo={6} vazio="Nenhuma parcela vencida ou vencendo hoje." render={(r) => linhaCobranca(r)} />
          </Superficie>
        </Secao>
        <Secao id="a-orcamentos" titulo={`Orçamentos para acompanhar (${orcAbertos.length})`}>
          <Superficie>
            <ListaCurta itens={[...orcAbertos].reverse()} inicial={4} passo={6} vazio="Nenhum orçamento em aberto." render={(o) => {
              const l = state.leads.find((x) => x.id === o.leadId), v = o.versoes[o.versoes.length - 1];
              return <LinhaItem key={o.id} rotulo={`Orçamento de ${l?.nome ?? o.id}. Abrir`} onClick={() => irPara("orcamentos", `orcamentos:ver:${o.leadId}`)} principal={l?.nome ?? o.id} secundario={`${l?.categoria ? `cat. ${l.categoria} · ` : ""}${o.status} · válido até ${dm(v.validade).slice(0, 5)}${l?.proximoContato ? ` · retorno ${dm(l.proximoContato).slice(0, 5)}` : ""}`} direita={<span className="font-semibold tabular-nums">{brl(valorOrc(o))}</span>} />;
            }} />
          </Superficie>
        </Secao>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Secao id="a-agendar" titulo={`Alunos para agendar (${paraAgendar.length})`} className="scroll-mt-20">
          <Superficie>
            <ListaCurta itens={paraAgendar} inicial={4} passo={6} vazio="Todos os alunos com aula a usar já têm horário." render={(a) => linhaAgendar(a)} />
          </Superficie>
        </Secao>
        <Secao id="a-bancas" titulo="Próximas bancas" acao={<button type="button" className="rounded underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("exames")}>Abrir exames</button>}>
          <Superficie>
            <ListaCurta itens={bancas.proximas} inicial={3} vazio="Nenhuma prova marcada nos próximos 14 dias." render={(b) => (
              <LinhaItem key={`${b.data}${b.local}${b.tipo}${b.categoria}`} rotulo={`${b.tipo} em ${dm(b.data)}. Abrir exames`} onClick={() => irPara("exames")} aux={dm(b.data).slice(0, 5)} principal={`${b.tipo === "teorico" ? "Teórico" : "Prático"}${b.categoria ? ` ${b.categoria}` : ""} · ${b.local}`} secundario={`${b.alunos} aluno(s)`} />
            )} />
            {bancas.resultadosARegistrar > 0 && <p className="mt-2 text-xs font-medium text-red-700">{bancas.resultadosARegistrar} resultado(s) de prova para registrar.</p>}
          </Superficie>
        </Secao>
        <Secao id="a-compras" titulo={`Compras aguardando pagamento (${semPagamento.length})`}>
          <Superficie>
            <ListaCurta itens={semPagamento} inicial={3} vazio="Nenhuma compra esperando a forma de pagamento." render={(v) => (
              <LinhaItem key={v.id} rotulo={`Compra de ${nomeAluno(v.alunoId)}. Definir o pagamento`} onClick={() => abrirFicha(v.alunoId, "financeiro")} principal={nomeAluno(v.alunoId)} secundario={`compra ${v.id} · defina no Caixa do aluno`} direita={<span className="font-semibold tabular-nums">{brl(v.comercialCents + v.taxasCents)}</span>} />
            )} />
          </Superficie>
        </Secao>
      </div>

      {janela && (
        <JanelaDoPainel titulo={`${JANELAS[janela].titulo} (${linhasDaJanela.length})`} sub={JANELAS[janela].sub} onFechar={() => setJanela(null)}>
          {linhasDaJanela.length === 0 ? <Vazio>{JANELAS[janela].vazio}</Vazio> : <ul className="divide-y divide-slate-100">{linhasDaJanela}</ul>}
        </JanelaDoPainel>
      )}
    </div>
  );
}
