"use client";
import { useEffect, useState } from "react";
import { Icone } from "@/components/Icone";
import { btn2Cls, btnCls, useAbrirFicha, useStore } from "@/components/fase2/store";
import { candidatosParaHorario, type Candidato, type HorarioLivre } from "@/domain/encaixe";
import { agendaOperacional } from "@/domain/dashboards";
import { HOJE, agoraTexto } from "@/domain/relogio";
import { addDays } from "@/lib/money";
import { diaSemana } from "@/lib/tempo";

const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const quando = (d: string) => (d === HOJE ? "Hoje" : d === addDays(HOJE, 1) ? "Amanhã" : `${SEMANA[diaSemana(d)]}, ${dm(d)}`);

interface Vaga extends HorarioLivre { veiculo: string; candidatos: Candidato[]; semResposta: number }

function Pessoa({ c, vaga, onAgendar }: { c: Candidato; vaga: Vaga; onAgendar: () => void }) {
  const fone = c.telefone.replace(/\D/g, "");
  const texto = encodeURIComponent(`Olá, ${c.nome.split(" ")[0]}! Abriu um horário de aula ${quando(vaga.data).toLowerCase()} (${dm(vaga.data)}) às ${vaga.hora}. Quer ficar com ele?`);
  return (
    <li className="py-2">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm"><span className="font-medium text-slate-900">{c.nome}</span><span className="text-xs text-slate-500">{c.aulasDisponiveis} aula(s) a usar{c.ultimaAula ? ` · última em ${dm(c.ultimaAula)}` : " · ainda não fez aula"}</span></p>
      {c.avisoCurto && <p className="text-xs font-medium text-emerald-700">Aceita ser chamado em cima da hora</p>}
      {c.observacao && <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-900 text-pretty"><strong>Recado do aluno:</strong> {c.observacao}</p>}
      <div className="mt-1.5 flex flex-wrap gap-2">
        {fone && <a className={`${btn2Cls} !px-3 !py-1.5 !text-xs`} href={`https://wa.me/55${fone}?text=${texto}`} target="_blank" rel="noreferrer"><Icone nome="message" className="h-3.5 w-3.5" /> Chamar no WhatsApp</a>}
        <button type="button" className={`${btnCls} !px-3 !py-1.5 !text-xs`} onClick={onAgendar}>Marcar na ficha</button>
      </div>
    </li>
  );
}

/** Gaveta lateral com os horários livres (hoje e próximos 2 dias) e quem disse que quer encaixe neles. Não marca nada sozinha. */
function Gaveta({ unidade, inicial, onFechar }: { unidade?: string; inicial?: HorarioLivre; onFechar: () => void }) {
  const { state } = useStore();
  const abrirFicha = useAbrirFicha();
  const [agora] = useState(() => agoraTexto());
  const [verVazios, setVerVazios] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onFechar]);
  const nomeVeiculo = (id: string) => { const v = state.frota.veiculos.find((x) => x.id === id); return v ? `${v.modelo} ${v.placa}` : id; };
  const horaAgora = agora.slice(11, 16);
  const livres: HorarioLivre[] = inicial ? [inicial] : [0, 1, 2].flatMap((n) => {
    const data = addDays(HOJE, n);
    return agendaOperacional(state, { data, unidade }).mapa.flatMap((m) => m.horarios.filter((h) => h.estado === "livre" && (n > 0 || h.hora > horaAgora)).map((h) => ({ veiculoId: m.veiculoId, data, hora: h.hora })));
  }).sort((a, b) => `${a.data} ${a.hora}`.localeCompare(`${b.data} ${b.hora}`));
  const vagas: Vaga[] = livres.map((l) => ({ ...l, veiculo: nomeVeiculo(l.veiculoId), ...candidatosParaHorario(state, l, HOJE) }));
  const comGente = vagas.filter((v) => v.candidatos.length > 0);
  const mostrar = inicial || verVazios ? vagas : comGente;
  const semResposta = Math.max(0, ...vagas.map((v) => v.semResposta));

  return (
    <div className="fixed inset-0 z-[65] flex justify-end bg-slate-900/30" role="dialog" aria-modal aria-label="Interessados em encaixe" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="flex h-full w-full max-w-md flex-col overscroll-contain bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-4">
          <div><h2 className="text-lg font-semibold text-slate-900">Quem quer encaixe</h2><p className="text-xs text-slate-500">Só quem respondeu o questionário e pode usar o horário.</p></div>
          <button type="button" className={btn2Cls} onClick={onFechar} aria-label="Fechar"><Icone nome="x" className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-4">
          {mostrar.length === 0 && <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">{vagas.length === 0 ? "Nenhum horário livre hoje, amanhã e depois de amanhã." : "Ninguém interessado nos horários livres por enquanto."}</p>}
          <ul className="space-y-2">
            {mostrar.map((v) => (
              <li key={`${v.veiculoId}${v.data}${v.hora}`} className="rounded-2xl border border-slate-200">
                <details open={!!inicial || mostrar.length === 1} className="group">
                  <summary className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-orange-600">
                    <span className="min-w-0"><span className="block text-sm font-semibold capitalize text-slate-900">{quando(v.data)} às {v.hora}</span><span className="block truncate text-xs text-slate-500">{v.veiculo}</span></span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${v.candidatos.length ? "bg-orange-100 text-orange-800" : "bg-slate-100 text-slate-500"}`}>{v.candidatos.length} interessado(s)</span>
                  </summary>
                  <div className="border-t border-slate-100 px-3 pb-2">
                    {v.candidatos.length === 0 ? <p className="py-2 text-sm text-slate-500">Ninguém marcou esse dia e horário.</p> : <ul className="divide-y divide-slate-100">{v.candidatos.map((c) => <Pessoa key={c.alunoId} c={c} vaga={v} onAgendar={() => { onFechar(); abrirFicha(c.alunoId, "pratica"); }} />)}</ul>}
                  </div>
                </details>
              </li>
            ))}
          </ul>
          {!inicial && vagas.length > comGente.length && <button type="button" className="mt-3 w-full rounded-lg py-1.5 text-xs text-slate-500 underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" aria-expanded={verVazios} onClick={() => setVerVazios(!verVazios)}>{verVazios ? "Mostrar só com interessados" : `Ver também ${vagas.length - comGente.length} horário(s) sem interessado`}</button>}
          {semResposta > 0 && <p className="mt-3 text-xs text-slate-500">{semResposta} aluno(s) desta unidade já passaram na prova escrita e ainda não responderam o questionário. Peça pelo portal ou preencha na ficha (aba Prática).</p>}
        </div>
      </div>
    </div>
  );
}

/** Botão discreto que abre a gaveta. `inicial` abre direto num horário específico. */
export function BotaoEncaixe({ unidade, rotulo = "Quem quer encaixe" }: { unidade?: string; rotulo?: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-orange-300 hover:text-orange-800 focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => setAberto(true)}><Icone nome="users" className="h-3.5 w-3.5 text-orange-600" />{rotulo}</button>
      {aberto && <Gaveta unidade={unidade} onFechar={() => setAberto(false)} />}
    </>
  );
}
export { Gaveta as GavetaEncaixe };
