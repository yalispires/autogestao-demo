// Organização do menu em grupos e ações rápidas por perfil. Só dados (os ícones são resolvidos na tela).
import { PERMISSAO_DA_TELA, temPermissao } from "../domain/permissoes";
import type { State } from "../domain/types";
import type { NavItem, Perfil, PerfilId } from "./profiles";

export type GrupoId = "inicio" | "atendimento" | "alunos" | "agenda" | "servicos" | "dinheiro" | "gestao" | "menu";
export const TITULO_GRUPO: Record<GrupoId, string> = {
  inicio: "", atendimento: "Atendimento", alunos: "Alunos", agenda: "Agenda e exames", servicos: "Serviços e preços", dinheiro: "Dinheiro", gestao: "Gestão", menu: "Menu",
};

/** Cada tela pertence a um grupo e tem um ícone (nome do ícone na biblioteca). */
export const META: Record<string, { grupo: GrupoId; icone: string }> = {
  painel: { grupo: "inicio", icone: "home" },
  crm: { grupo: "atendimento", icone: "users" }, orcamentos: { grupo: "atendimento", icone: "file-text" },
  matricula: { grupo: "atendimento", icone: "user-plus" }, "venda-rapida": { grupo: "atendimento", icone: "zap" }, vendas: { grupo: "gestao", icone: "file-signature" },
  alunos: { grupo: "alunos", icone: "graduation-cap" }, creditos: { grupo: "alunos", icone: "ticket" }, contratos: { grupo: "alunos", icone: "file-signature" },
  agenda: { grupo: "agenda", icone: "calendar" }, frota: { grupo: "agenda", icone: "car" }, exames: { grupo: "agenda", icone: "clipboard-check" },
  pacotes: { grupo: "servicos", icone: "ticket" }, itens: { grupo: "servicos", icone: "shopping-bag" }, taxas: { grupo: "servicos", icone: "landmark" },
  caixa: { grupo: "dinheiro", icone: "wallet" }, conferencia: { grupo: "dinheiro", icone: "clipboard-check" }, financeiro: { grupo: "dinheiro", icone: "banknote" }, comissoes: { grupo: "dinheiro", icone: "percent" }, comercial: { grupo: "atendimento", icone: "trending-up" }, pedagogico: { grupo: "alunos", icone: "graduation-cap" },
  pendencias: { grupo: "gestao", icone: "bell" }, cadastros: { grupo: "gestao", icone: "settings" }, regras: { grupo: "gestao", icone: "sliders" }, auditoria: { grupo: "gestao", icone: "file-signature" }, indicadores: { grupo: "gestao", icone: "trending-up" }, relatorios: { grupo: "gestao", icone: "bar-chart" }, configuracoes: { grupo: "gestao", icone: "settings" },
  aulas: { grupo: "menu", icone: "calendar" }, presenca: { grupo: "menu", icone: "clipboard-check" }, viagens: { grupo: "menu", icone: "car" },
  veiculo: { grupo: "menu", icone: "car" }, combustivel: { grupo: "menu", icone: "fuel" }, manutencao: { grupo: "menu", icone: "wrench" }, propostas: { grupo: "menu", icone: "user-plus" },
  documentos: { grupo: "menu", icone: "file-signature" }, estudos: { grupo: "menu", icone: "book-open" },
};
export const iconeDe = (slug: string) => META[slug]?.icone ?? "circle";

/** Tira do menu as telas guardadas por permissão que a pessoa não tem. */
export function perfilComPermissoes(p: Perfil, s: State, usuarioId: string): Perfil {
  if (p.id === "aluno" || p.id === "instrutor") return p;
  return { ...p, nav: p.nav.filter((n) => { const perm = PERMISSAO_DA_TELA[n.slug]; return !perm || temPermissao(s, usuarioId, perm); }) };
}

export interface GrupoMenu { id: GrupoId; titulo: string; itens: NavItem[] }
/** Agrupa o menu do perfil. Aluno e instrutor têm menu simples, sem grupos. */
export function gruposDoPerfil(p: Perfil): GrupoMenu[] {
  if (p.id === "aluno" || p.id === "instrutor") return [{ id: "menu", titulo: "", itens: p.nav }];
  const ordem: GrupoId[] = ["inicio", "atendimento", "alunos", "agenda", "servicos", "dinheiro", "gestao"];
  return ordem.map((g) => ({ id: g, titulo: TITULO_GRUPO[g], itens: p.nav.filter((n) => (META[n.slug]?.grupo ?? "gestao") === g) })).filter((g) => g.itens.length > 0);
}

export interface Acao { id: string; label: string; slug: string; intencao?: string; icone: string; perfis: PerfilId[] }
const EQUIPE: PerfilId[] = ["gestor", "gerente", "atendente"];
/** Ações rápidas (botão flutuante e pesquisa global). */
export const ACOES: Acao[] = [
  { id: "orcamento", label: "Novo orçamento", slug: "orcamentos", icone: "file-text", perfis: EQUIPE },
  { id: "matricula", label: "Matrícula completa", slug: "matricula", icone: "graduation-cap", perfis: EQUIPE },
  { id: "venda-rapida", label: "Venda rápida", slug: "venda-rapida", icone: "zap", perfis: EQUIPE },
  { id: "agendar", label: "Agendar aula", slug: "agenda", intencao: "agenda:rapido", icone: "calendar-plus", perfis: EQUIPE },
  { id: "receber", label: "Receber pagamento", slug: "caixa", icone: "wallet", perfis: EQUIPE },
  { id: "exame", label: "Marcar exame", slug: "exames", icone: "clipboard-check", perfis: EQUIPE },
  { id: "pendencia", label: "Nova pendência", slug: "pendencias", intencao: "pendencias:nova", icone: "bell-plus", perfis: EQUIPE },
];
export const acoesDoPerfil = (id: PerfilId) => ACOES.filter((a) => a.perfis.includes(id));
