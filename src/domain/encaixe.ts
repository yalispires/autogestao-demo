// Encaixe de horários que ficaram livres. Só entra quem DISSE que tem interesse (questionário que o aluno responde depois de
// passar na prova escrita) e que realmente pode usar aquele horário. O sistema sugere; quem marca é a equipe, na agenda.
import { addDays } from "../lib/money";
import { diaSemana } from "../lib/tempo";
import { nomeUnidade } from "./cadastro";
import { carteira, podeAgendar } from "./finance";
import type { InteresseAula, PeriodoDia, Resultado, State } from "./types";

export const PERIODOS_DIA: { id: PeriodoDia; nome: string; ajuda: string }[] = [
  { id: "manha", nome: "Manhã", ajuda: "antes das 12h" }, { id: "tarde", nome: "Tarde", ajuda: "12h às 18h" }, { id: "noite", nome: "Noite", ajuda: "depois das 18h" },
];
export const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const periodoDaHora = (hora: string): PeriodoDia => { const h = Number(hora.slice(0, 2)); return h < 12 ? "manha" : h < 18 ? "tarde" : "noite"; };

/** O questionário só abre para quem já passou na prova escrita (teórica). */
export const passouNaTeorica = (s: State, alunoId: string) => s.agenda.exames.some((e) => e.alunoId === alunoId && e.tipo === "teorico" && e.status === "aprovado");
export const interesseDe = (s: State, alunoId: string) => (s.interesses ?? []).find((i) => i.alunoId === alunoId);

export function salvarInteresse(s: State, d: Omit<InteresseAula, "em" | "porId"> & { hoje: string; usuarioId: string }): Resultado {
  if (!s.alunos.some((a) => a.id === d.alunoId)) return { ok: false, erro: "Aluno não encontrado." };
  const equipe = s.funcionarios.some((f) => f.id === d.usuarioId && f.ativo);
  if (!equipe && d.usuarioId !== d.alunoId) return { ok: false, erro: "Só o próprio aluno ou a equipe respondem o questionário." };
  if (!passouNaTeorica(s, d.alunoId)) return { ok: false, erro: "O questionário libera depois da aprovação na prova escrita." };
  if (d.dias.length === 0) return { ok: false, erro: "Marque pelo menos um dia da semana." };
  if (d.periodos.length === 0) return { ok: false, erro: "Marque pelo menos um período." };
  if ((d.observacao ?? "").length > 200) return { ok: false, erro: "A observação tem no máximo 200 letras." };
  const novo: InteresseAula = { alunoId: d.alunoId, dias: [...d.dias].sort((a, b) => a - b), periodos: d.periodos, avisoCurto: d.avisoCurto, outraCidade: d.outraCidade, ...(d.observacao?.trim() ? { observacao: d.observacao.trim() } : {}), em: d.hoje, porId: d.usuarioId };
  return { ok: true, state: { ...s, interesses: [...(s.interesses ?? []).filter((i) => i.alunoId !== d.alunoId), novo] } };
}
export function removerInteresse(s: State, alunoId: string): Resultado {
  return { ok: true, state: { ...s, interesses: (s.interesses ?? []).filter((i) => i.alunoId !== alunoId) } };
}

export interface HorarioLivre { veiculoId: string; data: string; hora: string }
export interface Candidato { alunoId: string; nome: string; telefone: string; aulasDisponiveis: number; avisoCurto: boolean; observacao?: string; ultimaAula?: string }
export interface ResultadoEncaixe { candidatos: Candidato[]; /** Já aprovados na teórica, com aula a usar, mas que ainda não responderam o questionário. */ semResposta: number }

/** Créditos de aula prática que o aluno ainda pode usar neste tipo de veículo (já respeita o que o pagamento liberou). */
const aulasDisponiveis = (s: State, alunoId: string, categoriaVeiculo: string) =>
  carteira(s, alunoId).filter((c) => c.servico === "aula_pratica" && (!c.categoria || c.categoria === categoriaVeiculo)).reduce((a, c) => a + c.disponivel, 0);

/**
 * Quem poderia ocupar aquele horário. Regras: respondeu que quer aquele dia e período; aula a usar naquele tipo de veículo;
 * sem bloqueio (atraso ou contrato vencido); mesma unidade do veículo (ou aceita outra cidade); sem aula no mesmo horário;
 * se o horário é hoje ou amanhã, só quem aceita ser chamado em cima da hora.
 */
export function candidatosParaHorario(s: State, h: HorarioLivre, hoje: string): ResultadoEncaixe {
  const v = s.frota.veiculos.find((x) => x.id === h.veiculoId);
  if (!v) return { candidatos: [], semResposta: 0 };
  const emCimaDaHora = h.data <= addDays(hoje, 1);
  const unidadeVeiculo = nomeUnidade(v.cidadeBase);
  const candidatos: Candidato[] = [];
  let semResposta = 0;
  for (const a of s.alunos) {
    if (!passouNaTeorica(s, a.id)) continue;
    const aulas = aulasDisponiveis(s, a.id, v.categoria);
    if (aulas <= 0 || !podeAgendar(s, a.id, hoje).ok) continue;
    if (s.agenda.aulas.some((x) => x.alunoId === a.id && x.data === h.data && x.hora === h.hora && x.status !== "cancelada")) continue;
    const i = interesseDe(s, a.id);
    if (!i) { if (a.unidade === unidadeVeiculo) semResposta++; continue; }
    if (!i.dias.includes(diaSemana(h.data)) || !i.periodos.includes(periodoDaHora(h.hora))) continue;
    if (a.unidade !== unidadeVeiculo && !i.outraCidade) continue;
    if (emCimaDaHora && !i.avisoCurto) continue;
    const ultima = s.agenda.aulas.filter((x) => x.alunoId === a.id && x.status === "realizada").map((x) => x.data).sort().at(-1);
    candidatos.push({ alunoId: a.id, nome: a.nome, telefone: a.telefone, aulasDisponiveis: aulas, avisoCurto: i.avisoCurto, observacao: i.observacao, ultimaAula: ultima });
  }
  // primeiro quem está há mais tempo sem aula (quem nunca fez aula vem antes)
  candidatos.sort((x, y) => (x.ultimaAula ?? "").localeCompare(y.ultimaAula ?? "") || x.nome.localeCompare(y.nome));
  return { candidatos, semResposta };
}
