import type { State } from "./types";

/** Usuário de demonstração de cada perfil (no sistema real virá do login). Instrutor e aluno escolhem "quem são". */
const USUARIO_DO_PERFIL: Record<string, string> = { gestor: "F1", gerente: "F2", atendente: "F3", instrutor: "F4" };
export function usuarioDoPerfil(perfil: string, state: State, atores: { instrutor?: string; aluno?: string; atendente?: string; gestor?: string; gerente?: string }): string {
  if (perfil === "gestor" || perfil === "gerente") { const l = state.funcionarios.filter((f) => f.cargo === perfil && f.ativo); const padrao = perfil === "gestor" ? "F1" : "F2"; return l.find((f) => f.id === atores[perfil])?.id ?? l.find((f) => f.id === padrao)?.id ?? l[0]?.id ?? padrao; }
  if (perfil === "atendente") { const at = state.funcionarios.filter((f) => f.cargo === "atendente" && f.ativo); return at.find((f) => f.id === atores.atendente)?.id ?? at.find((f) => f.id === "F3")?.id ?? at[0]?.id ?? "F3"; }
  if (perfil === "instrutor") { const ins = state.funcionarios.filter((f) => f.cargo === "instrutor" && f.ativo); return ins.find((f) => f.id === atores.instrutor)?.id ?? ins[0]?.id ?? ""; }
  if (perfil === "aluno") return state.alunos.find((a) => a.id === atores.aluno)?.id ?? state.alunos[0]?.id ?? "";
  return USUARIO_DO_PERFIL[perfil] ?? "F3";
}
