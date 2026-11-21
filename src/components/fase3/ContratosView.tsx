"use client";
import { useEffect, useState } from "react";
import { Icone } from "@/components/Icone";
import { Badge, Card, Chips, Mais, Simulado, PageHeader } from "@/components/ui";
import { CampoBusca, MaisResultados, useBusca } from "@/components/Busca";
import { contratoVencido, enviarParaAssinatura, prorrogar, registrarAssinatura } from "@/domain/finance";
import { HOJE } from "@/domain/relogio";
import type { ProrrogacaoTipo, StatusAssinatura } from "@/domain/types";
import { brl, parseBrl } from "@/lib/money";
import { Aviso, btn2Cls, btnCls, inputCls, nomeFunc, useStore } from "@/components/fase2/store";
import { data, nomeAluno, useUsuarioAtual } from "./shared";

const TOM: Record<StatusAssinatura, "baixa" | "media" | "ok"> = { rascunho: "baixa", enviado: "media", assinado: "ok" };
const FILTROS = [{ id: "todos", label: "Todos" }, { id: "assinar", label: "A assinar" }, { id: "vencidos", label: "Vencidos" }] as const;

export function ContratosView() {
  const { state, run, intencao, setIntencao } = useStore();
  const u = useUsuarioAtual();
  // Vindo da matrícula concluída: abre só o contrato dessa matrícula ("Ver todos" volta à lista).
  const [foco, setFoco] = useState<string | null>(() => (intencao?.startsWith("contrato:") ? intencao.slice(9) : null));
  useEffect(() => { if (intencao?.startsWith("contrato:")) setIntencao(null); }, [intencao, setIntencao]);
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["id"]>("todos");
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [pr, setPr] = useState<{ id: string; meses: string; tipo: ProrrogacaoTipo; valor: string } | null>(null);
  const out = (r: { ok: boolean; erro?: string }, t: string) => setMsg(r.ok ? { t, ok: true } : { t: (r as { erro: string }).erro, ok: false });

  const doFiltro = state.fin.contratos.filter((c) => foco ? c.id === foco : filtro === "todos" ? true : filtro === "assinar" ? c.assinatura !== "assinado" : contratoVencido(c, HOJE));
  const busca = useBusca(doFiltro, (c) => { const a = state.alunos.find((x) => x.id === c.alunoId); return [a?.nome, a?.cpf, a?.codigo, c.id]; });
  const lista = foco ? doFiltro : busca.visiveis;
  const alunoFoco = foco ? state.alunos.find((a) => a.id === state.fin.contratos.find((c) => c.id === foco)?.alunoId) : undefined;

  return (
    <div className="space-y-4">
      <PageHeader titulo={foco ? "Emitir contrato" : "Contratos"} />
      {foco && alunoFoco && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <p><strong>Matrícula concluída</strong> — {alunoFoco.nome} (ID <span className="font-mono">{alunoFoco.codigo}</span>). Agora emita o contrato: confira os dados abaixo e clique em <strong>Enviar para assinatura</strong>.</p>
          <button type="button" className={btn2Cls} onClick={() => setFoco(null)}>Ver todos os contratos</button>
        </div>
      )}
      <Simulado>Assinatura eletrônica SIMULADA (sandbox): nenhuma chamada real à ZapSign. Decisão pendente: conta própria de cada autoescola ou integração centralizada; custos e modelos jurídicos a validar.</Simulado>
      {!foco && <Chips small label="Filtro" value={filtro} onChange={setFiltro} options={FILTROS.map((f) => ({ id: f.id, label: f.label }))} />}
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
      {!foco && <CampoBusca b={busca} placeholder="Nome, CPF ou ID do aluno, ou nº do contrato" />}
      {!foco && busca.modo !== "curto" && lista.length === 0 && <p className="text-sm text-slate-500">Nenhum contrato nesta pesquisa.</p>}
      {lista.map((c) => {
        const venc = contratoVencido(c, HOJE);
        return (
          <Card key={c.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="font-semibold">{nomeAluno(state, c.alunoId)} <span className="font-mono text-xs font-normal text-slate-500">{state.alunos.find((a) => a.id === c.alunoId)?.codigo}</span></p><p className="text-xs text-slate-500">{c.id} · {c.pacote} · {brl(c.valorCents)}</p></div>
              <div className="flex gap-1.5"><Badge tom={TOM[c.assinatura]}>{c.assinatura}</Badge>{venc && <Badge tom="alta">vencido</Badge>}</div>
            </div>
            <p className="mt-2 text-sm">Vigência: <strong>{data(c.inicio)}</strong> a <strong>{data(c.fim)}</strong></p>
            <div className="mt-3 flex flex-wrap gap-2">
              {c.assinatura === "rascunho" && <button className={btnCls} onClick={() => out(run((s) => enviarParaAssinatura(s, c.id)), "Enviado para assinatura (simulado).")}><Icone nome="send" className="h-4 w-4 shrink-0" /> Enviar para assinatura</button>}
              {c.assinatura === "enviado" && <button className={btnCls} onClick={() => out(run((s) => registrarAssinatura(s, c.id)), "Assinatura registrada (simulando o aviso da ZapSign).")}><Icone nome="pen" className="h-4 w-4 shrink-0" /> Registrar assinatura</button>}
              {u.gerencia && <button className={btn2Cls} onClick={() => setPr(pr?.id === c.id ? null : { id: c.id, meses: "3", tipo: "gratuita", valor: "" })}>⏳ Prorrogar</button>}
            </div>
            {pr?.id === c.id && (
              <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Por quanto tempo?</p>
                <Chips small label="Meses" value={pr.meses} onChange={(v) => setPr({ ...pr, meses: v })} options={["1", "3", "6", "12"].map((m) => ({ id: m, label: `${m} ${m === "1" ? "mês" : "meses"}` }))} />
                <Chips small label="Tipo" value={pr.tipo} onChange={(v) => setPr({ ...pr, tipo: v })} options={[{ id: "gratuita", label: "Gratuita" }, { id: "paga", label: "Paga" }]} />
                {pr.tipo === "paga" && <input className={`${inputCls} !w-32`} placeholder="Valor R$" aria-label="Valor da prorrogação" value={pr.valor} onChange={(e) => setPr({ ...pr, valor: e.target.value })} />}
                <div className="flex gap-2"><button className={btnCls} onClick={() => { const r = run((s) => prorrogar(s, { contratoId: c.id, meses: Number(pr.meses), tipo: pr.tipo, valorCents: pr.tipo === "paga" ? parseBrl(pr.valor) : 0, aprovadorId: u.id, hoje: HOJE })); out(r, "Contrato prorrogado. Nenhum crédito foi criado."); if (r.ok) setPr(null); }}>Confirmar</button><button className={btn2Cls} onClick={() => setPr(null)}>Cancelar</button></div>
                <p className="text-xs text-slate-500">Prorrogar libera novos usos, mas não cria créditos. A paga gera uma cobrança a receber.</p>
              </div>
            )}
            <div className="mt-3">
              <Mais resumo="Detalhes">
                {c.zapsign && <p className="text-xs">Documento simulado {c.zapsign.docId} · {c.zapsign.link}</p>}
                {c.prorrogacoes.length === 0 ? <p className="text-xs text-slate-500">Sem prorrogações.</p> : c.prorrogacoes.map((p, i) => <p key={i} className="text-xs">{data(p.em)} · +{p.meses} mes(es) · {p.tipo}{p.valorCents ? ` ${brl(p.valorCents)}` : ""} · aprovado por {nomeFunc(state, p.aprovadorId)}</p>)}
                <p className="text-xs text-slate-500">Contrato vencido bloqueia novos usos e agendamentos; histórico, créditos e aulas já marcadas permanecem.</p>
              </Mais>
            </div>
          </Card>
        );
      })}
      {!foco && <MaisResultados b={busca} />}
    </div>
  );
}
