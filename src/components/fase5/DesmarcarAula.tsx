"use client";
import { useEffect, useState } from "react";
import { Chips } from "@/components/ui";
import { DIAS_SEMANA } from "@/domain/agenda";
import { MOTIVOS_DO_ALUNO, desmarcarPeloAluno, pedirExcecaoDesmarcar, situacaoDesmarcar } from "@/domain/portalAluno";
import { agoraTexto } from "@/domain/relogio";
import type { Aula } from "@/domain/types";
import { diaSemana } from "@/lib/tempo";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";

const quando = (limite: string) => `${DIAS_SEMANA[diaSemana(limite.slice(0, 10))]} ${limite.slice(8, 10)}/${limite.slice(5, 7)} às ${limite.slice(11, 16)}`;

/** Desmarcar (ou pedir exceção) uma aula, pelo portal do aluno. Mostra até quando dá e explica quando o prazo acabou. */
export function DesmarcarAula({ aula, alunoId, onFeito }: { aula: Aula; alunoId: string; onFeito: (mensagem: string) => void }) {
  const { state, run } = useStore();
  // A hora de agora só existe no navegador (a pré-renderização do servidor não pode ler o relógio): começa vazia.
  const [agora, setAgora] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAgora(agoraTexto());
    const t = setInterval(() => setAgora(agoraTexto()), 30000);
    return () => clearInterval(t);
  }, []);
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [obs, setObs] = useState("");
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });

  if (!agora) return null;
  const sit = situacaoDesmarcar(state, aula, agora);
  if (sit.estado === "desligado" || sit.estado === "passou") return null;
  const pedido = state.pendencias.some((p) => p.status !== "concluida" && p.status !== "cancelada" && p.descricao?.includes(`[aula ${aula.id}]`));
  const liberado = sit.estado === "liberado";

  const confirmar = () => {
    const d = { aulaId: aula.id, alunoId, motivo, obs, agora: agoraTexto() };
    const r = run((s) => (liberado ? desmarcarPeloAluno(s, d) : pedirExcecaoDesmarcar(s, d)));
    if (!r.ok) { setMsg({ t: r.erro, ok: false }); return; }
    setAberto(false); setMotivo(""); setObs("");
    onFeito(liberado ? "Aula desmarcada. O horário foi liberado e a secretaria foi avisada." : "Pedido de exceção enviado. A secretaria vai responder.");
  };

  return (
    <div className="mt-2 w-full space-y-2">
      {!aberto && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">
            {liberado
              ? <>Você pode desmarcar até <strong className="text-slate-700">{quando(sit.limite)}</strong>{sit.ajustado ? " (a autoescola não funciona no fim de semana)" : ""}.</>
              : pedido ? <strong className="text-amber-800">Pedido de exceção enviado: a secretaria vai responder.</strong> : <>O prazo para desmarcar acabou ({quando(sit.limite)}). Se for urgente, peça uma exceção.</>}
          </p>
          {(liberado || !pedido) && <button type="button" className={btn2Cls} onClick={() => { setAberto(true); setMsg({ t: "", ok: false }); }}>{liberado ? "Desmarcar" : "Pedir exceção"}</button>}
        </div>
      )}
      {aberto && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-sm font-medium text-slate-800">{liberado ? "Desmarcar esta aula" : "Pedir exceção para desmarcar"}</p>
          <Chips label="Motivo" value={motivo || null} onChange={setMotivo} options={MOTIVOS_DO_ALUNO.map((m) => ({ id: m.id, label: m.nome }))} />
          <input className={inputCls} placeholder="Quer explicar melhor? (opcional)" aria-label="Explicação" maxLength={200} value={obs} onChange={(e) => setObs(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnCls} disabled={!motivo} onClick={confirmar}>{liberado ? "Confirmar desmarcação" : "Enviar pedido"}</button>
            <button type="button" className={btn2Cls} onClick={() => setAberto(false)}>Voltar</button>
          </div>
        </div>
      )}
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
    </div>
  );
}
