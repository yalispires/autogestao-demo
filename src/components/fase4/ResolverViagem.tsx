"use client";
import { X } from "lucide-react";
import { useMemo, useState } from "react";
import { MOTIVOS_DESMARCAR, avisoInstrutor, cancelarAula, conferirMover, horariosDaGrade, moverAula } from "@/domain/agenda";
import { conflitosViagem, programarViagem, semPrograma, type DadosPrograma } from "@/domain/frota";
import { HOJE, agoraTexto } from "@/domain/relogio";
import type { Aula } from "@/domain/types";
import { addDays } from "@/lib/money";
import { btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { diaLabel, nomeInstrutor, nomeCurto } from "./shared";

type Acao = "desmarcar" | "remarcar" | "instrutor";

/** Janela de impedimentos da viagem: mostra as aulas do instrutor no período e as saídas (desmarcar, remarcar, outro instrutor). */
export function ResolverViagem({ dados, semProgramaId, rotuloPronto = "Programar viagem", onTrocarMotorista, onPronto, onFechar }: { dados: DadosPrograma; /** Ao alterar uma viagem existente: a agenda é simulada sem a versão antiga dela. */ semProgramaId?: string; rotuloPronto?: string; onTrocarMotorista: (id: string) => void; onPronto: () => void; onFechar: () => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const conflitos = conflitosViagem(state, dados);
  const instrutores = state.funcionarios.filter((f) => f.ativo && f.cargo === "instrutor");
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [aberta, setAberta] = useState<{ id: string; acao: Acao } | null>(null);
  const [motivo, setMotivo] = useState("Remanejamento de aula");
  const [manual, setManual] = useState({ data: "", hora: "" });
  const aoDizer = (r: { ok: boolean; erro?: string }, t: string) => setMsg(r.ok ? { t, ok: true } : { t: (r as { erro: string }).erro, ok: false });
  const nomeAluno = (id: string) => state.alunos.find((a) => a.id === id)?.nome ?? "—";
  const veiculoDe = (a: Aula) => { const v = state.frota.veiculos.find((x) => x.id === a.veiculoId); return v ? nomeCurto(v) : "—"; };
  const doInstrutor = conflitos.filter((c) => c.motivo !== "veiculo");
  const nomes = [...new Set(doInstrutor.map((c) => nomeInstrutor(state, c.instrutorId)))].join(" e ");
  const motoristasLivres = instrutores.filter((i) => i.id !== dados.motoristaIdaId && conflitosViagem(state, { ...dados, motoristaIdaId: i.id, motoristaVoltaId: undefined }).every((c) => c.motivo === "veiculo"));
  const titulo = conflitos.length === 0 ? "Tudo livre para a viagem" : doInstrutor.length && nomes ? `${nomes} tem aula durante a viagem` : "O veículo da viagem tem aula marcada";

  // a agenda como ficaria COM a viagem programada: base para achar outro horário/instrutor para cada aula
  const sim = useMemo(() => { const r = programarViagem(semProgramaId ? semPrograma(state, semProgramaId) : state, { ...dados, ignorarAulas: true }); return r.ok ? r.state : null; }, [state, dados, semProgramaId]);

  const sugestoes = (a: Aula) => {
    if (!sim) return [];
    const horas = horariosDaGrade(sim, a.veiculoId, "padrao");
    const r: { data: string; hora: string }[] = [];
    for (let i = 0; i <= 14 && r.length < 8; i++) {
      const data = addDays(a.data < HOJE ? HOJE : a.data, i);
      for (const hora of horas) {
        if (data === a.data && hora === a.hora) continue;
        if (data === HOJE && `${data} ${hora}` <= agoraTexto()) continue;
        if (conferirMover(sim, a.id, { data, hora, hoje: HOJE, porId: u.id, autorizadoPorId: u.gerencia ? u.id : undefined }).length === 0) { r.push({ data, hora }); if (r.length >= 8) break; }
      }
    }
    return r;
  };
  const outrosInstrutores = (a: Aula) => instrutores.filter((i) => i.id !== a.instrutorId).map((i) => ({ i, lista: sim ? conferirMover(sim, a.id, { data: a.data, hora: a.hora, instrutorId: i.id, hoje: HOJE, porId: u.id, autorizadoPorId: u.gerencia ? u.id : undefined }) : ["Não foi possível simular a viagem."] }));

  const desmarcar = (a: Aula) => aoDizer(run((s) => cancelarAula(s, a.id, { agora: agoraTexto(), justificativa: motivo, porId: u.id, autorizadoPorId: u.gerencia ? u.id : undefined })), `Aula de ${nomeAluno(a.alunoId).split(" ")[0]} desmarcada. O crédito foi devolvido.`);
  const mover = (a: Aula, data: string, hora: string, instrutorId?: string) => {
    const r = run((s) => moverAula(s, a.id, { data, hora, instrutorId, agora: agoraTexto(), hoje: HOJE, porId: u.id, autorizadoPorId: u.gerencia ? u.id : undefined, confirmarOutraCidade: true }));
    aoDizer(r, instrutorId ? `Aula de ${nomeAluno(a.alunoId).split(" ")[0]} passou para ${nomeInstrutor(state, instrutorId)}.` : `Aula de ${nomeAluno(a.alunoId).split(" ")[0]} remarcada para ${diaLabel(data)} às ${hora}.`);
  };
  const abrir = (id: string, acao: Acao) => { setMsg(null); setAberta(aberta?.id === id && aberta.acao === acao ? null : { id, acao }); setManual({ data: "", hora: "" }); };
  const tab = (ativo: boolean) => `rounded-lg border px-3 py-1.5 text-sm font-medium ${ativo ? "border-orange-500 bg-orange-500 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`;

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 pt-[6vh] backdrop-blur-[2px]" role="dialog" aria-modal aria-label="Impedimentos da viagem" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
          <div>
            <p className="text-base font-semibold text-slate-900">{titulo}</p>
            <p className="text-xs text-slate-500">{dados.origem} → {dados.destino} · {diaLabel(dados.saida.slice(0, 10))} às {dados.saida.slice(11, 16)}{dados.retorno ? ` · volta ${dados.retorno.slice(11, 16)}` : ""}</p>
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"><X className="h-5 w-5" /></button>
        </div>

        <div className="max-h-[72vh] space-y-4 overflow-y-auto p-5">
          {msg && <p role="status" className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.t}</p>}

          {conflitos.length === 0 && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Nenhuma aula atrapalha a viagem. Já pode programar.</p>}

          {doInstrutor.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Ou troque quem leva a viagem</p>
              {motoristasLivres.length === 0 ? <p className="mt-1 text-sm text-slate-600">Nenhum outro instrutor está livre nesse período.</p> : (
                <div className="mt-2 flex flex-wrap gap-1.5">{motoristasLivres.map((i) => <button key={i.id} type="button" className={btn2Cls} onClick={() => { onTrocarMotorista(i.id); setMsg({ t: `Quem leva a viagem agora é ${i.nome.split(" ")[0]}.`, ok: true }); }}>Passar a viagem para {i.nome.split(" ")[0]}</button>)}</div>
              )}
            </div>
          )}

          <ul className="space-y-3">
            {conflitos.map(({ aula: a, motivo: mot }) => {
              const ab = aberta?.id === a.id ? aberta.acao : null;
              return (
                <li key={a.id} className="rounded-xl border border-red-200 bg-red-50/40 p-3">
                  <p className="text-sm"><strong>{diaLabel(a.data)} · {a.hora}</strong> — {nomeAluno(a.alunoId)}</p>
                  <p className="text-xs text-slate-600">{veiculoDe(a)} · {a.cidade} · instrutor {nomeInstrutor(state, a.instrutorId)}</p>
                  <p className="text-xs font-medium text-red-700">{mot === "veiculo" ? "O carro vai viajar nesse horário." : mot === "instrutor" ? `${nomeInstrutor(state, a.instrutorId)} estará na viagem nesse horário.` : "O carro e o instrutor estarão na viagem nesse horário."}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className={tab(ab === "remarcar")} onClick={() => abrir(a.id, "remarcar")}>Remarcar outro dia/horário</button>
                    {mot === "instrutor" && <button type="button" className={tab(ab === "instrutor")} onClick={() => abrir(a.id, "instrutor")}>Passar para outro instrutor</button>}
                    <button type="button" className={tab(ab === "desmarcar")} onClick={() => abrir(a.id, "desmarcar")}>Desmarcar</button>
                  </div>

                  {ab === "remarcar" && (
                    <div className="mt-3 space-y-3 rounded-lg bg-white p-3">
                      {sugestoes(a).length === 0 ? <p className="text-sm text-slate-600">Não achei horário livre nos próximos 14 dias com o mesmo veículo. Tente outro instrutor ou desmarque.</p> : (<>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Próximos horários livres</p>
                        <div className="flex flex-wrap gap-1.5">{sugestoes(a).map((x) => <button key={x.data + x.hora} type="button" className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-sm font-medium tabular-nums text-emerald-800 hover:bg-emerald-100" onClick={() => mover(a, x.data, x.hora)}>{diaLabel(x.data)} · {x.hora}</button>)}</div>
                      </>)}
                      <div className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3">
                        <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Outro dia</span><input type="date" className={`${inputCls} !w-40`} min={HOJE} value={manual.data} onChange={(e) => setManual({ ...manual, data: e.target.value })} /></label>
                        <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Horário</span>
                          <select className={`${inputCls} !w-28`} value={manual.hora} onChange={(e) => setManual({ ...manual, hora: e.target.value })}><option value="">—</option>{horariosDaGrade(state, a.veiculoId, "padrao").map((h) => <option key={h} value={h}>{h}</option>)}</select>
                        </label>
                        <button type="button" className={btnCls} disabled={!manual.data || !manual.hora} onClick={() => mover(a, manual.data, manual.hora)}>Remarcar</button>
                      </div>
                      {manual.data && manual.hora && sim && (() => { const l = conferirMover(sim, a.id, { data: manual.data, hora: manual.hora, hoje: HOJE, porId: u.id, autorizadoPorId: u.gerencia ? u.id : undefined }); return l.length ? <ul className="space-y-1 text-sm text-red-700">{l.map((m) => <li key={m}>• {m}</li>)}</ul> : <p className="text-sm text-emerald-700">Esse horário está livre.</p>; })()}
                    </div>
                  )}

                  {ab === "instrutor" && (
                    <div className="mt-3 space-y-2 rounded-lg bg-white p-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Mesmo dia e horário, com outro instrutor</p>
                      <ul className="divide-y divide-slate-100">
                        {outrosInstrutores(a).map(({ i, lista }) => (
                          <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                            <span><strong>{i.nome.split(" ")[0]}</strong> {lista.length === 0 ? <span className="text-xs text-emerald-700">livre{sim && avisoInstrutor(sim, i.id, a.veiculoId, a.data, a.hora) ? " · mora em outra cidade" : ""}</span> : <span className="text-xs text-slate-500">— {lista[0]}</span>}</span>
                            <button type="button" className={lista.length === 0 ? btnCls : btn2Cls} disabled={lista.length > 0} onClick={() => mover(a, a.data, a.hora, i.id)}>Passar para {i.nome.split(" ")[0]}</button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {ab === "desmarcar" && (
                    <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg bg-white p-3">
                      <label className="block min-w-48 flex-1"><span className="mb-1 block text-xs font-medium text-slate-600">Motivo</span>
                        <select className={inputCls} value={motivo} onChange={(e) => setMotivo(e.target.value)}>{MOTIVOS_DESMARCAR.map((m) => <option key={m} value={m}>{m}</option>)}</select>
                      </label>
                      <button type="button" className={btnCls} onClick={() => desmarcar(a)}>Desmarcar aula</button>
                      <p className="w-full text-[11px] text-slate-500">O crédito volta para o aluno, que pode marcar de novo depois.</p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
          <p className="text-xs text-slate-500">{conflitos.length ? `${conflitos.length} impedimento(s) para resolver` : "Sem impedimentos"}</p>
          <div className="flex gap-2"><button type="button" className={btn2Cls} onClick={onFechar}>Voltar</button><button type="button" className={btnCls} disabled={conflitos.length > 0} onClick={onPronto}>{rotuloPronto}</button></div>
        </div>
      </div>
    </div>
  );
}
