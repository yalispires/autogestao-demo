"use client";
import { useAbrirPendencia } from "@/components/navegacao";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Abas, Badge, Card, Chips, Mais, PageHeader, Secao } from "@/components/ui";
import { CampoBusca } from "@/components/Busca";
import { aguardarRetorno, cancelarPendencia, concluirPendencia, criarPendencia, iniciarPendencia, pendenciasAguardando, registrarContatoLead, retomarPendencia, todasPendencias, transferirPendencia, type Pendencia } from "@/domain/pendencias";
import { HOJE } from "@/domain/relogio";
import type { PrioridadePend } from "@/domain/types";
import { casa, parseBusca } from "@/lib/busca";
import { addDays, brl } from "@/lib/money";
import { Aviso, btn2Cls, btnCls, inputCls, useAbrirFicha, useIrPara, useStore } from "@/components/fase2/store";
import { data, useUsuarioAtual } from "@/components/fase3/shared";
import { SeletorAluno, nomeInstrutor } from "./shared";

const TOM = { alta: "alta", media: "media", baixa: "baixa" } as const;
const PONTO = { alta: "bg-red-500", media: "bg-amber-400", baixa: "bg-slate-300" } as const;
const ORDEM = { alta: 0, media: 1, baixa: 2 } as const;
const PRIO = [{ id: "", label: "Todas" }, { id: "alta", label: "Alta" }, { id: "media", label: "Média" }, { id: "baixa", label: "Baixa" }];
const ESPERAVEIS = ["cobranca", "contrato", "orc", "tox", "novatentativa"];
const rotulo = "mb-1 block text-xs font-semibold text-slate-600";

function Resumo({ icone, rot, valor, nota, tom, ativo, onClick }: { icone: string; rot: string; valor: number; nota: string; tom: "normal" | "alerta" | "ok"; ativo?: boolean; onClick?: () => void }) {
  const cor = tom === "alerta" ? "bg-red-100 text-red-600" : tom === "ok" ? "bg-emerald-100 text-emerald-600" : "bg-orange-100 text-orange-600";
  return (
    <button type="button" onClick={onClick} aria-pressed={ativo} className={`flex items-center gap-3 rounded-2xl border bg-white/90 p-4 text-left shadow-sm ring-1 transition hover:-translate-y-0.5 hover:shadow-lg ${ativo ? "border-orange-400 ring-orange-300" : "border-white ring-slate-900/[0.04]"}`}>
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${cor}`}><Icone nome={icone} className="h-5 w-5" /></span>
      <span className="min-w-0"><span className="block truncate text-[11px] font-semibold uppercase tracking-wider text-slate-500">{rot}</span><span className="block text-2xl font-bold leading-tight tabular-nums text-slate-900">{valor}</span><span className="block truncate text-xs text-slate-500">{nota}</span></span>
    </button>
  );
}

export function PendenciasView() {
  const { state, run, intencao } = useStore();
  const u = useUsuarioAtual();
  const abrirFicha = useAbrirFicha();
  const irPara = useIrPara();
  const [escopo, setEscopo] = useState<"minhas" | "todas">(u.gerencia ? "todas" : "minhas");
  const [prio, setPrio] = useState(() => (intencao?.startsWith("pendencias:urgentes") ? "alta" : ""));
  const [tipo, setTipo] = useState<"" | "auto" | "manual">("");
  const [foco, setFoco] = useState<"" | "vencidas" | "andamento">("");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [novoLocal, setNovoLocal] = useState<boolean | null>(null);
  const novo = novoLocal ?? intencao === "pendencias:nova";
  const [nf, setNf] = useState({ titulo: "", resp: u.id, prazo: "1", prioridade: "media" as PrioridadePend, alunoId: "", descricao: "" });
  const [acao, setAcao] = useState<{ id: string; tipo: "transferir" | "cancelar" | "aguardar" | "contato" } | null>(null);
  const [just, setJust] = useState("");
  const [dias, setDias] = useState("3");
  const [nota, setNota] = useState("");

  const abrirPendencia = useAbrirPendencia();
  const [porGrupo, setPorGrupo] = useState<Record<string, number>>({});
  const todas = todasPendencias(state, HOJE);
  const minhas = todas.filter((p) => p.responsavelId === u.id);
  const escopoLista = escopo === "minhas" || !u.gerencia ? minhas : todas;
  const nomeAluno = (id?: string) => state.alunos.find((a) => a.id === id);
  const filtradas = escopoLista
    .filter((x) => !prio || x.prioridade === prio)
    .filter((x) => !tipo || x.origem === tipo)
    .filter((x) => foco !== "vencidas" || x.prazo < HOJE)
    .filter((x) => foco !== "andamento" || x.status === "em_andamento");
  const p = parseBusca(q);
  // É uma fila de trabalho: abre direto. Ao digitar, filtra (3+ letras ou *).
  const mostrar = p.modo !== "curto" || q.trim() === "";
  const lista = !mostrar ? [] : p.modo === "busca" ? filtradas.filter((x) => casa(p.termo, [x.titulo, x.descricao, nomeAluno(x.alunoId)?.nome, nomeAluno(x.alunoId)?.codigo, nomeAluno(x.alunoId)?.cpf])) : filtradas;
  const busca = { q, setQ, modo: p.modo, achados: lista.length, total: filtradas.length, restam: 0, mais: () => undefined };
  const ordenar = (l: Pendencia[]) => [...l].sort((a, b) => ORDEM[a.prioridade] - ORDEM[b.prioridade] || a.prazo.localeCompare(b.prazo));
  const grupos = [
    { id: "venc", titulo: "Vencidas", itens: ordenar(lista.filter((x) => x.prazo < HOJE)), cor: "text-red-600" },
    { id: "hoje", titulo: "Para hoje", itens: ordenar(lista.filter((x) => x.prazo === HOJE)), cor: "text-amber-600" },
    { id: "prox", titulo: "Próximos dias", itens: ordenar(lista.filter((x) => x.prazo > HOJE)), cor: "text-slate-500" },
  ];
  const cont = (pr: PrioridadePend) => escopoLista.filter((x) => x.prioridade === pr).length;
  const nVenc = escopoLista.filter((x) => x.prazo < HOJE).length;
  const nAlta = escopoLista.filter((x) => x.prioridade === "alta").length;
  const nAnd = escopoLista.filter((x) => x.status === "em_andamento").length;
  const out = (r: { ok: boolean; erro?: string }, t: string) => { setMsg(r.ok ? { t, ok: true } : { t: (r as { erro: string }).erro, ok: false }); if (r.ok) { setAcao(null); setJust(""); setNota(""); setDias("3"); } };
  const aguardando = pendenciasAguardando(state, HOJE).filter((x) => (escopo === "minhas" || !u.gerencia) ? x.pendencia.responsavelId === u.id : true);
  const alternar = (id: string, tipo: "aguardar" | "contato") => { setAcao(acao?.id === id && acao.tipo === tipo ? null : { id, tipo }); setNota(""); setDias("3"); };
  const zap = (fone?: string) => { const d = (fone ?? "").replace(/\D/g, ""); return d ? `https://wa.me/55${d}` : undefined; };
  const respUnidade = (id: string) => state.funcionarios.find((f) => f.id === id)?.unidade ?? "Empresa";
  const equipe = state.funcionarios.filter((f) => f.ativo && f.cargo !== "instrutor");

  const criar = () => {
    const r = run((s) => criarPendencia(s, { titulo: nf.titulo, descricao: nf.descricao || undefined, alunoId: nf.alunoId || undefined, unidade: respUnidade(nf.resp), responsavelId: nf.resp, prazo: addDays(HOJE, Number(nf.prazo)), prioridade: nf.prioridade, hoje: HOJE, usuarioId: u.id }));
    out(r, "Pendência criada.");
    if (r.ok) { setNovoLocal(false); setNf({ ...nf, titulo: "", alunoId: "", descricao: "" }); }
  };

  const linha = (x: Pendencia) => {
    const a = nomeAluno(x.alunoId);
    const vencida = x.prazo < HOJE;
    const lead = x.leadId ? state.leads.find((l) => l.id === x.leadId) : undefined;
    return (
      <li key={x.id} className="rounded-2xl border border-slate-100 bg-white p-3.5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 font-semibold text-slate-900"><span aria-hidden title={`prioridade ${x.prioridade}`} className={`h-2.5 w-2.5 shrink-0 rounded-full ${PONTO[x.prioridade]}`} />{x.titulo}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
              {a && <button type="button" className="font-medium text-orange-700 hover:underline" onClick={() => abrirFicha(a.id)}>{a.nome} · {a.codigo}</button>}
              <span>{x.unidade.replace("Unidade ", "")}</span>
              <span>responsável: <strong className="text-slate-700">{nomeInstrutor(state, x.responsavelId)}</strong></span>
              <span className={vencida ? "font-semibold text-red-600" : x.prazo === HOJE ? "font-semibold text-amber-600" : ""}>prazo {data(x.prazo)}</span>
            </p>
            {x.descricao && <p className="mt-1 text-xs text-slate-600">{x.descricao}</p>}
            {x.parcelas && (
              <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/60 text-xs">
                {x.parcelas.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-3 px-3 py-1.5"><span className="text-slate-700">{c.descricao} · venceu em {data(c.vencimento)}</span><span className="font-semibold tabular-nums text-red-600">{brl(c.valorCents)} · {c.diasAtraso} dia{c.diasAtraso === 1 ? "" : "s"} de atraso</span></li>)}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5"><Badge tom={TOM[x.prioridade]}>{x.prioridade}</Badge>{vencida && <Badge tom="alta">vencida</Badge>}<Badge tom={x.origem === "auto" ? "info" : "baixa"}>{x.origem === "auto" ? "automática" : x.status === "em_andamento" ? "em andamento" : "manual"}</Badge></div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {x.origem === "auto" && x.tipo === "lead" && lead && (<>
            {zap(lead.whatsapp) && <a className={btnCls} href={zap(lead.whatsapp)} target="_blank" rel="noreferrer"><Icone nome="message" className="h-4 w-4" /> Chamar no WhatsApp</a>}
            <button className={btn2Cls} onClick={() => alternar(x.id, "contato")}>Já falei — agendar próximo contato</button>
            <button className={btn2Cls} onClick={() => irPara("orcamentos", `orcamentos:ver:${lead.id}`)}>Abrir a negociação</button>
            <button className={btn2Cls} onClick={() => irPara("orcamentos", `orcamentos:lead:${lead.id}`)}>Fazer orçamento</button>
            <button className={btn2Cls} onClick={() => irPara("orcamentos", `orcamentos:encerrar:${lead.id}`)}>Não quer mais</button>
          </>)}
          {x.origem === "auto" && x.tipo !== "lead" && (<>
            {x.alunoId && (x.tipo === "cobranca" || x.tipo === "tox")
              ? <button className={btnCls} onClick={() => abrirFicha(x.alunoId!, x.tipo === "cobranca" ? "lancamentos" : undefined)}>{x.tipo === "cobranca" ? "Abrir parcelas do aluno" : "Abrir ficha do aluno"} <Icone nome="send" className="h-4 w-4" /></button>
              : x.tipo === "contrato" ? <button className={btnCls} onClick={() => irPara("contratos", `contrato:${x.id.slice("auto:contrato:".length)}`)}>Abrir contrato do aluno <Icone nome="send" className="h-4 w-4" /></button>
              : x.tipo === "orc" && x.leadId ? <button className={btnCls} onClick={() => irPara("orcamentos", `orcamentos:ver:${x.leadId}`)}>Abrir a negociação <Icone nome="send" className="h-4 w-4" /></button>
              : x.modulo && abrirPendencia.pode(x) && <button type="button" className={btnCls} onClick={() => abrirPendencia.abrir(x)}>Resolver <Icone nome="send" className="h-4 w-4" /></button>}
            {x.tipo === "cobranca" && zap(a?.telefone) && <a className={btn2Cls} href={zap(a?.telefone)} target="_blank" rel="noreferrer"><Icone nome="message" className="h-4 w-4" /> WhatsApp</a>}
            {x.tipo && ESPERAVEIS.includes(x.tipo) && <button className={btn2Cls} onClick={() => alternar(x.id, "aguardar")}>{x.tipo === "cobranca" ? "Já cobrei — aguardar retorno" : "Já avisei — aguardar retorno"}</button>}
          </>)}
          {x.origem === "manual" && (<>
            {x.status === "aberta" && <button className={btn2Cls} onClick={() => out(run((s) => iniciarPendencia(s, x.id, { hoje: HOJE, usuarioId: u.id })), "Em andamento.")}>Iniciar</button>}
            <button className={btnCls} onClick={() => out(run((s) => concluirPendencia(s, x.id, { hoje: HOJE, usuarioId: u.id })), "Pendência concluída.")}><Icone nome="check-circle" className="h-4 w-4" /> Concluir</button>
            <button className={btn2Cls} onClick={() => setAcao(acao?.id === x.id && acao.tipo === "transferir" ? null : { id: x.id, tipo: "transferir" })}>Transferir</button>
            <button className={btn2Cls} onClick={() => setAcao(acao?.id === x.id && acao.tipo === "cancelar" ? null : { id: x.id, tipo: "cancelar" })}>Cancelar</button>
          </>)}
        </div>
        {acao?.id === x.id && acao.tipo === "aguardar" && (
          <div className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <label className="block"><span className={rotulo}>Aguardar retorno por</span><select className={inputCls} value={dias} onChange={(e) => setDias(e.target.value)}>{[["1", "1 dia"], ["2", "2 dias"], ["3", "3 dias"], ["5", "5 dias"], ["7", "7 dias"], ["15", "15 dias"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label className="block min-w-48 flex-1"><span className={rotulo}>O que combinou? (opcional)</span><input className={inputCls} maxLength={120} placeholder="Ex.: disse que paga na sexta" value={nota} onChange={(e) => setNota(e.target.value)} /></label>
            <button className={btnCls} onClick={() => out(run((s) => aguardarRetorno(s, x, { hoje: HOJE, usuarioId: u.id, dias: Number(dias), texto: nota })), "Anotado. A pendência volta sozinha se não houver retorno no prazo.")}>Confirmar</button>
          </div>
        )}
        {acao?.id === x.id && acao.tipo === "contato" && lead && (
          <div className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <label className="block"><span className={rotulo}>Próximo contato em</span><select className={inputCls} value={dias} onChange={(e) => setDias(e.target.value)}>{[["2", "2 dias"], ["3", "3 dias"], ["5", "5 dias"], ["7", "7 dias"], ["15", "15 dias"], ["30", "30 dias"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label className="block min-w-48 flex-1"><span className={rotulo}>Como foi a conversa? (opcional)</span><input className={inputCls} maxLength={120} placeholder="Ex.: vai ver com a família" value={nota} onChange={(e) => setNota(e.target.value)} /></label>
            <button className={btnCls} onClick={() => out(run((s) => registrarContatoLead(s, lead.id, { hoje: HOJE, usuarioId: u.id, dias: Number(dias), texto: nota })), "Contato registrado no histórico do interessado.")}>Registrar contato</button>
          </div>
        )}
        {acao?.id === x.id && acao.tipo === "transferir" && (
          <div className="mt-3 space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs text-slate-500">Transferir para:</p>
            <Chips small label="Novo responsável" value={null} onChange={(v) => out(run((s) => transferirPendencia(s, x.id, { paraId: v, hoje: HOJE, usuarioId: u.id })), "Pendência transferida.")} options={equipe.filter((f) => f.id !== x.responsavelId).map((f) => ({ id: f.id, label: f.nome.split(" ")[0] }))} /></div>
        )}
        {acao?.id === x.id && acao.tipo === "cancelar" && (
          <div className="mt-3 flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3"><input className={`${inputCls} !w-72`} placeholder="Justificativa do cancelamento" value={just} onChange={(e) => setJust(e.target.value)} /><button className={btnCls} disabled={just.trim().length < 5} onClick={() => out(run((s) => cancelarPendencia(s, x.id, { hoje: HOJE, usuarioId: u.id, justificativa: just })), "Pendência cancelada.")}>Confirmar cancelamento</button></div>
        )}
        {x.origem === "manual" && x.historico.length > 0 && <div className="mt-2"><Mais resumo="Histórico"><ul className="space-y-0.5 text-xs">{x.historico.map((h, i) => <li key={i}>{data(h.em)} · {nomeInstrutor(state, h.porId)} · {h.texto}</li>)}</ul></Mais></div>}
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader titulo="Pendências" subtitulo="O que precisa de atenção agora: o sistema avisa sozinho (automáticas) e você pode criar lembretes (manuais)." acoes={<button className={btnCls} onClick={() => setNovoLocal(!novo)}>{novo ? "Fechar" : "+ Nova pendência"}</button>} />
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      {novo && (
        <Card title="Nova pendência">
          <div className="space-y-4">
            <label className="block"><span className={rotulo}>O que precisa ser feito? *</span><input className={inputCls} maxLength={90} value={nf.titulo} onChange={(e) => setNf({ ...nf, titulo: e.target.value })} /></label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block"><span className={rotulo}>Responsável</span><select className={inputCls} value={nf.resp} onChange={(e) => setNf({ ...nf, resp: e.target.value })}>{equipe.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>
              <label className="block"><span className={rotulo}>Prazo</span><select className={inputCls} value={nf.prazo} onChange={(e) => setNf({ ...nf, prazo: e.target.value })}>{[["0", "Hoje"], ["1", "Amanhã"], ["3", "Em 3 dias"], ["7", "Em 1 semana"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              <label className="block"><span className={rotulo}>Prioridade</span><select className={inputCls} value={nf.prioridade} onChange={(e) => setNf({ ...nf, prioridade: e.target.value as PrioridadePend })}><option value="alta">Alta</option><option value="media">Média</option><option value="baixa">Baixa</option></select></label>
            </div>
            <Mais resumo="Ligar a um aluno / detalhes"><Secao titulo="Aluno (opcional)"><SeletorAluno alunoId={nf.alunoId} onChange={(v) => setNf({ ...nf, alunoId: v })} /></Secao><input className={inputCls} placeholder="Detalhes (opcional)" maxLength={160} value={nf.descricao} onChange={(e) => setNf({ ...nf, descricao: e.target.value })} /></Mais>
            <button className={btnCls} disabled={nf.titulo.trim().length < 3} onClick={criar}>Criar pendência</button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Resumo icone="bell" rot="Abertas" valor={escopoLista.length} nota={escopo === "minhas" ? "minhas" : "da empresa"} tom="normal" ativo={foco === "" && !prio} onClick={() => { setFoco(""); setPrio(""); }} />
        <Resumo icone="ban" rot="Urgentes" valor={nAlta} nota="prioridade alta" tom={nAlta ? "alerta" : "ok"} ativo={prio === "alta"} onClick={() => { setFoco(""); setPrio(prio === "alta" ? "" : "alta"); }} />
        <Resumo icone="calendar" rot="Vencidas" valor={nVenc} nota="prazo já passou" tom={nVenc ? "alerta" : "ok"} ativo={foco === "vencidas"} onClick={() => { setPrio(""); setFoco(foco === "vencidas" ? "" : "vencidas"); }} />
        <Resumo icone="clipboard-check" rot="Em andamento" valor={nAnd} nota="alguém já está resolvendo" tom="normal" ativo={foco === "andamento"} onClick={() => { setPrio(""); setFoco(foco === "andamento" ? "" : "andamento"); }} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {u.gerencia && <Abas label="Escopo" value={escopo} onChange={setEscopo} options={[{ id: "minhas" as const, label: `Minhas (${minhas.length})`, icone: "user" }, { id: "todas" as const, label: `Da empresa (${todas.length})`, icone: "users" }]} />}
        <Chips small label="Tipo" value={tipo} onChange={setTipo} options={[{ id: "", label: "Todas" }, { id: "auto", label: "Automáticas" }, { id: "manual", label: "Manuais" }]} />
        <Chips small label="Prioridade" value={prio} onChange={setPrio} options={PRIO.map((x) => ({ id: x.id, label: x.id ? `${x.label} (${cont(x.id as PrioridadePend)})` : `Prioridade: ${x.label.toLowerCase()}` }))} />
      </div>
      <CampoBusca b={busca} placeholder="Título, aluno, CPF ou ID" rotulo="Pesquisar pendência" />

      {mostrar && lista.length === 0 && <p className="rounded-2xl bg-emerald-50 px-4 py-6 text-center text-sm font-medium text-emerald-800">Nada pendente aqui. Bom trabalho!</p>}
      {grupos.filter((g) => g.itens.length > 0).map((g) => (
        <section key={g.id} aria-label={g.titulo}>
          <h2 className={`mb-2 text-xs font-bold uppercase tracking-[0.14em] ${g.cor}`}>{g.titulo} ({g.itens.length})</h2>
          <ul className="space-y-2.5">{g.itens.slice(0, porGrupo[g.id] ?? 50).map(linha)}</ul>
          {g.itens.length > (porGrupo[g.id] ?? 50) && <button type="button" className="mt-2 text-sm font-semibold text-orange-700 underline-offset-4 hover:underline" onClick={() => setPorGrupo({ ...porGrupo, [g.id]: (porGrupo[g.id] ?? 50) + 50 })}>Ver mais {Math.min(50, g.itens.length - (porGrupo[g.id] ?? 50))}</button>}
        </section>
      ))}
      {aguardando.length > 0 && (
        <Mais resumo={`Aguardando retorno (${aguardando.length})`}>
          <ul className="space-y-2">
            {aguardando.map(({ pendencia: x, tratativa: t }) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-white p-3 text-sm">
                <span className="min-w-0"><span className="block font-semibold text-slate-800">{x.titulo}{nomeAluno(x.alunoId) ? ` · ${nomeAluno(x.alunoId)!.nome}` : ""}</span><span className="block text-xs text-slate-500">{t.texto} · {data(t.em)} por {nomeInstrutor(state, t.porId)} · volta à fila em {data(t.ate)}</span></span>
                <button className={btn2Cls} onClick={() => out(run((s) => retomarPendencia(s, x.id)), "Pendência de volta à fila.")}>Voltar para a fila</button>
              </li>
            ))}
          </ul>
        </Mais>
      )}
      <p className="text-xs text-slate-500">Automáticas somem sozinhas quando o motivo é resolvido. Manuais ficam até serem concluídas, transferidas ou canceladas com justificativa.</p>
    </div>
  );
}
