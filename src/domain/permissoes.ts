// Fase 6, bloco 10 — Permissões. O gestor define o que cada cargo e cada pessoa pode fazer, acima do que o cargo já traz.
// Regras ficam aqui no domínio (não só na tela): na Fase 7 as mesmas funções passam a rodar no servidor.
import type { Cargo, Resultado, State } from "./types";

export type PermissaoId = "painel" | "relatorios" | "exportar_relatorios" | "fluxo_caixa" | "auditoria" | "confirmar_recebimentos" | "pagar_contas" | "retroativo" | "comercial" | "conferir_envelopes" | "metas" | "folha" | "identidade_visual";
export interface DefinicaoPermissao { id: PermissaoId; nome: string; descricao: string; grupo: "Consultar" | "Dinheiro" | "Agenda" | "Empresa"; padrao: Cargo[] }

export const PERMISSOES: DefinicaoPermissao[] = [
  { id: "painel", grupo: "Consultar", nome: "Painel do gestor", descricao: "Ver os 12 indicadores e as listas por trás deles.", padrao: ["gestor", "gerente"] },
  { id: "relatorios", grupo: "Consultar", nome: "Relatórios financeiros", descricao: "Abrir e consultar os relatórios na tela.", padrao: ["gestor", "gerente"] },
  { id: "exportar_relatorios", grupo: "Consultar", nome: "Exportar relatórios (CSV e PDF)", descricao: "Baixar ou imprimir. Cada exportação fica na auditoria.", padrao: ["gestor", "gerente"] },
  { id: "fluxo_caixa", grupo: "Consultar", nome: "Fluxo de caixa", descricao: "Ver a projeção, os cenários e o realizado.", padrao: ["gestor", "gerente"] },
  { id: "auditoria", grupo: "Consultar", nome: "Auditoria e qualidade dos dados", descricao: "Ver quem fez o quê e as inconsistências.", padrao: ["gestor", "gerente"] },
  { id: "confirmar_recebimentos", grupo: "Dinheiro", nome: "Confirmar Pix e cartão", descricao: "Confirmar ou rejeitar recebimentos aguardando confirmação.", padrao: ["gestor", "gerente"] },
  { id: "pagar_contas", grupo: "Dinheiro", nome: "Pagar contas, repassar taxas e transferir", descricao: "Dar baixa em contas a pagar, pagar repasses e transferir entre contas.", padrao: ["gestor", "gerente"] },
  { id: "comercial", grupo: "Consultar", nome: "Comercial e comissões", descricao: "Ver o funil, as vendas por pessoa e as comissões.", padrao: ["gestor", "gerente"] },
  { id: "metas", grupo: "Consultar", nome: "Metas individuais", descricao: "Definir e acompanhar as metas das vendedoras e dos instrutores.", padrao: ["gestor", "gerente"] },
  { id: "conferir_envelopes", grupo: "Dinheiro", nome: "Conferir envelopes do caixa", descricao: "Abrir a conferência de envelopes e registrar o resultado. Por padrão, só o gestor.", padrao: ["gestor"] },
  { id: "folha", grupo: "Dinheiro", nome: "Salários e pagamento de funcionários", descricao: "Definir salários, ver o pagamento do mês e dar baixa. Por padrão, só o gestor.", padrao: ["gestor"] },
  { id: "identidade_visual", grupo: "Empresa", nome: "Identidade visual da empresa", descricao: "Mudar logomarca, nome comercial e cores. Por padrão, só o gestor.", padrao: ["gestor"] },
  { id: "retroativo", grupo: "Agenda", nome: "Lançar em datas passadas", descricao: "Agendar e lançar com data que já passou: aulas, exames, viagens, contas a pagar, vencimentos, abastecimentos e contatos. Por padrão, só o gestor.", padrao: ["gestor"] },
];
export const permissao = (id: string) => PERMISSOES.find((p) => p.id === id);

/** Telas guardadas por permissão (o que não está aqui segue só as regras do cargo). */
export const PERMISSAO_DA_TELA: Record<string, PermissaoId> = { indicadores: "painel", relatorios: "relatorios", auditoria: "auditoria", comercial: "comercial", comissoes: "comercial", conferencia: "conferir_envelopes", pedagogico: "painel", metas: "metas" };

/** Cargos que o gestor pode ajustar (o gestor sempre tem tudo; instrutor e aluno usam só os seus portais). */
export const CARGOS_AJUSTAVEIS: Cargo[] = ["gerente", "atendente"];
export const NOME_CARGO: Record<string, string> = { gestor: "Gestor", gerente: "Gerente", atendente: "Atendente", instrutor: "Instrutor" };

const erro = (e: string): Resultado => ({ ok: false, erro: e });
const funcionario = (s: State, id: string) => s.funcionarios.find((f) => f.id === id && f.ativo);

/** Padrão de um cargo para a permissão. */
export function padraoDoCargo(s: State, cargo: Cargo, p: PermissaoId): boolean {
  return permissao(p)?.padrao.includes(cargo) ?? false;
}
/** O que vale para o cargo (padrão + ajuste do gestor). */
export function permissaoDoCargo(s: State, cargo: Cargo, p: PermissaoId): boolean {
  if (cargo === "gestor") return true;
  const aj = s.permissoes?.cargos[cargo];
  if (aj?.negar.includes(p)) return false;
  if (aj?.conceder.includes(p)) return true;
  return padraoDoCargo(s, cargo, p);
}
/** Situação da pessoa: "herdar" (segue o cargo), "permitir" ou "negar". */
export function ajusteDaPessoa(s: State, funcionarioId: string, p: PermissaoId): "herdar" | "permitir" | "negar" {
  const aj = s.permissoes?.pessoas[funcionarioId];
  return aj?.negar.includes(p) ? "negar" : aj?.conceder.includes(p) ? "permitir" : "herdar";
}

/** A pessoa pode? Gestor sempre pode. Depois: ajuste da pessoa, ajuste do cargo, padrão do cargo. */
export function temPermissao(s: State, usuarioId: string, p: PermissaoId): boolean {
  const f = funcionario(s, usuarioId);
  if (!f) return false;
  if (f.cargo === "gestor") return true;
  const a = ajusteDaPessoa(s, usuarioId, p);
  if (a !== "herdar") return a === "permitir";
  return permissaoDoCargo(s, f.cargo, p);
}

/** Unidades que a pessoa pode consultar nas telas de indicadores, relatórios e financeiro. null = todas. */
export function unidadesPermitidas(s: State, usuarioId: string): string[] | null {
  const f = funcionario(s, usuarioId);
  if (!f || f.cargo === "gestor") return null;
  const u = s.permissoes?.pessoas[usuarioId]?.unidades;
  return u && u.length > 0 ? u : null;
}

/** A pessoa enxerga esta unidade? Sem restrição, enxerga todas. */
export const veUnidade = (s: State, usuarioId: string, unidade?: string) => { const l = unidadesPermitidas(s, usuarioId); return !l || (!!unidade && l.includes(unidade)); };

export const MSG_DATA_PASSADA = "Data que já passou: só quem tem a permissão “Lançar em datas passadas” (o gestor, ou quem ele liberar).";
/** Mensagem de bloqueio quando a data é anterior a hoje e a pessoa não pode lançar no passado; senão, nulo. */
export const barraDataPassada = (s: State, usuarioId: string, data: string, hoje: string): string | null =>
  data.slice(0, 10) < hoje && !temPermissao(s, usuarioId, "retroativo") ? MSG_DATA_PASSADA : null;

// ---------------- Alterações (só o gestor) ----------------
const soGestor = (s: State, id: string) => funcionario(s, id)?.cargo === "gestor" ? null : erro("Só o gestor altera permissões.");
const vazio = { conceder: [] as string[], negar: [] as string[] };
const sem = (l: string[], x: string) => l.filter((y) => y !== x);
function registrar(s: State, texto: string, usuarioId: string, hoje: string, permissoes: NonNullable<State["permissoes"]>): Resultado {
  return { ok: true, state: { ...s, permissoes, config: { ...s.config, alteracoes: [...s.config.alteracoes, { em: hoje, porId: usuarioId, texto }] } } };
}
const base = (s: State) => ({ cargos: { ...(s.permissoes?.cargos ?? {}) }, pessoas: { ...(s.permissoes?.pessoas ?? {}) } });
const aplicar = (aj: { conceder: string[]; negar: string[] }, p: string, valor: boolean | null, padrao: boolean) => {
  const conceder = sem(aj.conceder, p), negar = sem(aj.negar, p);
  if (valor === true && !padrao) conceder.push(p);
  if (valor === false && padrao) negar.push(p);
  return { conceder, negar };
};

/** Liga ou desliga uma permissão para TODO o cargo (volta ao padrão quando o valor coincide com ele). */
export function definirPermissaoCargo(s: State, d: { cargo: Cargo; permissao: PermissaoId; valor: boolean; usuarioId: string; hoje: string }): Resultado {
  const e = soGestor(s, d.usuarioId); if (e) return e;
  if (!CARGOS_AJUSTAVEIS.includes(d.cargo)) return erro("Esse cargo não pode ser ajustado.");
  const def = permissao(d.permissao); if (!def) return erro("Permissão desconhecida.");
  const b = base(s);
  const aj = aplicar(b.cargos[d.cargo] ?? vazio, d.permissao, d.valor, padraoDoCargo(s, d.cargo, d.permissao));
  b.cargos[d.cargo] = aj;
  return registrar(s, `Permissão “${def.nome}” ${d.valor ? "liberada" : "retirada"} para todos os ${NOME_CARGO[d.cargo].toLowerCase()}s`, d.usuarioId, d.hoje, b);
}

/** Ajusta uma permissão para UMA pessoa: true = permitir, false = negar, null = seguir o cargo. */
export function definirPermissaoPessoa(s: State, d: { funcionarioId: string; permissao: PermissaoId; valor: boolean | null; usuarioId: string; hoje: string }): Resultado {
  const e = soGestor(s, d.usuarioId); if (e) return e;
  const f = funcionario(s, d.funcionarioId);
  if (!f) return erro("Pessoa não encontrada.");
  if (f.cargo === "gestor") return erro("O gestor sempre tem todas as permissões.");
  if (!CARGOS_AJUSTAVEIS.includes(f.cargo)) return erro("Só gerentes e atendentes têm permissões ajustáveis.");
  const def = permissao(d.permissao); if (!def) return erro("Permissão desconhecida.");
  const b = base(s);
  const atual = b.pessoas[f.id] ?? { ...vazio };
  // Para a pessoa, "padrão" é o que o cargo já dá: só guarda o que difere dele.
  const doCargo = permissaoDoCargo(s, f.cargo, d.permissao);
  b.pessoas[f.id] = { ...atual, ...aplicar(atual, d.permissao, d.valor, doCargo) };
  return registrar(s, `Permissão “${def.nome}” de ${f.nome}: ${d.valor === null ? "segue o cargo" : d.valor ? "permitida" : "negada"}`, d.usuarioId, d.hoje, b);
}

/** Restringe as unidades que a pessoa consulta nos indicadores, relatórios e financeiro. Lista vazia = todas. */
export function definirUnidadesPessoa(s: State, d: { funcionarioId: string; unidades: string[]; unidadesValidas: string[]; usuarioId: string; hoje: string }): Resultado {
  const e = soGestor(s, d.usuarioId); if (e) return e;
  const f = funcionario(s, d.funcionarioId);
  if (!f) return erro("Pessoa não encontrada.");
  if (f.cargo === "gestor") return erro("O gestor enxerga todas as unidades.");
  if (!CARGOS_AJUSTAVEIS.includes(f.cargo)) return erro("Só gerentes e atendentes têm unidades ajustáveis.");
  if (d.unidades.some((u) => !d.unidadesValidas.includes(u))) return erro("Unidade inválida.");
  const b = base(s);
  const atual = b.pessoas[f.id] ?? { ...vazio };
  b.pessoas[f.id] = { ...atual, unidades: [...new Set(d.unidades)] };
  return registrar(s, `Unidades de ${f.nome}: ${d.unidades.length ? d.unidades.map((u) => u.replace("Unidade ", "")).join(", ") : "todas"}`, d.usuarioId, d.hoje, b);
}
