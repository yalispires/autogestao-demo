// Central de pendências: automáticas (calculadas do estado, somem quando resolvidas) + manuais (ciclo completo:
// aberta → em andamento → concluída, com transferência e cancelamento justificado). Uma pendência não some sem resolução, cancelamento justificado ou transferência.
import { addDays } from "../lib/money";
import { abertoRecebivel, gavetaDoCaixa, pendenteDe, TOLERANCIA_ATRASO_DIAS, creditosDescobertos } from "./finance";
import { envelopesPendentes } from "./conferencia";
import { regrasComerciais } from "./propostas";
import type { HistoricoPend, PendenciaManual, PrioridadePend, Resultado, State, Tratativa } from "./types";

/** Uma parcela vencida que gerou a pendência de cobrança (mostrada na própria pendência, para conferir). */
export interface ParcelaVencida { id: string; descricao: string; valorCents: number; vencimento: string; diasAtraso: number }
export type TipoPend = "conferencia" | "lead" | "cobranca" | "confirma" | "contrato" | "resultado" | "novatentativa" | "orc" | "caixa" | "tox";

export interface Pendencia {
  id: string; origem: "auto" | "manual"; titulo: string; descricao?: string; alunoId?: string; unidade: string;
  responsavelId: string; prazo: string; prioridade: PrioridadePend; status: "aberta" | "em_andamento";
  modulo?: string; // tela onde se resolve (ausente quando se resolve na própria pendência)
  tipo?: TipoPend; leadId?: string; parcelas?: ParcelaVencida[];
  /** Muda quando a situação muda (ex.: surgiu outra parcela vencida): uma tratativa antiga deixa de valer. */
  assinatura?: string;
  historico: HistoricoPend[];
}

const ok = (state: State, id?: string): Resultado => ({ ok: true, state, id });
const erro = (e: string): Resultado => ({ ok: false, erro: e });
const ativo = (s: State, id?: string) => s.funcionarios.find((f) => f.id === id && f.ativo);
const gerenteAtivo = (s: State) => s.funcionarios.find((f) => f.ativo && f.cargo === "gerente") ?? s.funcionarios.find((f) => f.ativo && f.cargo === "gestor")!;
const ordemPrio: Record<PrioridadePend, number> = { alta: 0, media: 1, baixa: 2 };
const diasEntre = (de: string, ate: string) => Math.round((Date.UTC(+ate.slice(0, 4), +ate.slice(5, 7) - 1, +ate.slice(8, 10)) - Date.UTC(+de.slice(0, 4), +de.slice(5, 7) - 1, +de.slice(8, 10))) / 86400000);

/** Pendências calculadas do estado atual. */
export function pendenciasAutomaticas(s: State, hoje: string): Pendencia[] {
  const r: Pendencia[] = [];
  const resp = (id?: string) => (ativo(s, id) ? id! : gerenteAtivo(s).id);
  const add = (p: Omit<Pendencia, "origem" | "status" | "historico">) => r.push({ ...p, origem: "auto", status: "aberta", historico: [] });

  for (const l of s.leads) {
    if (l.etapa === "convertido" || l.etapa === "perdido" || l.semAcompanhamento || !l.proximoContato || l.proximoContato > addDays(hoje, 1)) continue;
    if (s.orcamentos.some((o) => o.leadId === l.id && o.status === "aprovado")) continue; // aí a tarefa é converter em venda (abaixo)
    add({ id: `auto:lead:${l.id}`, titulo: `Retornar contato: ${l.nome}`, descricao: `${l.proximaAcao ? `${l.proximaAcao} · ` : ""}${l.origem} · categoria ${l.categoria}`, unidade: l.unidade, responsavelId: resp(l.acompanhaPorId ?? l.responsavelId), prazo: l.proximoContato, prioridade: l.proximoContato <= hoje ? "alta" : "media", tipo: "lead", leadId: l.id });
  }
  const porAluno = new Map<string, typeof s.fin.recebiveis>();
  for (const x of s.fin.recebiveis) if (!x.substituidoPor && abertoRecebivel(x) - pendenteDe(s, x.id) > 0 && x.vencimento < hoje) porAluno.set(x.alunoId, [...(porAluno.get(x.alunoId) ?? []), x]);
  for (const [alunoId, lista] of porAluno) {
    const velha = lista.map((x) => x.vencimento).sort()[0];
    const venda = s.vendas.find((v) => v.id === lista[0].vendaId);
    const parcelas = [...lista].sort((a, b) => a.vencimento.localeCompare(b.vencimento)).map((x) => ({ id: x.id, descricao: x.descricao, valorCents: abertoRecebivel(x) - pendenteDe(s, x.id), vencimento: x.vencimento, diasAtraso: diasEntre(x.vencimento, hoje) }));
    add({ id: `auto:cobranca:${alunoId}`, titulo: lista.length === 1 ? "Cobrar 1 parcela vencida" : `Cobrar ${lista.length} parcelas vencidas`, alunoId, unidade: lista[0].unidade, responsavelId: resp(venda?.caixaId), prazo: velha, prioridade: addDays(velha, TOLERANCIA_ATRASO_DIAS) < hoje ? "alta" : "media", tipo: "cobranca", parcelas, assinatura: parcelas.map((x) => x.id).join(",") });
  }
  for (const m of s.fin.movimentos) {
    if (m.confirmado || m.rejeitado || m.tipo !== "entrada") continue;
    const rb = s.fin.recebiveis.find((x) => x.id === m.recebivelId);
    add({ id: `auto:confirma:${m.id}`, titulo: "Confirmar recebimento", descricao: `${m.descricao}`, alunoId: rb?.alunoId, unidade: m.unidade, responsavelId: gerenteAtivo(s).id, prazo: addDays(m.data, 1), prioridade: "media", modulo: "caixa" });
  }
  for (const c of s.fin.contratos) {
    if (c.assinatura === "assinado") continue;
    const m = s.matriculas.find((x) => x.id === c.matriculaId);
    const venda = s.vendas.find((v) => v.id === m?.vendaId);
    add({ id: `auto:contrato:${c.id}`, titulo: c.assinatura === "rascunho" ? "Enviar contrato para assinatura" : "Contrato aguardando assinatura", alunoId: c.alunoId, unidade: venda?.unidade ?? "Empresa", responsavelId: resp(venda?.operadorId), prazo: addDays(c.inicio, 7), prioridade: "media", modulo: "contratos" });
  }
  for (const e of s.agenda.exames) {
    const aluno = s.alunos.find((a) => a.id === e.alunoId);
    if (e.status === "marcado" && e.data < hoje) add({ id: `auto:resultado:${e.id}`, titulo: "Lançar resultado do exame", descricao: `${e.tipo} de ${e.data}`, alunoId: e.alunoId, unidade: aluno?.unidade ?? "Empresa", responsavelId: resp(e.criadoPorId), prazo: e.data, prioridade: "alta", modulo: "exames" });
    if (e.novaTentativaPendente && !s.agenda.exames.some((x) => x.alunoId === e.alunoId && x.tipo === e.tipo && x.id !== e.id && x.data > e.data && x.status !== "desmarcado")) {
      add({ id: `auto:novatentativa:${e.id}`, titulo: `Marcar nova tentativa (${e.tipo})`, descricao: `Resultado anterior: ${e.status}`, alunoId: e.alunoId, unidade: aluno?.unidade ?? "Empresa", responsavelId: resp(e.criadoPorId), prazo: addDays(e.data, 7), prioridade: "media", modulo: "exames" });
    }
  }
  for (const o of s.orcamentos) {
    const v = o.versoes[o.versoes.length - 1];
    const aprovado = o.status === "aprovado";
    if (!aprovado && ((o.status !== "enviado" && o.status !== "negociacao") || v.validade > addDays(hoje, regrasComerciais(s).alertaVencimentoDias))) continue;
    const l = s.leads.find((x) => x.id === o.leadId);
    if (l?.etapa === "convertido" || l?.etapa === "perdido") continue;
    add({ id: `auto:orc:${o.id}`, titulo: aprovado ? `Converter em venda o orçamento ${o.id}` : `Orçamento ${o.id} perto de vencer`, descricao: l?.nome, unidade: l?.unidade ?? "Empresa", responsavelId: resp(l?.acompanhaPorId ?? o.responsavelId), prazo: aprovado ? o.atualizadoEm ?? hoje : v.validade, prioridade: aprovado || v.validade < hoje ? "alta" : "media", modulo: "orcamentos", leadId: o.leadId });
  }
  for (const c of s.fin.contas) {
    if (c.tipo !== "caixa" || gavetaDoCaixa(s, c.id) <= 0) continue;
    add({ id: `auto:caixa:${c.id}`, titulo: "Fazer a sangria do dia", descricao: c.nome, unidade: c.unidade ?? "Empresa", responsavelId: resp(c.donoId), prazo: hoje, prioridade: "baixa", modulo: "caixa" });
  }
  const porCaixa = new Map<string, string[]>();
  for (const e of envelopesPendentes(s, { hoje, dias: 30 })) if (!e.emAndamento) porCaixa.set(e.contaId, [...(porCaixa.get(e.contaId) ?? []), e.data]);
  for (const [contaId, datas] of porCaixa) {
    const c = s.fin.contas.find((x) => x.id === contaId)!;
    const dono = s.funcionarios.find((f) => f.id === c.donoId)?.nome ?? c.nome;
    const gestor = s.funcionarios.find((f) => f.ativo && f.cargo === "gestor") ?? gerenteAtivo(s);
    add({ id: `auto:conferencia:${contaId}`, titulo: `Conferir ${datas.length === 1 ? "o envelope" : `${datas.length} envelopes`} de ${dono}`, descricao: datas.slice(0, 4).map((d) => d.slice(8, 10) + "/" + d.slice(5, 7)).join(", ") + (datas.length > 4 ? " …" : ""), unidade: c.unidade ?? "Empresa", responsavelId: gestor.id, prazo: addDays(datas[0], 1), prioridade: addDays(datas[0], 3) < hoje ? "alta" : "media", modulo: "conferencia" });
  }
  // estorno ou renegociação pode deixar aulas usadas ou marcadas sem pagamento que as cubra: ninguém é desmarcado sozinho
  for (const x of creditosDescobertos(s)) {
    const a = s.alunos.find((y) => y.id === x.alunoId);
    add({ id: `auto:creditos:${x.alunoId}:${x.vendaId}:${x.categoria}:${x.cambio ?? ""}`, titulo: "Conferir aulas sem pagamento que as cubra", descricao: `${x.excesso} aula(s) usada(s) ou marcada(s) acima do liberado`, alunoId: x.alunoId, unidade: a?.unidade ?? "Empresa", responsavelId: gerenteAtivo(s).id, prazo: hoje, prioridade: "alta", modulo: "alunos" });
  }
  for (const a of s.alunos) {
    if (!a.toxicologicoVenc || a.toxicologicoVenc > addDays(hoje, 60)) continue;
    add({ id: `auto:tox:${a.id}`, titulo: "Toxicológico perto de vencer", alunoId: a.id, unidade: a.unidade, responsavelId: gerenteAtivo(s).id, prazo: a.toxicologicoVenc, prioridade: a.toxicologicoVenc < hoje ? "alta" : "media", modulo: "alunos" });
  }
  return r.map((p) => ({ ...p, tipo: p.tipo ?? (p.id.split(":")[1] as TipoPend) }));
}

/** A tratativa só vale enquanto a data não chegou e a situação é a mesma de quando foi registrada. */
export const tratativaAtiva = (s: State, p: { id: string; assinatura?: string }, hoje: string): Tratativa | undefined =>
  (s.tratativas ?? []).find((t) => t.chave === p.id && t.ate > hoje && (t.assinatura ?? "") === (p.assinatura ?? ""));

/** Pendências automáticas em espera (já cobradas/avisadas), com a tratativa que as colocou lá. */
export function pendenciasAguardando(s: State, hoje: string): { pendencia: Pendencia; tratativa: Tratativa }[] {
  return pendenciasAutomaticas(s, hoje).flatMap((p) => { const t = tratativaAtiva(s, p, hoje); return t ? [{ pendencia: p, tratativa: t }] : []; });
}

/** "Já cobrei / já avisei": a pendência sai da fila e volta na data combinada (ou antes, se a situação piorar). */
export function aguardarRetorno(s: State, p: { id: string; assinatura?: string }, o: { hoje: string; usuarioId: string; dias: number; texto?: string }): Resultado {
  if (!ativo(s, o.usuarioId)) return erro("Usuário inválido.");
  if (!Number.isInteger(o.dias) || o.dias < 1 || o.dias > 30) return erro("Escolha de 1 a 30 dias para aguardar o retorno.");
  if (!pendenciasAutomaticas(s, o.hoje).some((x) => x.id === p.id)) return erro("Esta pendência já foi resolvida.");
  const t: Tratativa = { chave: p.id, assinatura: p.assinatura, ate: addDays(o.hoje, o.dias), em: o.hoje, porId: o.usuarioId, texto: o.texto?.trim() || "Contato feito; aguardando retorno" };
  return ok({ ...s, tratativas: [...(s.tratativas ?? []).filter((x) => x.chave !== p.id), t] });
}

/** Tira a pendência da espera e devolve à fila. */
export function retomarPendencia(s: State, id: string): Resultado {
  if (!(s.tratativas ?? []).some((t) => t.chave === id)) return erro("Esta pendência não estava aguardando retorno.");
  return ok({ ...s, tratativas: (s.tratativas ?? []).filter((t) => t.chave !== id) });
}

/** Lead: registra que o contato foi feito e agenda o próximo (a pendência sai da fila até lá). */
export function registrarContatoLead(s: State, leadId: string, o: { hoje: string; usuarioId: string; dias: number; texto?: string }): Resultado {
  const l = s.leads.find((x) => x.id === leadId);
  if (!l) return erro("Interessado não encontrado.");
  if (l.etapa === "convertido" || l.etapa === "perdido") return erro("Este interessado já foi encerrado.");
  if (!ativo(s, o.usuarioId)) return erro("Usuário inválido.");
  if (!Number.isInteger(o.dias) || o.dias < 2 || o.dias > 60) return erro("O próximo contato deve ser daqui a 2 a 60 dias.");
  const proximo = addDays(o.hoje, o.dias);
  const nota = o.texto?.trim();
  return ok({ ...s, leads: s.leads.map((x) => x.id === leadId ? { ...x, proximoContato: proximo, historico: [...x.historico, { em: o.hoje, porId: o.usuarioId, tipo: "contato" as const, texto: `Contato feito${nota ? `: ${nota}` : ""}. Próximo contato em ${proximo.split("-").reverse().join("/")}` }] } : x) });
}

const deManual = (p: PendenciaManual): Pendencia | null =>
  p.status === "aberta" || p.status === "em_andamento" ? { id: p.id, origem: "manual", titulo: p.titulo, descricao: p.descricao, alunoId: p.alunoId, unidade: p.unidade, responsavelId: p.responsavelId, prazo: p.prazo, prioridade: p.prioridade, status: p.status, historico: p.historico } : null;

export function todasPendencias(s: State, hoje: string): Pendencia[] {
  const manuais = s.pendencias.map(deManual).filter((p): p is Pendencia => !!p);
  return [...pendenciasAutomaticas(s, hoje).filter((p) => !tratativaAtiva(s, p, hoje)), ...manuais].sort((a, b) => ordemPrio[a.prioridade] - ordemPrio[b.prioridade] || a.prazo.localeCompare(b.prazo));
}

export function criarPendencia(s: State, d: { titulo: string; descricao?: string; alunoId?: string; unidade: string; responsavelId: string; prazo: string; prioridade: PrioridadePend; hoje: string; usuarioId: string }): Resultado {
  if (d.titulo.trim().length < 3) return erro("Descreva a pendência.");
  if (!ativo(s, d.responsavelId)) return erro("Escolha um responsável ativo.");
  if (!ativo(s, d.usuarioId)) return erro("Usuário inválido.");
  if (d.prazo < d.hoje) return erro("O prazo não pode estar no passado.");
  const id = `PD${s.seq + 1}`;
  const p: PendenciaManual = { id, titulo: d.titulo.trim(), descricao: d.descricao, alunoId: d.alunoId, unidade: d.unidade, responsavelId: d.responsavelId, prazo: d.prazo, prioridade: d.prioridade, status: "aberta", historico: [{ em: d.hoje, porId: d.usuarioId, texto: "Criada" }] };
  return ok({ ...s, seq: s.seq + 1, pendencias: [...s.pendencias, p] }, id);
}

function mudar(s: State, id: string, fn: (p: PendenciaManual) => PendenciaManual | string): Resultado {
  const p = s.pendencias.find((x) => x.id === id);
  if (!p) return erro("Pendência manual não encontrada (as automáticas somem quando o motivo é resolvido).");
  if (p.status === "concluida" || p.status === "cancelada") return erro("Esta pendência já foi encerrada.");
  const n = fn(p);
  if (typeof n === "string") return erro(n);
  return ok({ ...s, pendencias: s.pendencias.map((x) => x.id === id ? n : x) });
}
const log = (p: PendenciaManual, em: string, porId: string, texto: string): HistoricoPend[] => [...p.historico, { em, porId, texto }];

export const iniciarPendencia = (s: State, id: string, o: { hoje: string; usuarioId: string }) =>
  mudar(s, id, (p) => ({ ...p, status: "em_andamento", historico: log(p, o.hoje, o.usuarioId, "Em andamento") }));
export const concluirPendencia = (s: State, id: string, o: { hoje: string; usuarioId: string; nota?: string }) =>
  mudar(s, id, (p) => ({ ...p, status: "concluida", historico: log(p, o.hoje, o.usuarioId, `Concluída${o.nota ? `: ${o.nota}` : ""}`) }));
export const cancelarPendencia = (s: State, id: string, o: { hoje: string; usuarioId: string; justificativa: string }) =>
  mudar(s, id, (p) => (o.justificativa.trim().length < 5 ? "Cancelar exige justificativa." : { ...p, status: "cancelada", historico: log(p, o.hoje, o.usuarioId, `Cancelada: ${o.justificativa.trim()}`) }));
export const transferirPendencia = (s: State, id: string, o: { paraId: string; hoje: string; usuarioId: string }) =>
  mudar(s, id, (p) => (!ativo(s, o.paraId) ? "Escolha um responsável ativo." : o.paraId === p.responsavelId ? "Já é o responsável." : { ...p, responsavelId: o.paraId, historico: log(p, o.hoje, o.usuarioId, `Transferida para ${s.funcionarios.find((f) => f.id === o.paraId)!.nome}`) }));
