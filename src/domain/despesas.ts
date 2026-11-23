// Despesas do dia (saída de dinheiro do caixa) e grupos de despesa personalizáveis.
// Grupo = agrupamento para relatórios ("Gastos com pessoal"); categoria = onde o lançamento cai ("Salários").
import { CATEGORIAS_DESPESA, novoMov, saldoConta, statusCaixa } from "./finance";
import type { CategoriaDespesa, GrupoDespesa, Movimento, Resultado, State } from "./types";

const erro = (e: string): Resultado => ({ ok: false, erro: e });
const nomeBase = (id: string) => CATEGORIAS_DESPESA.find((c) => c.id === id)?.label ?? id;
const cat = (id: string, nome?: string): CategoriaDespesa => ({ id, nome: nome ?? nomeBase(id) });

/** Grupos que o sistema traz de fábrica. Cobrem todas as categorias antigas, para nada ficar sem grupo. */
export const GRUPOS_PADRAO: GrupoDespesa[] = [
  { id: "g_dia", nome: "Despesas do dia", categorias: [cat("lanche", "Lanche e café"), cat("limpeza", "Limpeza"), cat("transporte", "Transporte"), cat("outros")] },
  { id: "g_pessoal", nome: "Gastos com pessoal", categorias: [cat("salarios"), cat("encargos"), cat("comissoes")] },
  { id: "g_vendas", nome: "Gastos com vendas", categorias: [cat("marketing")] },
  { id: "g_impostos", nome: "Impostos e taxas", categorias: [cat("impostos"), cat("taxas_cartao")] },
  { id: "g_veiculos", nome: "Veículos", categorias: [cat("combustivel"), cat("manutencao"), cat("pneus"), cat("seguros")] },
  { id: "g_estrutura", nome: "Estrutura", categorias: [cat("aluguel"), cat("energia"), cat("agua"), cat("internet"), cat("sistemas"), cat("administrativas")] },
  { id: "g_compras", nome: "Compras", categorias: [cat("material"), cat("fornecedores")] },
];

export const gruposDespesa = (s: State): GrupoDespesa[] => s.config.gruposDespesa ?? GRUPOS_PADRAO;
export const categoriasDespesa = (s: State) => gruposDespesa(s).flatMap((g) => g.categorias.map((c) => ({ ...c, grupoId: g.id, grupoNome: g.nome })));
/** Nome da categoria (inclui as criadas pela empresa). Id desconhecido volta como está. */
export const nomeDaCategoria = (s: State, id: string) => categoriasDespesa(s).find((c) => c.id === id)?.nome ?? nomeBase(id);
export const grupoDaCategoria = (s: State, id: string) => categoriasDespesa(s).find((c) => c.id === id)?.grupoNome;

const usadas = (s: State) => new Set([...s.fin.contasPagar.map((c) => c.categoria), ...s.fin.movimentos.filter((m) => m.tipo === "saida" || m.tipo === "estorno").map((m) => m.categoria)]);
const norm = (t: string) => t.trim().toLocaleLowerCase("pt-BR");

/** Salva os grupos inteiros. Gerente/gestor. Categoria já usada em algum lançamento não pode sumir (renomear pode). */
export function definirGruposDespesa(s: State, grupos: GrupoDespesa[], o: { usuarioId: string; hoje: string }): Resultado {
  const u = s.funcionarios.find((f) => f.id === o.usuarioId && f.ativo);
  if (!u || (u.cargo !== "gestor" && u.cargo !== "gerente")) return erro("Só gerente ou gestor altera os grupos de despesa.");
  if (grupos.length === 0) return erro("Mantenha pelo menos um grupo.");
  const nomesGrupo = new Set<string>(), nomesCat = new Set<string>(), ids = new Set<string>();
  for (const g of grupos) {
    if (!g.nome.trim()) return erro("Todo grupo precisa de um nome.");
    if (nomesGrupo.has(norm(g.nome))) return erro(`Já existe um grupo chamado "${g.nome.trim()}".`);
    nomesGrupo.add(norm(g.nome));
    for (const c of g.categorias) {
      if (!c.nome.trim()) return erro(`Há uma categoria sem nome em "${g.nome}".`);
      if (ids.has(c.id)) return erro("Categoria repetida.");
      if (nomesCat.has(norm(c.nome))) return erro(`Já existe a categoria "${c.nome.trim()}".`);
      ids.add(c.id); nomesCat.add(norm(c.nome));
    }
  }
  const emUso = [...usadas(s)].filter((id) => !ids.has(id));
  if (emUso.length > 0) return erro(`"${nomeDaCategoria(s, emUso[0])}" já tem lançamentos e não pode ser removida. Renomeie ou mova para outro grupo.`);
  const limpo = grupos.map((g) => ({ id: g.id, nome: g.nome.trim(), categorias: g.categorias.map((c) => ({ id: c.id, nome: c.nome.trim() })) }));
  return { ok: true, state: { ...s, config: { ...s.config, gruposDespesa: limpo, alteracoes: [...s.config.alteracoes, { em: o.hoje, porId: o.usuarioId, texto: `Grupos de despesa: ${limpo.length} grupo(s), ${limpo.reduce((a, g) => a + g.categorias.length, 0)} categoria(s)` }] } } };
}

/** Despesa paga com o dinheiro do caixa (lanche, café, compra pequena...). Sai do saldo do caixa na hora. */
export function lancarDespesaDoDia(s: State, d: { contaId: string; categoriaId: string; descricao: string; valorCents: number; hoje: string; usuarioId: string }): Resultado {
  const conta = s.fin.contas.find((c) => c.id === d.contaId);
  if (!conta || conta.tipo !== "caixa") return erro("Selecione um caixa.");
  const u = s.funcionarios.find((f) => f.id === d.usuarioId && f.ativo);
  if (!u) return erro("Usuário inválido.");
  if (conta.donoId !== u.id && u.cargo !== "gestor" && u.cargo !== "gerente") return erro("Só o dono do caixa ou gerente/gestor lança despesas dele.");
  if (statusCaixa(s, conta.id, d.hoje) !== "aberto") return erro("Abra o caixa de hoje antes de lançar despesas.");
  if (!categoriasDespesa(s).some((c) => c.id === d.categoriaId)) return erro("Escolha o tipo da despesa.");
  if (d.descricao.trim().length < 2) return erro("Diga o que foi comprado.");
  if (!Number.isInteger(d.valorCents) || d.valorCents <= 0) return erro("Informe um valor maior que zero.");
  if (d.valorCents > saldoConta(s, conta.id)) return erro("O caixa não tem esse dinheiro. Confira o valor.");
  const [st] = novoMov(s, { data: d.hoje, tipo: "saida", valorCents: d.valorCents, unidade: conta.unidade ?? "Empresa", contaOrigemId: conta.id, categoria: d.categoriaId, descricao: d.descricao.trim(), usuarioId: u.id, confirmado: true, meio: "dinheiro" });
  return { ok: true, state: st };
}

export const despesasDoDia = (s: State, contaId: string, data: string): Movimento[] =>
  s.fin.movimentos.filter((m) => m.tipo === "saida" && m.contaOrigemId === contaId && m.data === data && !m.contaPagarId && !m.repasseId);

// ---------------- Resumo do dia do caixa ----------------
export interface ResumoCaixa {
  dinheiroCents: number; pixCents: number; cartaoCents: number; outrosCents: number; totalCents: number;
  /** Parte do total (Pix, cartão, boleto) que ainda espera confirmação. */
  aguardandoCents: number;
  despesasCents: number; /** Dinheiro que está na gaveta agora (já descontadas as despesas). */ naGavetaCents: number;
}
/**
 * O que a pessoa recebeu no dia, por forma de pagamento. Conta o que entrou neste caixa ou foi registrado pelo dono dele.
 * Estorno desconta. Recebimento rejeitado ("não caiu") não conta.
 */
export function resumoDoCaixa(s: State, contaId: string, data: string): ResumoCaixa {
  const conta = s.fin.contas.find((c) => c.id === contaId);
  const meus = s.fin.movimentos.filter((m) => m.data === data && m.categoria === "recebimento" && !m.rejeitado && (m.tipo === "entrada" || m.tipo === "estorno") && (m.contaDestinoId === contaId || m.contaOrigemId === contaId || (!!conta?.donoId && m.usuarioId === conta.donoId)));
  const por = { dinheiro: 0, pix: 0, cartao: 0, outros: 0 };
  let aguardando = 0;
  for (const m of meus) {
    const v = (m.tipo === "estorno" ? -1 : 1) * m.valorCents;
    const k = m.meio === "dinheiro" ? "dinheiro" : m.meio === "pix" ? "pix" : m.meio === "cartao" ? "cartao" : "outros";
    por[k] += v;
    if (!m.confirmado && m.tipo === "entrada") aguardando += m.valorCents;
  }
  const despesas = despesasDoDia(s, contaId, data).reduce((a, m) => a + m.valorCents, 0);
  return { dinheiroCents: por.dinheiro, pixCents: por.pix, cartaoCents: por.cartao, outrosCents: por.outros, totalCents: por.dinheiro + por.pix + por.cartao + por.outros, aguardandoCents: aguardando, despesasCents: despesas, naGavetaCents: saldoConta(s, contaId) };
}

// ---------------- Extrato do dia (cada recebimento, com nome e valor) ----------------
export interface LinhaRecebida { id: string; alunoNome: string; descricao: string; meio: "dinheiro" | "pix" | "cartao" | "outros"; valorCents: number; confirmado: boolean; estorno: boolean }
/** Cada recebimento do dia deste caixa (mesma regra do resumo), do mais antigo para o mais novo. */
export function recebidosDoDia(s: State, contaId: string, data: string): LinhaRecebida[] {
  const conta = s.fin.contas.find((c) => c.id === contaId);
  return s.fin.movimentos
    .filter((m) => m.data === data && m.categoria === "recebimento" && !m.rejeitado && (m.tipo === "entrada" || m.tipo === "estorno") && (m.contaDestinoId === contaId || m.contaOrigemId === contaId || (!!conta?.donoId && m.usuarioId === conta.donoId)))
    .map((m) => {
      const rb = s.fin.recebiveis.find((r) => r.id === m.recebivelId);
      const aluno = s.alunos.find((a) => a.id === rb?.alunoId);
      return { id: m.id, alunoNome: aluno?.nome ?? "—", descricao: rb?.descricao ?? m.descricao, meio: m.meio === "dinheiro" || m.meio === "pix" || m.meio === "cartao" ? m.meio : "outros", valorCents: (m.tipo === "estorno" ? -1 : 1) * m.valorCents, confirmado: m.confirmado, estorno: m.tipo === "estorno" } as LinhaRecebida;
    });
}
