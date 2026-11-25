"use client";
import { useState } from "react";
import { BotaoEncaixe } from "./Encaixe";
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
import { AcoesRapidas, Barra, CabecalhoPainel, FaixaMetricas, LinhaItem, ListaCurta, Metrica, Secao, Superficie, Vazio, dm, pctTxt } from "./blocos";

type Filtro = "todas" | "hoje" | "atrasadas" | "comercial" | "cobrancas" | "documentacao";
const FILTROS: { id: Filtro; label: string }[] = [{ id: "todas", label: "Todas" }, { id: "hoje", label: "Para hoje" }, { id: "atrasadas", label: "Atrasadas" }, { id: "comercial", label: "Comercial" }, { id: "cobrancas", label: "Cobranças" }, { id: "documentacao", label: "Documentação" }];
const casa = (f: Filtro, p: Pendencia) => f === "todas" ? true : f === "hoje" ? p.prazo === HOJE : f === "atrasadas" ? p.prazo < HOJE : f === "comercial" ? areaDaPendencia(p) === "Comercial" : f === "cobrancas" ? p.tipo === "cobranca" : areaDaPendencia(p) === "Documentação";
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
  const nomeAluno = (id: string) => state.alunos.find((a) => a.id === id)?.nome ?? "—";
  const nomeFunc = (id: string) => state.funcionarios.find((f) => f.id === id)?.nome.split(" ")[0] ?? "—";
  const doAluno = (id: string) => !unidade || state.alunos.find((a) => a.id === id)?.unidade === unidade;

  const minhas = todasPendencias(state, HOJE).filter((p) => p.responsavelId === u.id);
  const lista = minhas.filter((p) => casa(filtro, p));
  const paraAgendar = alunosParaAgendar(state, { hoje: HOJE, unidade });
  const retornos = minhas.filter((p) => p.tipo === "lead").length;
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
  const orcAbertos = state.orcamentos.filter((o) => (o.status === "rascunho" || o.status === "enviado" || o.status === "aprovado") && (!unidade || state.leads.find((l) => l.id === o.leadId)?.unidade === unidade));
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
  const irLista = (f: Filtro) => () => { setFiltro(f); document.getElementById("a-trabalho")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const abrirTarefa = (p: Pendencia) => (p.alunoId ? abrirFicha(p.alunoId, p.tipo === "cobranca" ? "lancamentos" : undefined) : p.leadId ? irPara("orcamentos", `orcamentos:lead:${p.leadId}`) : irPara(p.modulo ?? "pendencias"));

  return (
    <div className="space-y-6">
      <CabecalhoPainel titulo="Meu dia" saudacao={`${saudacao}, ${nome}`} contexto={`${unidade ? unidade.replace("Unidade ", "") : "Empresa"} · ${dia}${caixa ? ` · caixa com ${brl(gavetaDoCaixa(state, caixa.id))}` : ""}`}>
        <AcoesRapidas perfil="atendente" grande />
      </CabecalhoPainel>

      <Secao id="a-atividades" titulo="Minhas atividades">
        <FaixaMetricas colunas="sm:grid-cols-3 lg:grid-cols-5">
          <Metrica rotulo="Retornos comerciais" valor={String(retornos)} nota={retornos ? "interessados para chamar" : "nenhum agora"} onAbrir={irLista("comercial")} rotuloAbrir="Ver a lista" />
          <Metrica rotulo="Cobranças de hoje" valor={String(cobrar.length)} nota="vencidas ou vencendo hoje" tom={cobrar.some((r) => r.vencimento < HOJE) ? "alerta" : undefined} onAbrir={() => document.getElementById("a-cobrancas")?.scrollIntoView({ behavior: "smooth" })} rotuloAbrir="Ver a lista" />
          <Metrica rotulo="Alunos para agendar" valor={String(paraAgendar.length)} nota="com aula a usar e nada marcado" onAbrir={() => document.getElementById("a-agendar")?.scrollIntoView({ behavior: "smooth" })} rotuloAbrir="Ver a lista" />
          <Metrica rotulo="Tarefas atrasadas" valor={String(atrasadas)} nota={`${minhas.length} no total`} tom={atrasadas ? "alerta" : undefined} onAbrir={irLista("atrasadas")} rotuloAbrir="Ver a lista" />
          <Metrica rotulo="Documentos pendentes" valor={String(docs)} nota="contrato, exame toxicológico" onAbrir={irLista("documentacao")} rotuloAbrir="Ver a lista" />
        </FaixaMetricas>
      </Secao>

      <div className="grid items-start gap-4 lg:grid-cols-5">
        <Secao id="a-trabalho" titulo={`Minha lista de trabalho (${lista.length})`} className="scroll-mt-20 lg:col-span-3" acao={<button type="button" className="rounded underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("pendencias")}>Abrir pendências</button>}>
          <Superficie>
            <div className="mb-2"><Chips small label="Mostrar" value={filtro} onChange={setFiltro} options={FILTROS.map((f) => ({ id: f.id, label: `${f.label} (${minhas.filter((p) => casa(f.id, p)).length})` }))} /></div>
            <ListaCurta itens={lista} inicial={5} passo={8} vazio={filtro === "todas" ? "Nenhuma tarefa para você. Bom trabalho!" : "Nada nesta lista."} render={(p) => (
              <LinhaItem key={p.id} rotulo={`${p.titulo}. Abrir`} onClick={() => abrirTarefa(p)} principal={p.titulo} secundario={`${p.alunoId ? `${nomeAluno(p.alunoId)} · ` : ""}${areaDaPendencia(p)}`} direita={<span className={`text-xs font-semibold ${p.prazo < HOJE ? "text-red-700" : p.prazo === HOJE ? "text-amber-700" : "text-slate-500"}`}>{p.prazo < HOJE ? `atrasada ${diasDe(p.prazo, HOJE)}d` : p.prazo === HOJE ? "hoje" : dm(p.prazo).slice(0, 5)}</span>} />
            )} />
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

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Secao id="a-cobrancas" titulo={`Cobranças (${cobrar.length})`} className="scroll-mt-20" acao={<button type="button" className="rounded underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("pendencias")}>Marcar como cobrado</button>}>
          <Superficie>
            <ListaCurta itens={cobrar} inicial={4} passo={6} vazio="Nenhuma parcela vencida ou vencendo hoje." render={(r) => (
              <LinhaItem key={r.id} rotulo={`${nomeAluno(r.alunoId)}, ${brl(abertoRecebivel(r))}. Abrir parcelas`} onClick={() => abrirFicha(r.alunoId, "lancamentos")} principal={nomeAluno(r.alunoId)} secundario={r.descricao} direita={<><span className="block font-semibold tabular-nums">{brl(abertoRecebivel(r))}</span><span className={`block text-[11px] font-semibold ${r.vencimento < HOJE ? "text-red-700" : "text-amber-700"}`}>{r.vencimento < HOJE ? `${diasDe(r.vencimento, HOJE)} dia(s) de atraso` : "vence hoje"}</span></>} />
            )} />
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

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Secao id="a-agendar" titulo={`Alunos para agendar (${paraAgendar.length})`} className="scroll-mt-20">
          <Superficie>
            <ListaCurta itens={paraAgendar} inicial={4} passo={6} vazio="Todos os alunos com aula a usar já têm horário." render={(a) => (
              <LinhaItem key={a.alunoId} rotulo={`${a.nome}: ${a.creditos} aula(s) a usar. Agendar`} onClick={() => abrirFicha(a.alunoId, "pratica")} principal={a.nome} secundario={`${a.creditos} aula(s) a usar`} />
            )} />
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
              <LinhaItem key={v.id} rotulo={`Compra de ${nomeAluno(v.alunoId)}. Definir o pagamento`} onClick={() => abrirFicha(v.alunoId, "lancamentos")} principal={nomeAluno(v.alunoId)} secundario={`compra ${v.id} · defina no Caixa do aluno`} direita={<span className="font-semibold tabular-nums">{brl(v.comercialCents + v.taxasCents)}</span>} />
            )} />
          </Superficie>
        </Secao>
      </div>

      <Secao id="a-meta" titulo="Minha meta do mês"><Superficie><MinhaMeta funcionarioId={u.id} /></Superficie></Secao>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Secao id="a-resultados" titulo="Meus resultados no mês">
          <Superficie>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
              <div><dt className="text-xs text-slate-500">Vendas</dt><dd className="text-lg font-semibold tabular-nums">{meu?.vendas ?? 0}</dd></div>
              <div><dt className="text-xs text-slate-500">Vendido</dt><dd className="text-lg font-semibold tabular-nums">{brl(meu?.comercialCents ?? 0)}</dd></div>
              <div><dt className="text-xs text-slate-500">Conversão</dt><dd className="text-lg font-semibold tabular-nums">{pctTxt(meu?.conversaoPct ?? null)}</dd></div>
              <div><dt className="text-xs text-slate-500">Minha comissão</dt><dd className="text-lg font-semibold tabular-nums">{comissao ? brl(comissao.comissaoCents) : "—"}</dd></div>
            </dl>
            {meta && (
              <div className="mt-3 border-t border-slate-100 pt-3"><p className="mb-1 flex justify-between text-xs text-slate-600"><span>Meta da unidade no mês</span><span className="tabular-nums">{pctTxt(meta.pct)} de {brl(meta.metaCents)}</span></p><Barra pct={meta.pct} rotulo="Meta da unidade no mês" tom={meta.pct >= 100 ? "ok" : "marca"} /></div>
            )}
            <p className="mt-2 text-xs text-slate-500">A comissão é calculada sobre o dinheiro já confirmado; o pagamento da comissão ainda não é registrado no sistema. Só você vê este quadro.</p>
          </Superficie>
        </Secao>
        <Secao id="a-caixa" titulo="Meu caixa" acao={<button type="button" className="rounded underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => irPara("caixa")}>Abrir meu caixa</button>}>
          <Superficie>
            {!rc ? <Vazio>Você ainda não tem um caixa cadastrado. Peça ao gestor.</Vazio> : (
              <>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
                  <div><dt className="text-xs text-slate-500">Dinheiro</dt><dd className="font-semibold tabular-nums">{brl(rc.dinheiroCents)}</dd></div>
                  <div><dt className="text-xs text-slate-500">Pix</dt><dd className="font-semibold tabular-nums">{brl(rc.pixCents)}</dd></div>
                  <div><dt className="text-xs text-slate-500">Cartão</dt><dd className="font-semibold tabular-nums">{brl(rc.cartaoCents)}</dd></div>
                  <div><dt className="text-xs text-slate-500">Despesas pagas</dt><dd className="font-semibold tabular-nums">{brl(rc.despesasCents)}</dd></div>
                  <div><dt className="text-xs text-slate-500">Sangrias</dt><dd className="font-semibold tabular-nums">{brl(state.fin.fechamentos.filter((f) => f.contaId === caixa!.id && f.data === HOJE && f.sangria).reduce((a, f) => a + f.valorEnvelopeCents, 0))}</dd></div>
                  <div><dt className="text-xs text-slate-500">Dinheiro na gaveta</dt><dd className="font-semibold tabular-nums text-slate-900">{brl(gavetaDoCaixa(state, caixa!.id))}</dd></div>
                </dl>
                <p className="mt-2 text-xs text-slate-500">Pix e cartão não entram no dinheiro da gaveta.</p>
              </>
            )}
          </Superficie>
        </Secao>
      </div>
    </div>
  );
}
