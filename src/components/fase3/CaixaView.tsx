"use client";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Badge, Card, Chips, Mais, Secao, Simulado, StatCard } from "@/components/ui";
import { CampoBusca, MaisResultados, useBusca } from "@/components/Busca";
import { filtrarPorBusca } from "@/lib/busca";
import { abertoRecebivel, abrirCaixa, statusCaixa, confirmarMovimento, depositarBanco, entregarCofre, fecharCaixa, pendenteDe, rejeitarMovimento, saldoConta } from "@/domain/finance";
import { HOJE } from "@/domain/relogio";
import { brl, parseBrl, toInput } from "@/lib/money";
import { Aviso, btn2Cls, btnCls, inputCls, nomeFunc, useStore } from "@/components/fase2/store";
import { ReceberPanel, data, nomeAluno, nomeConta, useUsuarioAtual } from "./shared";

const FILTROS = [{ id: "venc", label: "Vencidos" }, { id: "hoje", label: "Hoje" }, { id: "prox", label: "A vencer" }, { id: "todos", label: "Todos" }] as const;

export function CaixaView() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const caixas = state.fin.contas.filter((c) => c.tipo === "caixa" && c.ativa !== false && (u.gerencia || c.donoId === u.id));
  // O caixa escolhido vale só se ainda existir nesta lista (os dados salvos carregam depois da primeira tela).
  const [caixaSel, setCaixaId] = useState("");
  const caixaId = caixas.find((c) => c.id === caixaSel)?.id ?? caixas[0]?.id ?? "";
  const [troco, setTroco] = useState("");
  const [justAb, setJustAb] = useState("");
  const cofreId = state.fin.contas.find((c) => c.tipo === "cofre" && c.ativa !== false)?.id ?? "COFRE";
  const bancoId = state.fin.contas.find((c) => c.tipo === "banco" && c.ativa !== false)?.id ?? "";
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["id"]>("venc");
  const [abrir, setAbrir] = useState<string | null>(null);
  const [contado, setContado] = useState("");
  const [just, setJust] = useState("");
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const out = (r: { ok: boolean; erro?: string }, t: string) => setMsg(r.ok ? { t, ok: true } : { t: (r as { erro: string }).erro, ok: false });

  const saldo = saldoConta(state, caixaId);
  const pendentes = state.fin.movimentos.filter((m) => !m.confirmado && !m.rejeitado && m.tipo === "entrada");
  const abertos = state.fin.recebiveis.filter((r) => abertoRecebivel(r) - pendenteDe(state, r.id) > 0).filter((r) =>
    filtro === "todos" ? true : filtro === "venc" ? r.vencimento < HOJE : filtro === "hoje" ? r.vencimento === HOJE : r.vencimento > HOJE,
  ).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const alunoDe = (alunoId?: string) => state.alunos.find((a) => a.id === alunoId);
  const busca = useBusca(abertos, (r) => { const a = alunoDe(r.alunoId); return [a?.nome, a?.cpf, a?.codigo]; });
  // Sem pesquisa, mostra TODOS os pendentes (Pix/cartão a confirmar não podem ficar escondidos); com pesquisa, filtra.
  const pesq = filtrarPorBusca(pendentes, busca.q, (m) => { const a = alunoDe(state.fin.recebiveis.find((r) => r.id === m.recebivelId)?.alunoId); return [a?.nome, a?.cpf, a?.codigo]; });
  const pendentesVis = pesq.modo === "curto" ? pendentes : pesq.resultados;
  const dif = parseBrl(contado) - saldo;
  const stCaixa = caixaId ? statusCaixa(state, caixaId, HOJE) : "nao_aberto";
  const difAb = parseBrl(troco) - saldo;
  const aberturaHoje = (state.fin.aberturas ?? []).filter((x) => x.contaId === caixaId && x.data === HOJE).at(-1);
  const envelopes = state.fin.fechamentos.filter((f) => f.status !== "depositado").concat(state.fin.fechamentos.filter((f) => f.status === "depositado").slice(-2));

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{u.gerencia ? "Caixas" : "Meu caixa"}</h1>
      <Simulado>Pix, cartão, boleto e comprovante só entram no caixa depois de confirmados. Dinheiro em mãos entra confirmado. Transferências (caixa → cofre → banco) não são receita.</Simulado>
      {caixas.length > 1 && <Chips label="Caixa" value={caixaId} onChange={setCaixaId} options={caixas.map((c) => ({ id: c.id, label: c.nome.replace("Caixa — ", "") }))} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="No caixa agora" value={brl(saldo)} note="Confirmado" />
        <StatCard label="Aguardando confirmação" value={brl(pendentes.reduce((a, m) => a + m.valorCents, 0))} note={`${pendentes.length} recebimento(s)`} />
        <StatCard label="Cofre" value={brl(saldoConta(state, cofreId))} />
        <StatCard label="Envelopes lacrados" value={String(state.fin.fechamentos.filter((f) => f.status === "lacrado").length)} />
      </div>
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      {caixaId && stCaixa === "aberto" && aberturaHoje && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Caixa aberto hoje por {nomeFunc(state, aberturaHoje.porId)} com {brl(aberturaHoje.informadoCents)} de troco{aberturaHoje.diferencaCents !== 0 ? ` (diferença de ${brl(aberturaHoje.diferencaCents)}: ${aberturaHoje.justificativa})` : ""}{aberturaHoje.reabertura ? " · reaberto" : ""}.</p>}
      {caixaId && stCaixa !== "aberto" && (stCaixa === "nao_aberto" || u.gerencia) && (
        <Card title={stCaixa === "fechado" ? "Reabrir o caixa (já foi fechado hoje)" : "Abrir o caixa do dia"}>
          <div className="space-y-3">
            <p className="text-sm">Esperado no caixa (troco): <strong>{brl(saldo)}</strong>. Conte o dinheiro e confirme.</p>
            <div className="flex flex-wrap items-center gap-1.5">
              <Chips small label="Troco" value={parseBrl(troco) === saldo && troco !== "" ? "igual" : null} onChange={() => setTroco(toInput(saldo) || "0")} options={[{ id: "igual", label: "Igual ao esperado" }]} />
              <input className={`${inputCls} !w-32`} aria-label="Valor contado na abertura" placeholder="R$" value={troco} onChange={(e) => setTroco(e.target.value)} />
            </div>
            {(stCaixa === "fechado" || (troco !== "" && difAb !== 0)) && (
              <div className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3">
                <p className="text-sm text-amber-900">{stCaixa === "fechado" ? "Motivo da reabertura" : `Diferença de ${brl(Math.abs(difAb))} ${difAb < 0 ? "a menos" : "a mais"}. Explique`}:</p>
                <input className={inputCls} placeholder={stCaixa === "fechado" ? "Ex.: aluno pagou depois do fechamento" : "Justificativa"} value={justAb} onChange={(e) => setJustAb(e.target.value)} />
              </div>
            )}
            <button className={btnCls} disabled={troco === ""} onClick={() => { const r = run((s) => abrirCaixa(s, { contaId: caixaId, data: HOJE, informadoCents: parseBrl(troco), justificativa: justAb, usuarioId: u.id })); out(r, stCaixa === "fechado" ? "Caixa reaberto (fica registrado na auditoria)." : "Caixa aberto."); if (r.ok) { setTroco(""); setJustAb(""); } }}>{stCaixa === "fechado" ? "Reabrir caixa" : "Abrir caixa"}</button>
          </div>
        </Card>
      )}
      {caixaId && stCaixa === "fechado" && !u.gerencia && <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">Caixa fechado hoje. Para receber em dinheiro de novo, peça a reabertura a um gerente.</p>}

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

      {pendentesVis.length > 0 && (
        <Card title={`Aguardando confirmação (${pendentesVis.length})`}>
          <ul className="divide-y divide-slate-100">
            {pendentesVis.map((m) => {
              const rb = state.fin.recebiveis.find((r) => r.id === m.recebivelId);
              return (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div><p className="text-sm font-medium">{rb ? nomeAluno(state, rb.alunoId) : "—"} · {brl(m.valorCents)}</p><p className="text-xs text-slate-500">{m.descricao} → {nomeConta(state, m.contaDestinoId)} · {data(m.data)}</p></div>
                  {u.pode("confirmar_recebimentos") ? (
                    <div className="flex gap-2">
                      <button className={btnCls} onClick={() => out(run((s) => confirmarMovimento(s, m.id, u.id)), "Recebimento confirmado: valor entrou na conta.")}>✓ Confirmar</button>
                      <button className={btn2Cls} onClick={() => out(run((s) => rejeitarMovimento(s, m.id, u.id)), "Recebimento rejeitado (não caiu).")}>Não caiu</button>
                    </div>
                  ) : <Badge tom="media">aguarda gerente/gestor</Badge>}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Card title="Fechar o caixa do dia">
        <div className="space-y-4">
          <p className="text-sm">Esperado no caixa: <strong>{brl(saldo)}</strong></p>
          <Secao titulo="Quanto você contou?">
            <div className="flex flex-wrap items-center gap-1.5">
              <Chips small label="Contado" value={parseBrl(contado) === saldo && contado !== "" ? "igual" : null} onChange={() => setContado(toInput(saldo) || "0")} options={[{ id: "igual", label: "Igual ao esperado" }]} />
              <input className={`${inputCls} !w-32`} aria-label="Valor contado" placeholder="R$" value={contado} onChange={(e) => setContado(e.target.value)} />
            </div>
          </Secao>
          {contado !== "" && dif !== 0 && (
            <div className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3">
              <p className="text-sm text-amber-900">Diferença de {brl(Math.abs(dif))} {dif < 0 ? "a menos" : "a mais"}. Explique:</p>
              <input className={inputCls} placeholder="Justificativa" value={just} onChange={(e) => setJust(e.target.value)} />
            </div>
          )}
          <button className={btnCls} disabled={contado === ""} onClick={() => { const r = run((s) => fecharCaixa(s, { contaId: caixaId, data: HOJE, contadoCents: parseBrl(contado), justificativa: just, usuarioId: u.id })); out(r, "Envelope lacrado. Outra pessoa precisa conferir e levar ao cofre."); if (r.ok) { setContado(""); setJust(""); } }}><Icone nome="lock" className="h-4 w-4 shrink-0" /> Lacrar envelope</button>
        </div>
      </Card>

      <Card title="Envelopes (caixa → cofre → banco)">
        {envelopes.length === 0 && <p className="text-sm text-slate-500">Nenhum envelope ainda.</p>}
        <ul className="divide-y divide-slate-100">
          {envelopes.map((f) => (
            <li key={f.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{f.id} · {nomeConta(state, f.contaId)} · {brl(f.valorEnvelopeCents)} <span className="text-xs font-normal text-slate-500">{data(f.data)}</span></p>
                <Badge tom={f.status === "lacrado" ? "media" : f.status === "no_cofre" ? "info" : "ok"}>{f.status === "no_cofre" ? "no cofre" : f.status}</Badge>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {f.status === "lacrado" && (f.fechadoPorId === u.id
                  ? <span className="text-xs text-slate-500">Aguardando conferência por outra pessoa (troque o perfil no topo para simular).</span>
                  : <button className={btnCls} onClick={() => out(run((s) => entregarCofre(s, { fechamentoId: f.id, conferenteId: u.id, hoje: HOJE })), "Envelope conferido e guardado no cofre.")}>Conferir e levar ao cofre</button>)}
                {f.status === "no_cofre" && u.gerencia && <button className={btnCls} onClick={() => out(run((s) => depositarBanco(s, { fechamentoId: f.id, bancoId, hoje: HOJE, usuarioId: u.id })), "Depósito registrado.")}><Icone nome="landmark" className="h-4 w-4 shrink-0" /> Depositar no banco</button>}
              </div>
              <div className="mt-2"><Mais resumo="Detalhes"><p className="text-xs">Esperado {brl(f.esperadoCents)} · contado {brl(f.contadoCents)} · diferença {brl(f.diferencaCents)}{f.justificativa ? ` (${f.justificativa})` : ""}<br />Fechado por {nomeFunc(state, f.fechadoPorId)}{f.conferidoPorId ? ` · conferido por ${nomeFunc(state, f.conferidoPorId)}` : ""}</p></Mais></div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
