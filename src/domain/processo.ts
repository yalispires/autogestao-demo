// Fluxo do aluno (cap. 9 do documento): etapas calculadas do que realmente aconteceu no sistema.
import { matriculaEmAberto } from "./types";
import { carteira, recebidoDaVenda } from "./finance";
import { exigeExamesMedicos, teoricoAprovado } from "./agenda";
import type { Resultado, State } from "./types";

export type EstadoEtapa = "feito" | "atual" | "pendente" | "nao_aplica";
export interface Etapa { id: string; nome: string; estado: EstadoEtapa; detalhe?: string }

export function etapasDoAluno(s: State, alunoId: string): Etapa[] {
  const m = s.matriculas.find((x) => x.alunoId === alunoId && matriculaEmAberto(x)) ?? s.matriculas.filter((x) => x.alunoId === alunoId).at(-1);
  if (!m) return [];
  const venda = s.vendas.find((v) => v.id === m.vendaId);
  const ct = s.fin.contratos.find((c) => c.matriculaId === m.id);
  const ex = s.agenda.exames.filter((e) => e.alunoId === alunoId);
  const apr = (t: string) => ex.some((e) => e.tipo === t && e.status === "aprovado");
  const cr = carteira(s, alunoId);
  const contratadas = cr.filter((l) => l.servico === "aula_pratica").reduce((a, l) => a + l.contratado, 0);
  const feitas = s.agenda.aulas.filter((a) => a.alunoId === alunoId && a.status === "realizada").length;
  const temPratico = cr.some((l) => l.servico === "exame_pratico");

  const e: Etapa[] = [
    { id: "contrato", nome: "Matrícula, contrato e documentos", estado: !ct || ct.assinatura === "assinado" ? "feito" : "pendente", detalhe: ct && ct.assinatura !== "assinado" ? "Contrato aguardando assinatura" : undefined },
    { id: "taxas", nome: "Taxas iniciais confirmadas", estado: !venda || venda.taxasCents === 0 ? "nao_aplica" : recebidoDaVenda(s, venda.id) >= venda.taxasCents ? "feito" : "pendente" },
    { id: "medicos", nome: "Exames médico e psicológico", estado: !exigeExamesMedicos(s, alunoId) ? "nao_aplica" : apr("medico") ? "feito" : "pendente" },
    { id: "teorica", nome: "Etapa teórica", estado: ex.some((x) => x.tipo === "teorico" && x.status !== "desmarcado") ? "feito" : "pendente", detalhe: "Cronograma de estudos na Fase 5" },
    { id: "teorico", nome: "Exame teórico", estado: teoricoAprovado(s, alunoId) ? "feito" : "pendente" },
    { id: "aulas", nome: "Aulas práticas", estado: contratadas === 0 ? "nao_aplica" : feitas >= contratadas ? "feito" : "pendente", detalhe: contratadas ? `${feitas} de ${contratadas} realizadas` : undefined },
    { id: "pratico", nome: "Exame prático", estado: !temPratico ? "nao_aplica" : apr("pratico") ? "feito" : "pendente" },
    { id: "conclusao", nome: "Conclusão do processo", estado: m.status === "concluida" ? "feito" : "pendente" },
  ];
  const i = e.findIndex((x) => x.estado === "pendente");
  if (i >= 0) e[i] = { ...e[i], estado: "atual" };
  return e;
}

/** Concluir exige TODOS os requisitos efetivamente cumpridos (as etapas "não se aplica" não contam). */
export function podeConcluir(s: State, alunoId: string): { ok: boolean; faltam: string[] } {
  const e = etapasDoAluno(s, alunoId).filter((x) => x.id !== "conclusao");
  const faltam = e.filter((x) => x.estado === "atual" || x.estado === "pendente").map((x) => x.nome);
  return { ok: e.length > 0 && faltam.length === 0, faltam };
}

export function concluirProcesso(s: State, matriculaId: string, hoje?: string): Resultado {
  const m = s.matriculas.find((x) => x.id === matriculaId);
  if (!m) return { ok: false, erro: "Matrícula não encontrada." };
  if (m.status === "concluida") return { ok: false, erro: "Processo já concluído." };
  const p = podeConcluir(s, m.alunoId);
  if (!p.ok) return { ok: false, erro: `Ainda falta: ${p.faltam.join("; ")}.` };
  return { ok: true, state: { ...s, matriculas: s.matriculas.map((x) => x.id === matriculaId ? { ...x, status: "concluida", ...(hoje ? { concluidaEm: hoje } : {}) } : x) } };
}

/** Se a empresa ativou "concluir automaticamente", conclui todo processo que já cumpriu tudo. Histórico permanece. */
export function aplicarConclusaoAutomatica(s: State, hoje?: string): State {
  if (!s.config.concluirProcessoAutomatico) return s;
  let st = s;
  for (const m of s.matriculas) if (m.status === "ativa") { const r = concluirProcesso(st, m.id, hoje); if (r.ok) st = r.state; }
  return st;
}
