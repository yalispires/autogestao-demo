"use client";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Badge, Card, Chips, Mais } from "@/components/ui";
import { CampoBusca, MaisResultados, useBusca } from "@/components/Busca";
import { filtrarPorBusca } from "@/lib/busca";
import { abertoRecebivel, gavetaDoCaixa, confirmarMovimento, depositarBanco, entregarCofre, pendenteDe, rejeitarMovimento, saldoConta } from "@/domain/finance";
import { HOJE } from "@/domain/relogio";
import { brl } from "@/lib/money";
import { resumoDoCaixa } from "@/domain/despesas";
import { Aviso, btn2Cls, btnCls, nomeFunc, useStore } from "@/components/fase2/store";
import { ReceberPanel, data, nomeAluno, nomeConta, useUsuarioAtual } from "./shared";
import { DespesasDoDia } from "./DespesasDoDia";
import { NotaDoDia, RelatorioDoDia, Sangria } from "./CaixaDia";
import { ConferenciaEnvelope } from "./ConferenciaEnvelope";

const FILTROS = [{ id: "venc", label: "Vencidos" }, { id: "hoje", label: "Hoje" }, { id: "prox", label: "A vencer" }, { id: "todos", label: "Todos" }] as const;

export function CaixaView() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const caixas = state.fin.contas.filter((c) => c.tipo === "caixa" && c.ativa !== false && (u.gerencia || c.donoId === u.id));
  // O caixa escolhido vale só se ainda existir nesta lista (os dados salvos carregam depois da primeira tela).
  const [caixaSel, setCaixaId] = useState("");
  const caixaId = caixas.find((c) => c.id === caixaSel)?.id ?? caixas[0]?.id ?? "";
  const cofreId = state.fin.contas.find((c) => c.tipo === "cofre" && c.ativa !== false)?.id ?? "COFRE";
  const bancoId = state.fin.contas.find((c) => c.tipo === "banco" && c.ativa !== false)?.id ?? "";
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["id"]>("venc");
  const [abrir, setAbrir] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const out = (r: { ok: boolean; erro?: string }, t: string) => setMsg(r.ok ? { t, ok: true } : { t: (r as { erro: string }).erro, ok: false });

  const pendentes = state.fin.movimentos.filter((m) => !m.confirmado && !m.rejeitado && m.tipo === "entrada");
  const abertos = state.fin.recebiveis.filter((r) => abertoRecebivel(r) - pendenteDe(state, r.id) > 0).filter((r) =>
    filtro === "todos" ? true : filtro === "venc" ? r.vencimento < HOJE : filtro === "hoje" ? r.vencimento === HOJE : r.vencimento > HOJE,
  ).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const alunoDe = (alunoId?: string) => state.alunos.find((a) => a.id === alunoId);
  const busca = useBusca(abertos, (r) => { const a = alunoDe(r.alunoId); return [a?.nome, a?.cpf, a?.codigo]; });
  // Sem pesquisa, mostra TODOS os pendentes (Pix/cartão a confirmar não podem ficar escondidos); com pesquisa, filtra.
  const pesq = filtrarPorBusca(pendentes, busca.q, (m) => { const a = alunoDe(state.fin.recebiveis.find((r) => r.id === m.recebivelId)?.alunoId); return [a?.nome, a?.cpf, a?.codigo]; });
  const pendentesVis = pesq.modo === "curto" ? pendentes : pesq.resultados;
  const envelopes = state.fin.fechamentos.filter((f) => f.status !== "depositado").concat(state.fin.fechamentos.filter((f) => f.status === "depositado").slice(-2));
  const gaveta = gavetaDoCaixa(state, caixaId);
  const resumo = resumoDoCaixa(state, caixaId, HOJE);
  const sangriasHoje = state.fin.fechamentos.filter((f) => f.contaId === caixaId && f.data === HOJE && f.sangria).reduce((a, f) => a + f.valorEnvelopeCents, 0);
  const [painel, setPainel] = useState<"mov" | "sangria" | "conf" | null>(null);

  if (!caixaId) return <div className="space-y-4"><h1 className="text-2xl font-semibold tracking-tight text-slate-900">{u.gerencia ? "Caixas" : "Meu caixa"}</h1><p className="text-sm text-slate-500">Nenhum caixa cadastrado para você.</p></div>;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{u.gerencia ? "Caixas" : "Meu caixa"}</h1>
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
          {u.gerencia && <button type="button" aria-pressed={painel === "conf"} className={painel === "conf" ? btnCls : btn2Cls} onClick={() => setPainel(painel === "conf" ? null : "conf")}><Icone nome="clipboard-check" className="h-4 w-4 shrink-0" /> Conferir envelope</button>}
          <button type="button" aria-pressed={painel === "sangria"} className={painel === "sangria" ? btnCls : btn2Cls} onClick={() => setPainel(painel === "sangria" ? null : "sangria")}><Icone nome="lock" className="h-4 w-4 shrink-0" /> Fazer sangria</button>
        </div>
      </Card>
      {painel === "conf" && <ConferenciaEnvelope caixaId={caixaId} onMsg={(t, ok) => setMsg({ t, ok })} />}
      {painel === "sangria" && <Sangria caixaId={caixaId} onFeita={(t, ok) => { setMsg({ t, ok }); if (ok) setPainel("mov"); }} />}
      {painel === "mov" && (<>
        <RelatorioDoDia caixaId={caixaId} />
        <DespesasDoDia caixaId={caixaId} aberto semLista />
        <NotaDoDia caixaId={caixaId} onMsg={(t, ok) => setMsg({ t, ok })} />
      </>)}

      {/* 4. Receber */}
      <Mais resumo="Receber de um aluno">
      <CampoBusca b={busca} placeholder="Nome, CPF ou ID do aluno" />
      <Card title="Receber de um aluno" action={<Chips small label="Filtro" value={filtro} onChange={setFiltro} options={FILTROS.map((f) => ({ id: f.id, label: f.label }))} />}>
        {busca.modo !== "curto" && busca.achados === 0 && <p className="text-sm text-slate-500">Nada neste filtro/pesquisa.</p>}
        <ul className="divide-y divide-slate-100">
          {busca.visiveis.map((r) => (
            <li key={r.id} className="py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{nomeAluno(state, r.alunoId)} <span className="text-xs font-normal text-slate-500">{r.descricao}</span></p>
                  <p className="text-xs text-slate-500">vence {data(r.vencimento)} {r.vencimento < HOJE && <Badge tom="alta">vencida</Badge>}</p>
                </div>
                <div className="flex items-center gap-2"><strong>{brl(abertoRecebivel(r) - pendenteDe(state, r.id))}</strong><button className={btnCls} onClick={() => setAbrir(abrir === r.id ? null : r.id)}>Receber</button></div>
              </div>
              {abrir === r.id && <ReceberPanel r={r} onDone={() => setAbrir(null)} />}
            </li>
          ))}
        </ul>
        <MaisResultados b={busca} />
      </Card>
      </Mais>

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

      {/* 5. Envelopes e cofre (conferência) */}
      <Mais resumo={`Envelopes e cofre (${state.fin.fechamentos.filter((f) => f.status === "lacrado").length} lacrado(s) · cofre ${brl(saldoConta(state, cofreId))})`}>
        {envelopes.length === 0 && <p className="text-sm text-slate-500">Nenhum envelope ainda.</p>}
        <ul className="divide-y divide-slate-100">
          {envelopes.map((f) => (
            <li key={f.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{nomeConta(state, f.contaId)} · {brl(f.valorEnvelopeCents)} <span className="text-xs font-normal text-slate-500">{data(f.data)}</span></p>
                <Badge tom={f.status === "lacrado" ? "media" : f.status === "no_cofre" ? "info" : "ok"}>{f.status === "no_cofre" ? "no cofre" : f.status}</Badge>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {f.status === "lacrado" && (f.fechadoPorId === u.id
                  ? <span className="text-xs text-slate-500">Aguardando conferência por outra pessoa.</span>
                  : <button className={btnCls} onClick={() => out(run((s) => entregarCofre(s, { fechamentoId: f.id, conferenteId: u.id, hoje: HOJE })), "Envelope conferido e guardado no cofre.")}>Conferir e levar ao cofre</button>)}
                {f.status === "no_cofre" && u.gerencia && <button className={btnCls} onClick={() => out(run((s) => depositarBanco(s, { fechamentoId: f.id, bancoId, hoje: HOJE, usuarioId: u.id })), "Depósito registrado.")}><Icone nome="landmark" className="h-4 w-4" /> Depositar no banco</button>}
              </div>
              <p className="mt-1 text-xs text-slate-500">Esperado {brl(f.esperadoCents)} · contado {brl(f.contadoCents)} · diferença {brl(f.diferencaCents)}{f.justificativa ? ` (${f.justificativa})` : ""} · fechado por {nomeFunc(state, f.fechadoPorId)}</p>
            </li>
          ))}
        </ul>
      </Mais>
    </div>
  );
}
