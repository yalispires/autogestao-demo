// Portal do aluno: desmarcar a própria aula e pedir exceção quando o prazo acabou.
// O prazo respeita os dias de funcionamento da empresa (ver prazoLimite em agenda.ts). Funções puras sobre o State.
import { aulaComecou, cancelarAula, noPrazoDeDesmarcar } from "./agenda";
import type { Aula, PendenciaManual, Resultado, State } from "./types";

const erro = (m: string): Resultado => ({ ok: false, erro: m });

export const MOTIVOS_DO_ALUNO: { id: string; nome: string }[] = [
  { id: "saude", nome: "Problema de saúde" }, { id: "trabalho", nome: "Trabalho" }, { id: "compromisso", nome: "Compromisso pessoal" },
  { id: "transporte", nome: "Sem como ir" }, { id: "outro", nome: "Outro motivo" },
];
const dmHm = (data: string, hora: string) => `${data.slice(8, 10)}/${data.slice(5, 7)} às ${hora}`;

/** Situação de uma aula do aluno para o botão Desmarcar. */
export function situacaoDesmarcar(s: State, a: Aula, agora: string): { estado: "liberado" | "encerrado" | "passou" | "desligado"; limite: string; ajustado: boolean } {
  const p = noPrazoDeDesmarcar(s, a, agora);
  const base = { limite: p.limite, ajustado: p.ajustado };
  if (!s.config.alunoPodeDesmarcar) return { estado: "desligado", ...base };
  if (a.status !== "agendada" || aulaComecou(a, agora)) return { estado: "passou", ...base };
  return { estado: p.dentro ? "liberado" : "encerrado", ...base };
}

type Pedido = { aulaId: string; alunoId: string; motivo: string; obs?: string; agora: string };

function validar(s: State, d: Pedido): { aula: Aula; motivoNome: string } | string {
  if (!s.config.alunoPodeDesmarcar) return "Desmarcar pelo aplicativo não está liberado. Fale com a secretaria.";
  const aula = s.agenda.aulas.find((x) => x.id === d.aulaId);
  if (!aula || aula.alunoId !== d.alunoId) return "Aula não encontrada.";
  if (aula.status !== "agendada") return "Só aulas marcadas podem ser desmarcadas.";
  if (aulaComecou(aula, d.agora)) return "Esta aula já começou ou já passou.";
  const m = MOTIVOS_DO_ALUNO.find((x) => x.id === d.motivo);
  if (!m) return "Escolha o motivo.";
  return { aula, motivoNome: m.nome };
}

/** Quem cuida do aviso: quem marcou a aula (se ainda ativo), senão uma atendente da unidade, senão qualquer atendente, senão a gerência. */
function responsavelDoAviso(s: State, aula: Aula): string {
  const unidade = s.alunos.find((x) => x.id === aula.alunoId)?.unidade;
  const ativos = s.funcionarios.filter((f) => f.ativo);
  return ativos.find((f) => f.id === aula.criadaPorId && f.cargo !== "instrutor")?.id
    ?? ativos.find((f) => f.cargo === "atendente" && f.unidade === unidade)?.id
    ?? ativos.find((f) => f.cargo === "atendente")?.id
    ?? ativos.find((f) => f.cargo === "gerente" || f.cargo === "gestor")?.id ?? "";
}

function novaPendencia(s: State, aula: Aula, d: { titulo: string; descricao: string; prioridade: PendenciaManual["prioridade"]; alunoId: string; agora: string }): State {
  const aluno = s.alunos.find((x) => x.id === d.alunoId);
  const p: PendenciaManual = {
    id: `PD${s.seq + 1}`, titulo: d.titulo, descricao: d.descricao, alunoId: d.alunoId, unidade: aluno?.unidade ?? "Empresa", responsavelId: responsavelDoAviso(s, aula),
    prazo: aula.data, prioridade: d.prioridade, status: "aberta", historico: [{ em: d.agora.slice(0, 10), porId: d.alunoId, texto: "Criada pelo portal do aluno" }],
  };
  return { ...s, seq: s.seq + 1, pendencias: [...s.pendencias, p] };
}

/**
 * O aluno desmarca a PRÓPRIA aula, só dentro do prazo (dias sem expediente não contam). Devolve o crédito e avisa a secretaria.
 * Fora do prazo não há como forçar: o aluno pede uma exceção (pedirExcecaoDesmarcar).
 */
export function desmarcarPeloAluno(s: State, d: Pedido): Resultado {
  const v = validar(s, d);
  if (typeof v === "string") return erro(v);
  const { aula, motivoNome } = v;
  const p = noPrazoDeDesmarcar(s, aula, d.agora);
  if (!p.dentro) return erro(`O prazo para desmarcar pelo aplicativo acabou (era até ${dmHm(p.limite.slice(0, 10), p.limite.slice(11, 16))}). Peça uma exceção à secretaria.`);
  const max = s.config.maxDesmarcacoesAlunoMes ?? 0;
  const mes = d.agora.slice(0, 7);
  const jaFez = s.agenda.aulas.filter((x) => x.alunoId === d.alunoId && x.status === "cancelada" && x.cancelamento?.porId === d.alunoId && x.cancelamento.em.startsWith(mes)).length;
  if (max > 0 && jaFez >= max) return erro(`Você já desmarcou ${jaFez} aula(s) neste mês (limite: ${max}). Fale com a secretaria.`);
  const obs = d.obs?.trim().slice(0, 200);
  const motivoTexto = `${motivoNome}${obs ? ` — ${obs}` : ""}`;
  const r = cancelarAula(s, aula.id, { agora: d.agora, justificativa: `Pedido do aluno: ${motivoTexto}`, porId: d.alunoId });
  if (!r.ok) return r;
  const nome = s.alunos.find((x) => x.id === d.alunoId)?.nome ?? "Aluno";
  return {
    ok: true,
    state: novaPendencia(r.state, aula, {
      titulo: `${nome} desmarcou a aula de ${dmHm(aula.data, aula.hora)}`,
      descricao: `Motivo: ${motivoTexto}. O horário ficou livre na agenda e o crédito da aula voltou. Vale oferecer o horário a outro aluno.`,
      prioridade: "media", alunoId: d.alunoId, agora: d.agora,
    }),
  };
}

/** Prazo encerrado: o aluno pede uma exceção. Vira pendência de prioridade alta; a secretaria decide (aceitando, desmarca na agenda com autorização de gerente/gestor). */
export function pedirExcecaoDesmarcar(s: State, d: Pedido): Resultado {
  const v = validar(s, d);
  if (typeof v === "string") return erro(v);
  const { aula, motivoNome } = v;
  if (noPrazoDeDesmarcar(s, aula, d.agora).dentro) return erro("Ainda dá para desmarcar pelo aplicativo: use o botão Desmarcar.");
  const marca = `[aula ${aula.id}]`;
  if (s.pendencias.some((p) => p.status !== "concluida" && p.status !== "cancelada" && p.descricao?.includes(marca))) return erro("Você já pediu exceção para esta aula. A secretaria vai responder.");
  const obs = d.obs?.trim().slice(0, 200);
  const nome = s.alunos.find((x) => x.id === d.alunoId)?.nome ?? "Aluno";
  return {
    ok: true,
    state: novaPendencia(s, aula, {
      titulo: `Pedido de exceção: ${nome} quer desmarcar a aula de ${dmHm(aula.data, aula.hora)}`,
      descricao: `${marca} O prazo já acabou. Motivo: ${motivoNome}${obs ? ` — ${obs}` : ""}. Para aceitar, desmarque a aula na agenda com autorização de gerente/gestor; para recusar, avise o aluno.`,
      prioridade: "alta", alunoId: d.alunoId, agora: d.agora,
    }),
  };
}
