"use client";
import { useStore } from "@/components/fase2/store";
import { interesseDe, resumoDisponibilidade } from "@/domain/encaixe";
import type { InteresseAula } from "@/domain/types";

/** O que o aluno respondeu, em linhas curtas, com o recado dele em destaque. */
export function Respostas({ resposta }: { resposta: InteresseAula }) {
  const { state } = useStore();
  return (
    <div className="space-y-1 text-sm text-slate-700">
      <ul>{resumoDisponibilidade(state, resposta).map((l) => <li key={l.dia}><strong>{l.dia}:</strong> {l.horas}</li>)}</ul>
      <p><strong>Em cima da hora:</strong> {resposta.avisoCurto ? "aceita" : "não"} · <strong>Outra cidade:</strong> {resposta.outraCidade ? "aceita" : "não"}</p>
      {resposta.observacao && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900 text-pretty"><strong>Recado do aluno:</strong> {resposta.observacao}</p>}
    </div>
  );
}

/** Na agenda, ao escolher o aluno: quando ele disse que pode e o recado que deixou. Sem resposta, não ocupa espaço. */
export function DisponibilidadeDoAluno({ alunoId }: { alunoId: string }) {
  const { state } = useStore();
  const resposta = interesseDe(state, alunoId);
  if (!resposta) return null;
  return (
    <details open={!!resposta.observacao} className="rounded-2xl border border-slate-200 bg-white px-4 py-2.5">
      <summary className="cursor-pointer text-sm font-semibold text-slate-800">Quando o aluno disse que pode{resposta.observacao ? " (deixou um recado)" : ""}</summary>
      <div className="pt-2"><Respostas resposta={resposta} /></div>
    </details>
  );
}
