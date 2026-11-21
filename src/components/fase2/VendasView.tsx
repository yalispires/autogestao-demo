"use client";
import { useState } from "react";
import { Badge, Card, Chips, Mais, PageHeader, Simulado } from "@/components/ui";
import { CampoBusca, MaisResultados, useBusca } from "@/components/Busca";
import { alterarAutoria } from "@/domain/engine";
import { HOJE } from "@/domain/relogio";
import { brl, fmtData, primeiroNome } from "@/lib/money";
import { Aviso, btn2Cls, btnCls, inputCls, nomeFunc, useStore } from "./store";

/** Autoria das vendas: só gestor e gerente. Quem vendeu cada compra e a alteração auditada dessa autoria. */
export function VendasView() {
  const { state, run } = useStore();
  const ativos = state.funcionarios.filter((x) => x.ativo);
  const nomes = ativos.map((x) => ({ id: x.id, label: primeiroNome(x.nome) }));
  const aprovadores = ativos.filter((x) => x.cargo === "gerente" || x.cargo === "gestor").map((x) => ({ id: x.id, label: primeiroNome(x.nome) }));
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [aut, setAut] = useState<{ id: string; novo: string; just: string; ap: string } | null>(null);
  const busca = useBusca(state.vendas, (v) => { const a = state.alunos.find((x) => x.id === v.alunoId); return [a?.nome, a?.cpf, a?.codigo, v.id]; });

  return (
    <div className="space-y-4">
      <PageHeader titulo="Autoria das vendas" subtitulo="Quem vendeu cada compra. Alterações exigem justificativa e aprovação, e ficam registradas." />
      <Simulado>Quem recebeu no caixa não ganha automaticamente o crédito comercial. Taxas oficiais ficam fora do valor comercial.</Simulado>
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      <Card title={`Vendas registradas (${state.vendas.length})`}>
        <div className="mb-3"><CampoBusca b={busca} placeholder="Nome, CPF ou ID do aluno, ou nº da venda" /></div>
        <ul className="divide-y divide-slate-100">
          {[...busca.visiveis].reverse().map((v) => (
            <li key={v.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{state.alunos.find((a) => a.id === v.alunoId)?.nome} <span className="font-mono text-xs font-normal text-slate-500">{state.alunos.find((a) => a.id === v.alunoId)?.codigo}</span> <span className="text-xs font-normal text-slate-500">{v.id} · {fmtData(v.criadaEm)}</span></p>
                  <p className="text-xs text-slate-500">Vendeu: {primeiroNome(nomeFunc(state, v.negociadorId))}{v.autoria.length > 0 ? " (autoria alterada)" : ""}</p>
                </div>
                <div className="flex items-center gap-2"><Badge tom={v.tipo === "matricula_completa" ? "info" : "baixa"}>{v.tipo === "matricula_completa" ? "Matrícula" : "Rápida"}</Badge><strong>{brl(v.comercialCents)}</strong></div>
              </div>
              <div className="mt-2">
                <Mais resumo="Detalhes e autoria">
                  <p className="text-xs">Taxas (repasse): {brl(v.taxasCents)} · Concluiu: {nomeFunc(state, v.operadorId)} · Recebeu: {nomeFunc(state, v.caixaId)}{v.participantesIds.length ? ` · Participou: ${v.participantesIds.map((p) => nomeFunc(state, p)).join(", ")}` : ""}</p>
                  {v.pagamento && <p className="text-xs">Pagamento combinado: entrada {brl(v.pagamento.entradaCents)} ({v.pagamento.entradaForma}) + {v.pagamento.parcelas}x ({v.pagamento.restanteForma})</p>}
                  <button className={`${btn2Cls} !py-1`} onClick={() => setAut({ id: v.id, novo: "", just: "", ap: "" })}>Alterar autoria</button>
                  {aut?.id === v.id && (
                    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                      <p className="text-xs text-slate-500">Novo negociador</p>
                      <Chips small label="Novo negociador" value={aut.novo || null} onChange={(x) => setAut({ ...aut, novo: x })} options={nomes} />
                      <input className={inputCls} placeholder="Justificativa" value={aut.just} onChange={(e) => setAut({ ...aut, just: e.target.value })} />
                      <p className="text-xs text-slate-500">Aprovador (gerente/gestor)</p>
                      <Chips small label="Aprovador" value={aut.ap || null} onChange={(x) => setAut({ ...aut, ap: x })} options={aprovadores} />
                      <div className="flex gap-2">
                        <button className={btnCls} onClick={() => { const r = run((s) => alterarAutoria(s, aut.id, aut.novo, aut.just, aut.ap, HOJE)); setMsg(r.ok ? { t: "Autoria alterada e auditada.", ok: true } : { t: r.erro, ok: false }); if (r.ok) setAut(null); }}>Confirmar</button>
                        <button className={btn2Cls} onClick={() => setAut(null)}>Cancelar</button>
                      </div>
                    </div>
                  )}
                </Mais>
              </div>
            </li>
          ))}
        </ul>
        <MaisResultados b={busca} />
      </Card>
    </div>
  );
}
