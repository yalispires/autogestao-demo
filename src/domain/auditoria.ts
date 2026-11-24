// Registro geral de auditoria (Fase 6, bloco 1). Toda alteração passa pelo mesmo caminho (antes → depois); aqui
// comparamos os dois estados e anotamos o que mudou no dinheiro e nos contratos: quem fez, quando, o quê, antes e depois.
// Assim nenhuma função precisa lembrar de "registrar" — e nada escapa. O registro só cresce (nunca é editado).
import type { AreaAuditoria, RegistroAuditoria, State } from "./types";
export type { AreaAuditoria, RegistroAuditoria };

const brl = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const porId = <T extends { id: string }>(l: T[] | undefined) => new Map((l ?? []).map((x) => [x.id, x]));
type Novo = Omit<RegistroAuditoria, "id" | "em" | "porId">;

/** Compara o estado antes e depois de uma operação e devolve o que mudou (área financeira, vendas, contratos, créditos e regras). */
export function diferencasAuditaveis(a: State, b: State): Novo[] {
  const r: Novo[] = [];
  const nomeConta = (id?: string) => b.fin.contas.find((c) => c.id === id)?.nome ?? a.fin.contas.find((c) => c.id === id)?.nome ?? "—";

  // Movimentações: criadas, confirmadas, rejeitadas
  const movA = porId(a.fin.movimentos);
  for (const m of b.fin.movimentos) {
    const x = movA.get(m.id);
    const aluno = b.fin.recebiveis.find((rb) => rb.id === m.recebivelId)?.alunoId;
    if (!x) {
      const tipo = m.tipo === "transferencia" ? "Transferência entre contas" : m.tipo === "estorno" ? "Estorno" : m.tipo === "entrada" ? (m.confirmado ? "Recebimento registrado e confirmado" : "Recebimento registrado (aguardando confirmação)") : "Pagamento / saída";
      const contas = m.tipo === "transferencia" ? `${nomeConta(m.contaOrigemId)} → ${nomeConta(m.contaDestinoId)}` : nomeConta(m.contaDestinoId ?? m.contaOrigemId);
      r.push({ area: m.tipo === "entrada" || m.tipo === "estorno" ? "recebimento" : m.tipo === "transferencia" ? "conta" : "conta_pagar", acao: tipo, refId: m.id, resumo: `${m.descricao} · ${contas}${m.meio ? ` · ${m.meio}` : ""}${m.justificativa ? ` · motivo: ${m.justificativa}` : ""}`, valorCents: m.valorCents, unidade: m.unidade, alunoId: aluno });
      continue;
    }
    if (!x.confirmado && m.confirmado) r.push({ area: "recebimento", acao: "Recebimento confirmado", refId: m.id, resumo: `${m.descricao} · ${nomeConta(m.contaDestinoId)}`, valorCents: m.valorCents, unidade: m.unidade, alunoId: aluno, antes: "aguardando confirmação", depois: "confirmado" });
    if (!x.rejeitado && m.rejeitado) r.push({ area: "recebimento", acao: "Recebimento rejeitado", refId: m.id, resumo: m.descricao, valorCents: m.valorCents, unidade: m.unidade, alunoId: aluno, antes: "aguardando confirmação", depois: "rejeitado" });
  }

  // Parcelas a receber: criadas, baixadas, renegociadas/canceladas, alteradas
  const recA = porId(a.fin.recebiveis);
  for (const p of b.fin.recebiveis) {
    const x = recA.get(p.id);
    if (!x) { r.push({ area: "parcela", acao: "Parcela criada", refId: p.id, resumo: `${p.descricao} · vence ${p.vencimento.split("-").reverse().join("/")}`, valorCents: p.valorCents, unidade: p.unidade, alunoId: p.alunoId }); continue; }
    if (p.pagoCents !== x.pagoCents) r.push({ area: "parcela", acao: p.pagoCents > x.pagoCents ? "Parcela baixada" : "Baixa de parcela desfeita", refId: p.id, resumo: p.descricao, valorCents: Math.abs(p.pagoCents - x.pagoCents), unidade: p.unidade, alunoId: p.alunoId, antes: `pago ${brl(x.pagoCents)}`, depois: `pago ${brl(p.pagoCents)}` });
    if (!x.substituidoPor && p.substituidoPor) r.push({ area: "parcela", acao: "Parcela renegociada", refId: p.id, resumo: `${p.descricao} substituída pelo acordo ${p.substituidoPor}`, valorCents: p.valorCents - p.pagoCents, unidade: p.unidade, alunoId: p.alunoId });
    else if (!x.cancelado && p.cancelado) r.push({ area: "parcela", acao: "Parcela cancelada", refId: p.id, resumo: p.descricao, valorCents: p.valorCents - p.pagoCents, unidade: p.unidade, alunoId: p.alunoId });
    if (p.valorCents !== x.valorCents || p.vencimento !== x.vencimento) r.push({ area: "parcela", acao: "Parcela alterada", refId: p.id, resumo: p.descricao, unidade: p.unidade, alunoId: p.alunoId, antes: `${brl(x.valorCents)} · ${x.vencimento}`, depois: `${brl(p.valorCents)} · ${p.vencimento}` });
  }

  // Contas a pagar
  const cpA = porId(a.fin.contasPagar);
  for (const c of b.fin.contasPagar) {
    const x = cpA.get(c.id);
    if (!x) { r.push({ area: "conta_pagar", acao: "Conta a pagar lançada", refId: c.id, resumo: `${c.descricao} · ${c.fornecedor} · ${c.categoria} · vence ${c.vencimento.split("-").reverse().join("/")}`, valorCents: c.valorCents, unidade: c.unidade }); continue; }
    if (c.pagoCents !== x.pagoCents) r.push({ area: "conta_pagar", acao: "Conta paga", refId: c.id, resumo: `${c.descricao} · ${c.fornecedor}`, valorCents: c.pagoCents - x.pagoCents, unidade: c.unidade, antes: `pago ${brl(x.pagoCents)}`, depois: `pago ${brl(c.pagoCents)}` });
    if (!x.cancelada && c.cancelada) r.push({ area: "conta_pagar", acao: "Conta a pagar cancelada", refId: c.id, resumo: `${c.descricao} · ${c.fornecedor}`, valorCents: c.valorCents, unidade: c.unidade });
    if (c.valorCents !== x.valorCents || c.vencimento !== x.vencimento) r.push({ area: "conta_pagar", acao: "Conta a pagar alterada", refId: c.id, resumo: c.descricao, unidade: c.unidade, antes: `${brl(x.valorCents)} · ${x.vencimento}`, depois: `${brl(c.valorCents)} · ${c.vencimento}` });
  }

  // Repasses (taxas do Detran)
  const repA = porId(a.fin.repasses);
  for (const p of b.fin.repasses) {
    const x = repA.get(p.id);
    if (x && !x.pago && p.pago) r.push({ area: "repasse", acao: "Taxa repassada ao Detran", refId: p.id, resumo: `Venda ${p.vendaId} · ${nomeConta(p.contaPagamentoId)}`, valorCents: p.valorCents, unidade: p.unidade });
  }

  // Fechamento de caixa e envelopes
  const fA = porId(a.fin.fechamentos);
  for (const f of b.fin.fechamentos) {
    const x = fA.get(f.id);
    if (!x) { r.push({ area: "caixa", acao: "Caixa fechado", refId: f.id, resumo: `${nomeConta(f.contaId)} · esperado ${brl(f.esperadoCents)} · contado ${brl(f.contadoCents)}${f.diferencaCents ? ` · diferença ${brl(f.diferencaCents)}` : ""}${f.justificativa ? ` · ${f.justificativa}` : ""}`, valorCents: f.valorEnvelopeCents }); continue; }
    if (x.status !== f.status) r.push({ area: "caixa", acao: f.status === "no_cofre" ? "Envelope entregue no cofre" : f.status === "depositado" ? "Envelope depositado no banco" : "Envelope alterado", refId: f.id, resumo: nomeConta(f.contaId), valorCents: f.valorEnvelopeCents, antes: x.status, depois: f.status });
  }

  // Abertura e reabertura de caixa
  const abA = porId(a.fin.aberturas);
  for (const x of b.fin.aberturas ?? []) {
    if (abA.has(x.id)) continue;
    r.push({ area: "caixa", acao: x.reabertura ? "Caixa reaberto" : "Caixa aberto", refId: x.id, resumo: `${nomeConta(x.contaId)} · esperado ${brl(x.esperadoCents)} · contado ${brl(x.informadoCents)}${x.diferencaCents ? ` · diferença ${brl(x.diferencaCents)}` : ""}${x.justificativa ? ` · ${x.justificativa}` : ""}`, valorCents: x.informadoCents });
  }

  // Despesas recorrentes (modelo da série)
  const rcA = porId(a.fin.recorrencias);
  for (const x of b.fin.recorrencias ?? []) {
    const y = rcA.get(x.id);
    if (!y) { r.push({ area: "conta_pagar", acao: "Despesa recorrente criada", refId: x.id, resumo: `${x.descricao} · ${x.fornecedor} · ${x.frequencia} desde ${x.inicio.split("-").reverse().join("/")}`, valorCents: x.valorCents, unidade: x.unidade }); continue; }
    if (JSON.stringify(y) !== JSON.stringify(x)) r.push({ area: "conta_pagar", acao: x.ativa ? "Despesa recorrente alterada" : "Despesa recorrente encerrada", refId: x.id, resumo: x.descricao, unidade: x.unidade, antes: `${brl(y.valorCents)}${y.fim ? ` · até ${y.fim}` : ""}`, depois: `${brl(x.valorCents)}${x.fim ? ` · até ${x.fim}` : ""}` });
  }

  // Contas financeiras
  const cA = porId(a.fin.contas);
  for (const c of b.fin.contas) {
    const x = cA.get(c.id);
    if (!x) r.push({ area: "conta", acao: "Conta financeira criada", refId: c.id, resumo: `${c.nome} (${c.tipo})`, valorCents: c.saldoInicialCents, unidade: c.unidade });
    else if (x.saldoInicialCents !== c.saldoInicialCents) r.push({ area: "conta", acao: "Saldo inicial alterado", refId: c.id, resumo: c.nome, unidade: c.unidade, antes: brl(x.saldoInicialCents), depois: brl(c.saldoInicialCents) });
    else if ((x.ativa !== false) !== (c.ativa !== false) || x.nome !== c.nome) r.push({ area: "conta", acao: c.ativa === false ? "Conta financeira desativada" : (x.ativa === false ? "Conta financeira reativada" : "Conta financeira renomeada"), refId: c.id, resumo: c.nome, unidade: c.unidade, antes: x.nome, depois: c.nome });
  }

  // Vendas: novas, autoria e forma de pagamento
  const vA = porId(a.vendas);
  const nomeF = (id: string) => b.funcionarios.find((f) => f.id === id)?.nome ?? id;
  for (const v of b.vendas) {
    const x = vA.get(v.id);
    if (!x) { r.push({ area: "venda", acao: v.tipo === "matricula_completa" ? "Matrícula vendida" : "Venda rápida", refId: v.id, resumo: `Negociador: ${nomeF(v.negociadorId)}${v.taxasCents ? ` · taxas a repassar ${brl(v.taxasCents)}` : ""}${v.descontoCents ? ` · desconto ${brl(v.descontoCents)}` : ""}`, valorCents: v.comercialCents, unidade: v.unidade, alunoId: v.alunoId }); continue; }
    if (x.negociadorId !== v.negociadorId) r.push({ area: "venda", acao: "Autoria da venda alterada", refId: v.id, resumo: v.autoria.at(-1)?.justificativa ?? "", unidade: v.unidade, alunoId: v.alunoId, antes: nomeF(x.negociadorId), depois: nomeF(v.negociadorId) });
    if (JSON.stringify(x.pagamento) !== JSON.stringify(v.pagamento)) r.push({ area: "venda", acao: "Forma de pagamento definida", refId: v.id, resumo: v.pagamento ? `Entrada ${brl(v.pagamento.entradaCents)} (${v.pagamento.entradaForma}) + ${v.pagamento.parcelas}x ${v.pagamento.restanteForma}` : "Pagamento removido", unidade: v.unidade, alunoId: v.alunoId });
  }

  // Contratos: prorrogação e assinatura
  const ctA = porId(a.fin.contratos);
  for (const c of b.fin.contratos) {
    const x = ctA.get(c.id);
    if (!x) continue;
    if (c.prorrogacoes.length > x.prorrogacoes.length) { const p = c.prorrogacoes.at(-1)!; r.push({ area: "contrato", acao: "Contrato prorrogado", refId: c.id, resumo: `${p.meses} mês(es) · ${p.tipo}`, valorCents: p.valorCents, alunoId: c.alunoId, antes: `fim ${x.fim}`, depois: `fim ${c.fim}` }); }
    if (x.assinatura !== c.assinatura) r.push({ area: "contrato", acao: "Assinatura do contrato", refId: c.id, resumo: c.pacote, alunoId: c.alunoId, antes: x.assinatura, depois: c.assinatura });
  }

  // Créditos removidos / devolvidos
  const crA = porId(a.fin.creditosRemovidos);
  for (const c of b.fin.creditosRemovidos ?? []) {
    const x = crA.get(c.id);
    if (!x) r.push({ area: "credito", acao: "Crédito removido do aluno", refId: c.id, resumo: `${c.qtd} ${c.servico.replace("_", " ")}${c.categoria ? ` (${c.categoria})` : ""} · ${c.motivo}`, alunoId: c.alunoId });
    else if (!x.devolvido && c.devolvido) r.push({ area: "credito", acao: "Crédito devolvido ao aluno", refId: c.id, resumo: `${c.qtd} ${c.servico.replace("_", " ")}`, alunoId: c.alunoId });
  }

  // Conferência do envelope do dia
  const cfA = new Set((a.conferencias ?? []).map((c) => c.id));
  for (const c of b.conferencias ?? []) {
    if (cfA.has(c.id)) continue;
    r.push({ area: "caixa", acao: c.diferencaCents === 0 ? "Envelope conferido" : "Envelope conferido com diferença", refId: c.id, resumo: `${c.data.split("-").reverse().join("/")}${c.observacao ? ` · ${c.observacao}` : ""}`, valorCents: Math.abs(c.diferencaCents) });
  }

  // Regras da empresa
  if (b.config.alteracoes.length > a.config.alteracoes.length) { const al = b.config.alteracoes.at(-1)!; r.push({ area: "regras", acao: al.texto.startsWith("Permissão") || al.texto.startsWith("Unidades de") ? "Permissões alteradas" : "Regras alteradas", refId: "config", resumo: al.texto }); }
  return r;
}

/** Acrescenta ao estado novo o que a operação mudou. Usado pelo caminho único de gravação. */
export function auditar(antes: State, depois: State, o: { porId: string; em: string }): State {
  const novos = diferencasAuditaveis(antes, depois);
  if (novos.length === 0) return depois;
  const base = depois.auditoria ?? [];
  const regs = novos.map((n, i) => ({ ...n, id: `AUD${base.length + i + 1}`, em: o.em, porId: o.porId }));
  return { ...depois, auditoria: [...base, ...regs] };
}

/** Registro avulso (ex.: importação de backup), que não vem de uma operação comparável. */
export function registrarAuditoria(s: State, n: Novo, o: { porId: string; em: string }): State {
  const base = s.auditoria ?? [];
  return { ...s, auditoria: [...base, { ...n, id: `AUD${base.length + 1}`, em: o.em, porId: o.porId }] };
}

export const NOME_AREA: Record<AreaAuditoria, string> = { recebimento: "Recebimentos", parcela: "Parcelas", conta_pagar: "Contas a pagar", caixa: "Caixa e envelopes", repasse: "Taxas a repassar", conta: "Contas financeiras", venda: "Vendas", contrato: "Contratos", credito: "Créditos", regras: "Regras", dados: "Dados" };
