"use client";
import { useState } from "react";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { DIAS_SEMANA, PERIODOS_DIA, interesseDe, passouNaTeorica, removerInteresse, salvarInteresse } from "@/domain/encaixe";
import { diasAbertos } from "@/domain/painel";
import { HOJE } from "@/domain/relogio";
import type { PeriodoDia } from "@/domain/types";

const opcao = (on: boolean) => `cursor-pointer rounded-xl border px-3 py-2 text-sm transition-colors focus-within:outline-2 focus-within:outline-orange-600 ${on ? "border-orange-500 bg-orange-50 font-semibold text-orange-900" : "border-slate-200 bg-white text-slate-700 hover:border-orange-300"}`;

/**
 * Questionário que o aluno responde depois de passar na prova escrita: quando quer e pode fazer aula.
 * Com ele o sistema sabe quem chamar quando um horário fica livre. A equipe também pode preencher por ele.
 */
export function QuestionarioInteresse({ alunoId, usuarioId, doAluno }: { alunoId: string; usuarioId: string; doAluno?: boolean }) {
  const { state, run } = useStore();
  const atual = interesseDe(state, alunoId);
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState(() => ({ dias: atual?.dias ?? [], periodos: atual?.periodos ?? [], avisoCurto: atual?.avisoCurto ?? false, outraCidade: atual?.outraCidade ?? false, observacao: atual?.observacao ?? "" }));
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  if (!passouNaTeorica(state, alunoId)) return null;
  const dias = diasAbertos(state);
  const editando = aberto || (!atual && !!doAluno);
  const alterna = <T,>(l: T[], v: T) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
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
      {atual && !editando && (
        <div className="space-y-1 text-sm text-slate-700">
          <p><strong>Dias:</strong> {atual.dias.map((d) => DIAS_SEMANA[d]).join(", ")}</p>
          <p><strong>Períodos:</strong> {atual.periodos.map((p) => PERIODOS_DIA.find((x) => x.id === p)!.nome).join(", ")}</p>
          <p><strong>Em cima da hora:</strong> {atual.avisoCurto ? "aceita" : "não"} · <strong>Outra cidade:</strong> {atual.outraCidade ? "aceita" : "não"}</p>
          {atual.observacao && <p>“{atual.observacao}”</p>}
        </div>
      )}
      {!editando && (
        <div className="flex gap-2">
          <button type="button" className={btn2Cls} onClick={() => setAberto(true)}>{atual ? "Alterar respostas" : "Preencher questionário"}</button>
          {atual && <button type="button" className={btn2Cls} onClick={() => { run((s) => removerInteresse(s, alunoId)); setMsg({ t: "Respostas apagadas.", ok: true }); }}>Não quero mais encaixe</button>}
        </div>
      )}
      {editando && (
        <div className="space-y-4">
          <fieldset><legend className="mb-1.5 text-sm font-medium text-slate-800">Em quais dias você consegue?</legend>
            <div className="flex flex-wrap gap-2">{dias.map((d) => <label key={d} className={opcao(f.dias.includes(d))}><input type="checkbox" className="sr-only" checked={f.dias.includes(d)} onChange={() => setF({ ...f, dias: alterna(f.dias, d) })} />{DIAS_SEMANA[d]}</label>)}</div>
          </fieldset>
          <fieldset><legend className="mb-1.5 text-sm font-medium text-slate-800">Em qual período?</legend>
            <div className="flex flex-wrap gap-2">{PERIODOS_DIA.map((p) => <label key={p.id} className={opcao(f.periodos.includes(p.id))}><input type="checkbox" className="sr-only" checked={f.periodos.includes(p.id)} onChange={() => setF({ ...f, periodos: alterna<PeriodoDia>(f.periodos, p.id) })} />{p.nome} <span className="text-xs font-normal text-slate-500">({p.ajuda})</span></label>)}</div>
          </fieldset>
          <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" checked={f.avisoCurto} onChange={(e) => setF({ ...f, avisoCurto: e.target.checked })} />Posso ser chamado em cima da hora (para hoje ou amanhã)</label>
          <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" checked={f.outraCidade} onChange={(e) => setF({ ...f, outraCidade: e.target.checked })} />Aceito fazer aula em outra cidade</label>
          <label className="block"><span className="mb-1 block text-sm font-medium text-slate-800">Algo que a gente precisa saber? (opcional)</span><input className={inputCls} maxLength={200} placeholder="Ex.: preciso treinar baliza…" value={f.observacao} onChange={(e) => setF({ ...f, observacao: e.target.value })} /></label>
          <div className="flex gap-2"><button type="button" className={btnCls} onClick={salvar}>Enviar respostas</button>{(atual || !doAluno) && <button type="button" className={btn2Cls} onClick={() => setAberto(false)}>Cancelar</button>}</div>
        </div>
      )}
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
    </section>
  );
}
