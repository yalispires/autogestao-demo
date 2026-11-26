// Salários e pagamento do mês: salário base + comissão calculada + prêmio da meta, com baixa em um passo. O pagamento vira
// saída de caixa nas categorias "Salários" e "Comissões" (entra no financeiro, relatórios e fluxo de caixa).
import { addDays } from "../lib/money";
import { calcularComissoes } from "./comissoes";
import { novoMov, saldoConta } from "./finance";
import { progressoPessoal } from "./metas";
import { temPermissao } from "./permissoes";
import type { Funcionario, PagamentoFolha, Resultado, Salario, State } from "./types";

export const salarioDe = (s: State, funcionarioId: string): Salario | undefined => (s.salarios ?? []).find((x) => x.funcionarioId === funcionarioId);
export const pagamentoDe = (s: State, funcionarioId: string, mes: string): PagamentoFolha | undefined => (s.pagamentosFolha ?? []).find((p) => p.funcionarioId === funcionarioId && p.mes === mes);
const semPermissao = (s: State, id: string) => (temPermissao(s, id, "folha") ? null : "Sem permissão para salários e pagamentos (por padrão, só o gestor).");

export function definirSalario(s: State, d: { funcionarioId: string; baseCents: number; usuarioId: string; hoje: string }): Resultado {
  const p = semPermissao(s, d.usuarioId); if (p) return { ok: false, erro: p };
  const f = s.funcionarios.find((x) => x.id === d.funcionarioId && x.ativo);
  if (!f) return { ok: false, erro: "Funcionário não encontrado ou inativo." };
  if (!Number.isInteger(d.baseCents) || d.baseCents < 0) return { ok: false, erro: "Informe um salário válido (zero remove o salário)." };
  const resto = (s.salarios ?? []).filter((x) => x.funcionarioId !== d.funcionarioId);
  return { ok: true, state: { ...s, salarios: d.baseCents > 0 ? [...resto, { funcionarioId: d.funcionarioId, baseCents: d.baseCents, atualizadoEm: d.hoje, porId: d.usuarioId }] : resto, config: { ...s.config, alteracoes: [...s.config.alteracoes, { em: d.hoje, porId: d.usuarioId, texto: `Salário base de ${f.nome} ${d.baseCents > 0 ? "atualizado" : "removido"}` }] } } };
}

const ultimoDia = (mes: string) => addDays(`${new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 1)).toISOString().slice(0, 7)}-01`, -1);

export interface LinhaFolha {
  funcionarioId: string; nome: string; cargo: Funcionario["cargo"]; unidade: string;
  baseCents: number; comissaoCents: number; premioCents: number; totalCents: number;
  pago?: PagamentoFolha;
  /** Comissão de venda ainda não quitada: não entra no pagamento até ser liberada. */ retidaCents: number;
  /** Há comissão liberada depois do pagamento do mês. */ complemento?: boolean;
}
/**
 * O pagamento do mês já montado. Aparece quem tem salário cadastrado ou algum valor de comissão/prêmio no mês.
 * Comissão e prêmio são calculados do que aconteceu no mês; quem já foi pago mostra os valores que foram pagos.
 */
export function folhaDoMes(s: State, o: { mes: string; unidade?: string }): LinhaFolha[] {
  const comissoes = calcularComissoes(s, { de: `${o.mes}-01`, ate: ultimoDia(o.mes) });
  return s.funcionarios.filter((f) => (!o.unidade || f.unidade === o.unidade)).flatMap((f): LinhaFolha[] => {
    const pagos = (s.pagamentosFolha ?? []).filter((p) => p.funcionarioId === f.id && p.mes === o.mes);
    const calculo = comissoes.find((c) => c.funcionarioId === f.id);
    const liberada = calculo?.liberadaCents ?? calculo?.comissaoCents ?? 0;
    const retida = Math.max(0, (calculo?.comissaoCents ?? 0) - liberada);
    const linha = { funcionarioId: f.id, nome: f.nome, cargo: f.cargo, unidade: f.unidade, retidaCents: retida };
    if (pagos.length) {
      const jaPaga = pagos.reduce((a, p) => a + p.comissaoCents, 0);
      // só instrutor tem comissão retida; o que foi liberado depois do pagamento vira complemento
      const falta = calculo?.liberadaCents !== undefined ? Math.max(0, liberada - jaPaga) : 0;
      if (falta > 0) return [{ ...linha, baseCents: 0, comissaoCents: falta, premioCents: 0, totalCents: falta, complemento: true }];
      const soma = (fn: (p: PagamentoFolha) => number) => pagos.reduce((a, p) => a + fn(p), 0);
      const pago: PagamentoFolha = { ...pagos[0], baseCents: soma((p) => p.baseCents), comissaoCents: jaPaga, premioCents: soma((p) => p.premioCents), ajusteCents: soma((p) => p.ajusteCents), totalCents: soma((p) => p.totalCents) };
      return [{ ...linha, baseCents: pago.baseCents, comissaoCents: pago.comissaoCents, premioCents: pago.premioCents, totalCents: pago.totalCents, pago }];
    }
    const base = f.ativo ? salarioDe(s, f.id)?.baseCents ?? 0 : 0;
    const premio = progressoPessoal(s, f.id, o.mes)?.premioCents ?? 0;
    if (base + liberada + premio + retida === 0) return [];
    return [{ ...linha, baseCents: base, comissaoCents: liberada, premioCents: premio, totalCents: base + liberada + premio }];
  }).sort((a, b) => Number(!!a.pago) - Number(!!b.pago) || a.nome.localeCompare(b.nome));
}

/** Dá baixa no pagamento de uma pessoa no mês. "ajuste" soma (ou desconta, se negativo) do salário; exige explicação. */
export function pagarFolha(s: State, d: { funcionarioId: string; mes: string; contaId: string; ajusteCents?: number; observacao?: string; usuarioId: string; hoje: string }): Resultado {
  const p = semPermissao(s, d.usuarioId); if (p) return { ok: false, erro: p };
  if (d.mes > d.hoje.slice(0, 7)) return { ok: false, erro: "Não dá para pagar um mês que ainda não começou." };
  const linha = folhaDoMes(s, { mes: d.mes }).find((l) => l.funcionarioId === d.funcionarioId);
  if (!linha) return { ok: false, erro: "Não há nada a pagar a essa pessoa neste mês." };
  if (linha.pago) return { ok: false, erro: "Este mês já foi pago a essa pessoa." };
  const ajuste = d.ajusteCents ?? 0;
  if (!Number.isInteger(ajuste)) return { ok: false, erro: "Ajuste inválido." };
  if (ajuste !== 0 && !d.observacao?.trim()) return { ok: false, erro: "Explique o ajuste (adiantamento, falta, hora extra...)." };
  const salarioFinal = linha.baseCents + ajuste;
  const comissaoFinal = linha.comissaoCents + linha.premioCents;
  if (salarioFinal < 0) return { ok: false, erro: "O desconto não pode ser maior que o salário base." };
  const total = salarioFinal + comissaoFinal;
  if (total <= 0) return { ok: false, erro: "O valor a pagar precisa ser maior que zero." };
  const conta = s.fin.contas.find((c) => c.id === d.contaId && c.ativa !== false);
  if (!conta) return { ok: false, erro: "Escolha a conta de onde o dinheiro vai sair." };
  if (saldoConta(s, conta.id) < total) return { ok: false, erro: "Saldo insuficiente nessa conta." };
  const competencia = d.mes.split("-").reverse().join("/");
  let st = s;
  const movimentoIds: string[] = [];
  if (salarioFinal > 0) [st] = novoMov(st, { data: d.hoje, tipo: "saida", valorCents: salarioFinal, unidade: linha.unidade, contaOrigemId: conta.id, categoria: "salarios", descricao: `Salário ${competencia} · ${linha.nome}`, usuarioId: d.usuarioId, confirmado: true });
  if (salarioFinal > 0) movimentoIds.push(st.fin.movimentos.at(-1)!.id);
  if (comissaoFinal > 0) [st] = novoMov(st, { data: d.hoje, tipo: "saida", valorCents: comissaoFinal, unidade: linha.unidade, contaOrigemId: conta.id, categoria: "comissoes", descricao: `Comissão ${competencia} · ${linha.nome}`, usuarioId: d.usuarioId, confirmado: true });
  if (comissaoFinal > 0) movimentoIds.push(st.fin.movimentos.at(-1)!.id);
  const reg: PagamentoFolha = { id: `FP${st.seq + 1}`, funcionarioId: d.funcionarioId, mes: d.mes, baseCents: linha.baseCents, comissaoCents: linha.comissaoCents, premioCents: linha.premioCents, ajusteCents: ajuste, totalCents: total, ...(d.observacao?.trim() ? { observacao: d.observacao.trim() } : {}), contaId: conta.id, data: d.hoje, porId: d.usuarioId, movimentoIds };
  return { ok: true, state: { ...st, seq: st.seq + 1, pagamentosFolha: [...(st.pagamentosFolha ?? []), reg] }, id: reg.id };
}
