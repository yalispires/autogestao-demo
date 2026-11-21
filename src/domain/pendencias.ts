// Central de pendências: automáticas (calculadas do estado, somem quando resolvidas) + manuais (ciclo completo:
// aberta → em andamento → concluída, com transferência e cancelamento justificado). Uma pendência não some sem resolução, cancelamento justificado ou transferência.
import { addDays } from "../lib/money";
import { abertoRecebivel, pendenteDe, saldoConta, TOLERANCIA_ATRASO_DIAS } from "./finance";
import type { HistoricoPend, PendenciaManual, PrioridadePend, Resultado, State } from "./types";

export interface Pendencia {
  id: string; origem: "auto" | "manual"; titulo: string; descricao?: string; alunoId?: string; unidade: string;
  responsavelId: string; prazo: string; prioridade: PrioridadePend; status: "aberta" | "em_andamento";
  modulo?: string; // tela onde se resolve
  historico: HistoricoPend[];
}

const ok = (state: State, id?: string): Resultado => ({ ok: true, state, id });
const erro = (e: string): Resultado => ({ ok: false, erro: e });
const ativo = (s: State, id?: string) => s.funcionarios.find((f) => f.id === id && f.ativo);
const gerenteAtivo = (s: State) => s.funcionarios.find((f) => f.ativo && f.cargo === "gerente") ?? s.funcionarios.find((f) => f.ativo && f.cargo === "gestor")!;
const ordemPrio: Record<PrioridadePend, number> = { alta: 0, media: 1, baixa: 2 };

/** Pendências calculadas do estado atual. */
export function pendenciasAutomaticas(s: State, hoje: string): Pendencia[] {
  const r: Pendencia[] = [];
  const resp = (id?: string) => (ativo(s, id) ? id! : gerenteAtivo(s).id);
  const add = (p: Omit<Pendencia, "origem" | "status" | "historico">) => r.push({ ...p, origem: "auto", status: "aberta", historico: [] });

  for (const l of s.leads) {
    if (l.etapa === "convertido" || l.etapa === "perdido" || !l.proximoContato || l.proximoContato > addDays(hoje, 1)) continue;
    add({ id: `auto:lead:${l.id}`, titulo: `Retornar contato: ${l.nome}`, descricao: `${l.origem} · categoria ${l.categoria}`, unidade: l.unidade, responsavelId: resp(l.responsavelId), prazo: l.proximoContato, prioridade: l.proximoContato <= hoje ? "alta" : "media", modulo: "crm" });
  }
  const porAluno = new Map<string, typeof s.fin.recebiveis>();
  for (const x of s.fin.recebiveis) if (!x.substituidoPor && abertoRecebivel(x) - pendenteDe(s, x.id) > 0 && x.vencimento < hoje) porAluno.set(x.alunoId, [...(porAluno.get(x.alunoId) ?? []), x]);
  for (const [alunoId, lista] of porAluno) {
    const velha = lista.map((x) => x.vencimento).sort()[0];
    const venda = s.vendas.find((v) => v.id === lista[0].vendaId);
    add({ id: `auto:cobranca:${alunoId}`, titulo: `Cobrar ${lista.length} parcela(s) vencida(s)`, alunoId, unidade: lista[0].unidade, responsavelId: resp(venda?.caixaId), prazo: velha, prioridade: addDays(velha, TOLERANCIA_ATRASO_DIAS) < hoje ? "alta" : "media", modulo: "alunos" });
  }
  for (const m of s.fin.movimentos) {
    if (m.confirmado || m.rejeitado || m.tipo !== "entrada") continue;
    const rb = s.fin.recebiveis.find((x) => x.id === m.recebivelId);
    add({ id: `auto:confirma:${m.id}`, titulo: "Confirmar recebimento", descricao: `${m.descricao}`, alunoId: rb?.alunoId, unidade: m.unidade, responsavelId: gerenteAtivo(s).id, prazo: addDays(m.data, 1), prioridade: "media", modulo: "financeiro" });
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
    if ((o.status !== "enviado" && o.status !== "aprovado") || v.validade > addDays(hoje, 3)) continue;
    const l = s.leads.find((x) => x.id === o.leadId);
    add({ id: `auto:orc:${o.id}`, titulo: o.status === "aprovado" ? `Concluir matrícula do orçamento ${o.id}` : `Orçamento ${o.id} perto de vencer`, descricao: l?.nome, unidade: l?.unidade ?? "Empresa", responsavelId: resp(o.responsavelId), prazo: v.validade, prioridade: v.validade < hoje ? "alta" : "media", modulo: "orcamentos" });
  }
  for (const c of s.fin.contas) {
    if (c.tipo !== "caixa" || saldoConta(s, c.id) <= 0) continue;
    if (s.fin.fechamentos.some((f) => f.contaId === c.id && f.status === "lacrado")) continue;
    add({ id: `auto:caixa:${c.id}`, titulo: "Fechar o caixa e lacrar o envelope", descricao: c.nome, unidade: c.unidade ?? "Empresa", responsavelId: resp(c.donoId), prazo: hoje, prioridade: "baixa", modulo: "caixa" });
  }
  for (const a of s.alunos) {
    if (!a.toxicologicoVenc || a.toxicologicoVenc > addDays(hoje, 60)) continue;
    add({ id: `auto:tox:${a.id}`, titulo: "Toxicológico perto de vencer", alunoId: a.id, unidade: a.unidade, responsavelId: gerenteAtivo(s).id, prazo: a.toxicologicoVenc, prioridade: a.toxicologicoVenc < hoje ? "alta" : "media", modulo: "alunos" });
  }
  return r;
}

const deManual = (p: PendenciaManual): Pendencia | null =>
  p.status === "aberta" || p.status === "em_andamento" ? { id: p.id, origem: "manual", titulo: p.titulo, descricao: p.descricao, alunoId: p.alunoId, unidade: p.unidade, responsavelId: p.responsavelId, prazo: p.prazo, prioridade: p.prioridade, status: p.status, historico: p.historico } : null;

export function todasPendencias(s: State, hoje: string): Pendencia[] {
  const manuais = s.pendencias.map(deManual).filter((p): p is Pendencia => !!p);
  return [...pendenciasAutomaticas(s, hoje), ...manuais].sort((a, b) => ordemPrio[a.prioridade] - ordemPrio[b.prioridade] || a.prazo.localeCompare(b.prazo));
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
