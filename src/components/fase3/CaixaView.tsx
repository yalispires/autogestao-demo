"use client";
import { parteDe } from "@/lib/destinos";
import { veUnidade } from "@/domain/permissoes";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Badge, Card, Chips } from "@/components/ui";
import { gavetaDoCaixa, confirmarMovimento, rejeitarMovimento } from "@/domain/finance";
import { HOJE } from "@/domain/relogio";
import { brl } from "@/lib/money";
import { resumoDoCaixa } from "@/domain/despesas";
import { Aviso, btn2Cls, btnCls, useStore } from "@/components/fase2/store";
import { data, nomeAluno, nomeConta, useUsuarioAtual } from "./shared";
import { DespesasDoDia } from "./DespesasDoDia";
import { ReceberDeAluno } from "./ReceberDeAluno";
import { NotaDoDia, RelatorioDoDia, Sangria } from "./CaixaDia";
import { ConferenciaEnvelope } from "./ConferenciaEnvelope";

/** Depois da sangria a tela do caixa é montada de novo, como num F5; só o aviso de que deu certo permanece. */
export function CaixaView() {
  const { setIntencao } = useStore();
  const [recarga, setRecarga] = useState({ vez: 0, aviso: "" });
  return <TelaDoCaixa key={recarga.vez} avisoInicial={recarga.aviso} onRecarregar={(aviso) => { setIntencao(null); setRecarga({ vez: recarga.vez + 1, aviso }); window.scrollTo({ top: 0 }); }} />;
}

function TelaDoCaixa({ avisoInicial, onRecarregar }: { avisoInicial: string; onRecarregar: (aviso: string) => void }) {
  const { state, run, intencao } = useStore();
  const u = useUsuarioAtual();
  const caixas = state.fin.contas.filter((c) => c.tipo === "caixa" && c.ativa !== false && (c.donoId === u.id || (u.gerencia && veUnidade(state, u.id, c.unidade))));
  // O caixa escolhido vale só se ainda existir nesta lista (os dados salvos carregam depois da primeira tela).
  const [caixaSel, setCaixaId] = useState(() => (parteDe(intencao, "caixa", 0) === "conta" ? parteDe(intencao, "caixa", 1) : ""));
  const caixaId = caixas.find((c) => c.id === caixaSel)?.id ?? caixas.find((c) => c.donoId === u.id)?.id ?? caixas[0]?.id ?? "";
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: avisoInicial, ok: !!avisoInicial });
  const out = (r: { ok: boolean; erro?: string }, t: string) => setMsg(r.ok ? { t, ok: true } : { t: (r as { erro: string }).erro, ok: false });

  const pendentes = state.fin.movimentos.filter((m) => !m.confirmado && !m.rejeitado && m.tipo === "entrada" && veUnidade(state, u.id, m.unidade));
  const pendentesVis = pendentes;
  const gaveta = gavetaDoCaixa(state, caixaId);
  const resumo = resumoDoCaixa(state, caixaId, HOJE);
  const sangriasHoje = state.fin.fechamentos.filter((f) => f.contaId === caixaId && f.data === HOJE && f.sangria).reduce((a, f) => a + f.valorEnvelopeCents, 0);
  const [painel, setPainel] = useState<"mov" | "sangria" | "conf" | null>(null);

  if (!caixaId) return <div className="space-y-4"><h1 className="text-2xl font-semibold tracking-tight text-[#c2410c]">{u.gerencia ? "Caixas" : "Meu caixa"}</h1><p className="text-sm text-slate-500">Nenhum caixa cadastrado para você.</p></div>;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight text-[#c2410c]">{u.gerencia ? "Caixas" : "Meu caixa"}</h1>
      {caixas.length > 1 && <Chips label="Caixa" value={caixaId} onChange={setCaixaId} options={caixas.map((c) => ({ id: c.id, label: c.nome.replace("Caixa — ", "") }))} />}
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      {/* 2. O dia: dois botões */}
      <Card title="Hoje" action={<span className="text-xs text-slate-500">{data(HOJE)}</span>}>
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div><p className="text-xs text-slate-500">Na gaveta agora</p><p className="text-xl font-bold tabular-nums text-slate-900">{brl(gaveta)}</p></div>
          <div><p className="text-xs text-slate-500">Recebido hoje</p><p className="text-lg font-semibold tabular-nums">{brl(resumo.totalCents)}</p></div>
          <div><p className="text-xs text-slate-500">Despesas</p><p className="text-lg font-semibold tabular-nums">{brl(resumo.despesasCents)}</p></div>
          <div><p className="text-xs text-slate-500">Já retirado (sangria)</p><p className="text-lg font-semibold tabular-nums">{brl(sangriasHoje)}</p></div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" aria-pressed={painel === "mov"} className={painel === "mov" ? btnCls : btn2Cls} onClick={() => setPainel(painel === "mov" ? null : "mov")}><Icone nome="clipboard-list" className="h-4 w-4 shrink-0" /> Ver movimentações</button>
          {u.pode("conferir_envelopes") && <button type="button" aria-pressed={painel === "conf"} className={painel === "conf" ? btnCls : btn2Cls} onClick={() => setPainel(painel === "conf" ? null : "conf")}><Icone nome="clipboard-check" className="h-4 w-4 shrink-0" /> Conferir envelope</button>}
          <button type="button" aria-pressed={painel === "sangria"} className={painel === "sangria" ? btnCls : btn2Cls} onClick={() => setPainel(painel === "sangria" ? null : "sangria")}><Icone nome="lock" className="h-4 w-4 shrink-0" /> Fazer sangria</button>
        </div>
      </Card>
      {intencao === "caixa:receber" && <ReceberDeAluno />}
      {painel === "conf" && <ConferenciaEnvelope caixaId={caixaId} onMsg={(t, ok) => setMsg({ t, ok })} />}
      {painel === "sangria" && <Sangria caixaId={caixaId} onFeita={(t, ok) => { if (ok) onRecarregar(t); else setMsg({ t, ok }); }} />}
      {painel === "mov" && (<>
        <RelatorioDoDia caixaId={caixaId} />
        <DespesasDoDia caixaId={caixaId} aberto semLista />
        <NotaDoDia caixaId={caixaId} onMsg={(t, ok) => setMsg({ t, ok })} />
      </>)}

      {/* 4. Receber */}

      {u.pode("confirmar_recebimentos") && pendentesVis.length > 0 && (
        <Card title={`Aguardando confirmação (${pendentesVis.length})`}>
          <ul className="divide-y divide-slate-100">
            {pendentesVis.map((m) => {
              const rb = state.fin.recebiveis.find((r) => r.id === m.recebivelId);
              return (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div><p className="text-sm font-medium">{rb ? nomeAluno(state, rb.alunoId) : "—"} · {brl(m.valorCents)}</p><p className="text-xs text-slate-500">{m.descricao} → {nomeConta(state, m.contaDestinoId)} · {data(m.data)}</p></div>
                  {u.pode("confirmar_recebimentos") ? (
                    <div className="flex gap-2">
                      <button className={btnCls} onClick={() => out(run((s) => confirmarMovimento(s, m.id, u.id)), "Recebimento confirmado: valor entrou na conta.")}>Confirmar</button>
                      <button className={btn2Cls} onClick={() => out(run((s) => rejeitarMovimento(s, m.id, u.id)), "Recebimento rejeitado (não caiu).")}>Não caiu</button>
                    </div>
                  ) : <Badge tom="media">aguarda gerente/gestor</Badge>}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
