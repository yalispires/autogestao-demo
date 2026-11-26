"use client";
import { HOJE } from "@/domain/relogio";
import { X } from "lucide-react";
import { useState } from "react";
import { alterarPrograma, conflitosViagem, dadosDoPrograma, programarViagem, resumoDeslocamento, semPrograma } from "@/domain/frota";
import { addMin } from "@/lib/tempo";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { ResolverViagem } from "./ResolverViagem";
import { diaLabel, nomeCurto } from "./shared";

const Campo = ({ rotulo, children }: { rotulo: string; children: React.ReactNode }) => <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">{rotulo}</span>{children}</label>;

/** Alterar uma viagem programada: horário de saída e de volta, quem leva, quem traz, atividade e observação. */
export function AlterarViagem({ programaId, onFechar, onSalvo }: { programaId: string; onFechar: () => void; onSalvo: (texto: string) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const atual = dadosDoPrograma(state, programaId);
  const instrutores = state.funcionarios.filter((f) => f.ativo && f.cargo === "instrutor");
  const [f, setF] = useState(() => ({
    data: atual?.saida.slice(0, 10) ?? "", hora: atual?.saida.slice(11, 16) ?? "",
    semVolta: !atual?.retorno, voltaData: atual?.retorno?.slice(0, 10) ?? "", voltaHora: atual?.retorno?.slice(11, 16) ?? "",
    ida: atual?.motoristaIdaId ?? "", volta: atual?.motoristaVoltaId ?? "", atividade: atual?.atividade ?? "", obs: atual?.obs ?? "",
  }));
  const [resolver, setResolver] = useState(false);
  const [erroSalvar, setErroSalvar] = useState("");
  if (!atual) return null;

  const dados = { ...atual, saida: `${f.data} ${f.hora}`, retorno: f.semVolta || !f.voltaData || !f.voltaHora ? undefined : `${f.voltaData} ${f.voltaHora}`, motoristaIdaId: f.ida, motoristaVoltaId: f.volta || undefined, atividade: f.atividade.trim() || undefined, obs: f.obs.trim() || undefined, usuarioId: u.id };
  const completo = !!f.data && !!f.hora && !!f.ida && (f.semVolta || (!!f.voltaData && !!f.voltaHora));
  const base = semPrograma(state, programaId);
  const conferencia = completo ? programarViagem(base, { ...dados, ignorarAulas: true }) : null;
  const conflitos = completo ? conflitosViagem(state, dados) : [];
  const resumo = resumoDeslocamento(state, atual.origem ?? "", atual.destino);
  const chega = resumo && completo ? addMin(f.data, f.hora, resumo.minutos) : null;
  const veiculo = state.frota.veiculos.find((v) => v.id === atual.veiculoId);

  const salvar = () => {
    const r = run((s) => alterarPrograma(s, programaId, { saida: dados.saida, retorno: dados.retorno, motoristaIdaId: dados.motoristaIdaId, motoristaVoltaId: dados.motoristaVoltaId, atividade: dados.atividade, obs: dados.obs }, u.id));
    if (r.ok) { onSalvo("Viagem alterada."); onFechar(); } else setErroSalvar(r.erro);
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 pt-[6vh] backdrop-blur-[2px]" role="dialog" aria-modal aria-label="Alterar viagem" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
          <div><p className="text-base font-semibold text-slate-900">Alterar viagem</p><p className="text-xs text-slate-500">{veiculo ? nomeCurto(veiculo) : ""} · {atual.origem ?? ""} → {atual.destino}{resumo ? ` · ${resumo.km} km` : ""}</p></div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"><X className="h-5 w-5" /></button>
        </div>
        <div className="max-h-[72vh] space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Dia da saída"><input type="date" className={inputCls} min={u.pode("retroativo") ? undefined : HOJE} value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Campo>
            <Campo rotulo="Hora da saída"><input type="time" className={inputCls} value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} /></Campo>
          </div>
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
            <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" className="h-4 w-4 accent-orange-600" checked={f.semVolta} onChange={(e) => setF({ ...f, semVolta: e.target.checked })} /> Sem volta programada (o veículo fica no destino)</label>
            {!f.semVolta && (
              <div className="grid grid-cols-2 gap-3">
                <Campo rotulo="Volta: dia"><input type="date" className={inputCls} value={f.voltaData} min={f.data} onChange={(e) => setF({ ...f, voltaData: e.target.value })} /></Campo>
                <Campo rotulo="Volta: sai às"><input type="time" className={inputCls} value={f.voltaHora} onChange={(e) => setF({ ...f, voltaHora: e.target.value })} /></Campo>
              </div>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Quem leva">
              <select className={inputCls} value={f.ida} onChange={(e) => setF({ ...f, ida: e.target.value })}>{instrutores.map((i) => <option key={i.id} value={i.id}>{i.nome.split(" ").slice(0, 2).join(" ")}</option>)}</select>
            </Campo>
            {!f.semVolta && (
              <Campo rotulo="Quem traz de volta">
                <select className={inputCls} value={f.volta} onChange={(e) => setF({ ...f, volta: e.target.value })}><option value="">O mesmo</option>{instrutores.map((i) => <option key={i.id} value={i.id}>{i.nome.split(" ").slice(0, 2).join(" ")}</option>)}</select>
              </Campo>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="O que acontece no destino"><input className={inputCls} maxLength={60} value={f.atividade} onChange={(e) => setF({ ...f, atividade: e.target.value })} placeholder="Ex.: Prova 09:30–10:30" /></Campo>
            <Campo rotulo="Observação"><input className={inputCls} maxLength={120} value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} /></Campo>
          </div>

          {chega && f.hora && <p className="text-xs text-slate-500">Sai {diaLabel(f.data)} às {f.hora} e chega por volta das {chega.hora}.</p>}
          <Aviso msg={erroSalvar ?? ""} />
          {conferencia && !conferencia.ok && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{conferencia.erro}</p>}
          {conferencia?.ok && conflitos.length > 0 && <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">{conflitos.length} aula(s) atrapalham o novo horário. Clique em “Ver impedimentos” para resolver.</p>}
          {conferencia?.ok && conflitos.length === 0 && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">✓ Tudo certo para alterar.</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
          <button type="button" className={btn2Cls} onClick={onFechar}>Cancelar</button>
          <button type="button" className={btnCls} disabled={!conferencia?.ok} onClick={() => { setErroSalvar(""); if (conflitos.length) setResolver(true); else salvar(); }}>{conflitos.length ? "Ver impedimentos" : "Salvar alterações"}</button>
        </div>
      </div>
      {resolver && <ResolverViagem dados={dados} semProgramaId={programaId} rotuloPronto="Salvar alterações" onFechar={() => setResolver(false)} onTrocarMotorista={(id) => setF({ ...f, ida: id, volta: "" })} onPronto={() => { setResolver(false); salvar(); }} />}
    </div>
  );
}
