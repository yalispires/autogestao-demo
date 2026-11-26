"use client";
import { useState } from "react";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { DIAS_SEMANA, diasDoQuestionario, horariosDoQuestionario, interesseDe, passouNaTeorica, podeNoHorario, removerInteresse, salvarInteresse } from "@/domain/encaixe";
import { Respostas } from "./Disponibilidade";
import { QuadroHorarios, type Quadro } from "./QuadroHorarios";
import { HOJE } from "@/domain/relogio";

/**
 * Questionário que o aluno responde depois de passar na prova escrita: quando quer e pode fazer aula.
 * Com ele o sistema sabe quem chamar quando um horário fica livre. A equipe também pode preencher por ele.
 */
export function QuestionarioInteresse({ alunoId, usuarioId, doAluno }: { alunoId: string; usuarioId: string; doAluno?: boolean }) {
  const { state, run } = useStore();
  const atual = interesseDe(state, alunoId);
  const [aberto, setAberto] = useState(false);
  // respostas antigas (por dia e período) já chegam marcadas no quadro
  const [f, setF] = useState(() => ({ horarios: (atual ? Object.fromEntries(diasDoQuestionario(state).map((d) => [String(d), horariosDoQuestionario(state).filter((h) => podeNoHorario(atual, d, h))])) : {}) as Quadro, avisoCurto: atual?.avisoCurto ?? false, outraCidade: atual?.outraCidade ?? false, observacao: atual?.observacao ?? "" }));
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  if (!passouNaTeorica(state, alunoId)) return null;
  const editando = aberto || (!atual && !!doAluno);
  const salvar = () => {
    const r = run((s) => salvarInteresse(s, { alunoId, ...f, observacao: f.observacao || undefined, usuarioId, hoje: HOJE }));
    setMsg(r.ok ? { t: "Pronto! Vamos chamar você quando um horário assim ficar livre.", ok: true } : { t: r.erro, ok: false });
    if (r.ok) setAberto(false);
  };
  return (
    <section aria-labelledby="q-titulo" className="space-y-3 rounded-2xl border border-orange-200 bg-orange-50/40 p-4">
      <div>
        <h2 id="q-titulo" className="text-base font-semibold text-slate-900">{doAluno ? "Quando você quer fazer suas aulas?" : "Interesse em encaixe de aula"}</h2>
        <p className="text-sm text-slate-600">{doAluno ? "Parabéns pela aprovação na prova escrita! Responda para a gente chamar você quando um horário ficar livre." : "Respostas do aluno aprovado na prova escrita. Preencha por ele se precisar."}</p>
      </div>
      {atual && !editando && <Respostas resposta={atual} />}
      {!editando && (
        <div className="flex gap-2">
          <button type="button" className={btn2Cls} onClick={() => setAberto(true)}>{atual ? "Alterar respostas" : "Preencher questionário"}</button>
          {atual && <button type="button" className={btn2Cls} onClick={() => { run((s) => removerInteresse(s, alunoId)); setMsg({ t: "Respostas apagadas.", ok: true }); }}>Não quero mais encaixe</button>}
        </div>
      )}
      {editando && (
        <div className="space-y-4">
          <QuadroHorarios dias={diasDoQuestionario(state).map((d) => ({ id: String(d), nome: DIAS_SEMANA[d] }))} horas={horariosDoQuestionario(state)} valor={f.horarios} onChange={(horarios) => setF({ ...f, horarios })} />
          <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" checked={f.avisoCurto} onChange={(e) => setF({ ...f, avisoCurto: e.target.checked })} />Posso ser chamado em cima da hora (para hoje ou amanhã)</label>
          <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" checked={f.outraCidade} onChange={(e) => setF({ ...f, outraCidade: e.target.checked })} />Aceito fazer aula em outra cidade</label>
          <label className="block"><span className="mb-1 block text-sm font-medium text-slate-800">Algo que a gente precisa saber? (opcional)</span>{doAluno && <span className="mb-1 block text-xs text-slate-600">A secretaria lê o seu recado quando for marcar a sua aula.</span>}<input className={inputCls} maxLength={200} placeholder="Ex.: preciso treinar baliza…" value={f.observacao} onChange={(e) => setF({ ...f, observacao: e.target.value })} /></label>
          <div className="flex gap-2"><button type="button" className={btnCls} onClick={salvar}>Enviar respostas</button>{(atual || !doAluno) && <button type="button" className={btn2Cls} onClick={() => setAberto(false)}>Cancelar</button>}</div>
        </div>
      )}
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
    </section>
  );
}
