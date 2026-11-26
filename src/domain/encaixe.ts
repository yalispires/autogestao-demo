// Encaixe de horários que ficaram livres. Só entra quem DISSE que tem interesse (questionário que o aluno responde depois de
// passar na prova escrita) e que realmente pode usar aquele horário. O sistema sugere; quem marca é a equipe, na agenda.
import { addDays } from "../lib/money";
import { diaSemana } from "../lib/tempo";
import { DURACAO_AULA_MIN, horariosDaGrade, horariosDoDia } from "./agenda";
import { nomeUnidade } from "./cadastro";
import { diasAbertos } from "./painel";
import { carteira, podeAgendar } from "./finance";
import type { InteresseAula, PeriodoDia, Resultado, State } from "./types";

export const PERIODOS_DIA: { id: PeriodoDia; nome: string; ajuda: string }[] = [
  { id: "manha", nome: "Manhã", ajuda: "antes das 12h" }, { id: "tarde", nome: "Tarde", ajuda: "12h às 18h" }, { id: "noite", nome: "Noite", ajuda: "depois das 18h" },
];
export const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const periodoDaHora = (hora: string): PeriodoDia => { const h = Number(hora.slice(0, 2)); return h < 12 ? "manha" : h < 18 ? "tarde" : "noite"; };

/** As aulas são de segunda a sexta: só esses dias entram no quadro (e ainda respeitando os dias em que a empresa abre). */
export const diasDoQuestionario = (s: State) => diasAbertos(s).filter((d) => d >= 1 && d <= 5);

/** Os horários de aula da empresa: os das grades dos veículos ativos (sem grade, o padrão das 07:00 às 18:00). */
export function horariosDoQuestionario(s: State): string[] {
  const ativos = new Set(s.frota.veiculos.filter((v) => v.ativo).map((v) => v.id));
  const todos = s.frota.grades.filter((g) => ativos.has(g.veiculoId)).flatMap((g) => horariosDaGrade(s, g.veiculoId, "padrao"));
  return todos.length ? [...new Set(todos)].sort() : horariosDoDia("padrao");
}

const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
/** A aula inteira cabe nos horários marcados? Cada marca vale por uma hora (uma aula às 07:50 precisa de 07:00 e 08:00). */
export function cabeNoQuadro(marcados: string[], hora: string, duracaoMin = DURACAO_AULA_MIN): boolean {
  const ini = minutos(hora);
  const coberto = (m: number) => marcados.some((x) => m >= minutos(x) && m < minutos(x) + 60);
  return coberto(ini) && coberto(ini + duracaoMin - 1);
}

/** O aluno disse que pode neste dia e horário? */
export function podeNoHorario(i: InteresseAula, dia: number, hora: string): boolean {
  if (i.horarios) return cabeNoQuadro(i.horarios[String(dia)] ?? [], hora);
  return i.dias.includes(dia) && i.periodos.includes(periodoDaHora(hora));
}

/** A disponibilidade em frases curtas, uma por dia. */
export function resumoDisponibilidade(s: State, i: InteresseAula): { dia: string; horas: string }[] {
  if (!i.horarios) return [{ dia: i.dias.map((d) => DIAS_SEMANA[d]).join(", "), horas: i.periodos.map((p) => PERIODOS_DIA.find((x) => x.id === p)!.nome.toLowerCase()).join(", ") }];
  const grade = horariosDoQuestionario(s);
  return Object.entries(i.horarios).sort(([a], [b]) => Number(a) - Number(b)).map(([d, horas]) => ({ dia: DIAS_SEMANA[Number(d)], horas: grade.every((h) => horas.includes(h)) ? "o dia inteiro" : horas.join(", ") }));
}

/** O questionário só abre para quem já passou na prova escrita (teórica). */
export const passouNaTeorica = (s: State, alunoId: string) => s.agenda.exames.some((e) => e.alunoId === alunoId && e.tipo === "teorico" && e.status === "aprovado");
export const interesseDe = (s: State, alunoId: string) => (s.interesses ?? []).find((i) => i.alunoId === alunoId);

export function salvarInteresse(s: State, pedido: Omit<InteresseAula, "em" | "porId" | "dias" | "periodos"> & { dias?: number[]; periodos?: PeriodoDia[]; hoje: string; usuarioId: string }): Resultado {
  // com o quadro de horários, os dias e períodos saem dele (só segunda a sexta)
  let quadro: Record<string, string[]> | undefined;
  if (pedido.horarios) {
    const validos = new Set(horariosDoQuestionario(s)), dias = new Set(diasDoQuestionario(s));
    quadro = Object.fromEntries(Object.entries(pedido.horarios).map(([dia, horas]) => [dia, [...new Set(horas.filter((h) => validos.has(h)))].sort()] as const).filter(([dia, horas]) => dias.has(Number(dia)) && horas.length > 0));
    if (Object.keys(quadro).length === 0) return { ok: false, erro: "Marque pelo menos um horário no quadro." };
  }
  const d = { ...pedido, dias: quadro ? Object.keys(quadro).map(Number) : pedido.dias ?? [], periodos: quadro ? [...new Set(Object.values(quadro).flat().map(periodoDaHora))] : pedido.periodos ?? [] };
  if (!s.alunos.some((a) => a.id === d.alunoId)) return { ok: false, erro: "Aluno não encontrado." };
  const equipe = s.funcionarios.some((f) => f.id === d.usuarioId && f.ativo);
  if (!equipe && d.usuarioId !== d.alunoId) return { ok: false, erro: "Só o próprio aluno ou a equipe respondem o questionário." };
  if (!passouNaTeorica(s, d.alunoId)) return { ok: false, erro: "O questionário libera depois da aprovação na prova escrita." };
  if (d.dias.length === 0) return { ok: false, erro: "Marque pelo menos um dia da semana." };
  if (d.periodos.length === 0) return { ok: false, erro: "Marque pelo menos um período." };
  if ((d.observacao ?? "").length > 200) return { ok: false, erro: "A observação tem no máximo 200 letras." };
  const novo: InteresseAula = { alunoId: d.alunoId, dias: [...d.dias].sort((a, b) => a - b), periodos: d.periodos, ...(quadro ? { horarios: quadro } : {}), avisoCurto: d.avisoCurto, outraCidade: d.outraCidade, ...(d.observacao?.trim() ? { observacao: d.observacao.trim() } : {}), em: d.hoje, porId: d.usuarioId };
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
    if (!podeNoHorario(i, diaSemana(h.data), h.hora)) continue;
    if (a.unidade !== unidadeVeiculo && !i.outraCidade) continue;
    if (emCimaDaHora && !i.avisoCurto) continue;
    const ultima = s.agenda.aulas.filter((x) => x.alunoId === a.id && x.status === "realizada").map((x) => x.data).sort().at(-1);
    candidatos.push({ alunoId: a.id, nome: a.nome, telefone: a.telefone, aulasDisponiveis: aulas, avisoCurto: i.avisoCurto, observacao: i.observacao, ultimaAula: ultima });
  }
  // primeiro quem está há mais tempo sem aula (quem nunca fez aula vem antes)
  candidatos.sort((x, y) => (x.ultimaAula ?? "").localeCompare(y.ultimaAula ?? "") || x.nome.localeCompare(y.nome));
  return { candidatos, semResposta };
}
