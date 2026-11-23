"use client";
import { Dinheiro } from "@/components/Dinheiro";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Abas, Badge, Card, Mais, PageHeader, Stepper } from "@/components/ui";
import { CampoBusca, MaisResultados, useBusca } from "@/components/Busca";
import { unidadesLista } from "@/domain/cadastro";
import { itensAtivos, resumoInclui } from "@/domain/catalogo";
import {
  aprovarOrcamento, calcularOrcamento, converterOrcamento, marcarEnviado, mensagemWhatsApp, revisarOrcamento,
} from "@/domain/engine";
import { criarOrcamentoDireto } from "@/domain/orcamento";
import { HOJE } from "@/domain/relogio";
import type { LinhaItem, Orcamento, StatusOrc } from "@/domain/types";
import { rascunhoDeOrcamento } from "@/domain/wizard";
import { attrsCpf, attrsTelefone, maskCpf, maskTelefone } from "@/lib/mask";
import { addDays, brl, fmtData, parseBrl, primeiroNome, toInput } from "@/lib/money";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { Aviso, btn2Cls, btnCls, inputCls, nomeFunc, useIniciarMatricula, useStore } from "./store";

const tom: Record<StatusOrc, "baixa" | "info" | "ok" | "media"> = { rascunho: "baixa", enviado: "info", aprovado: "media", convertido: "ok" };
const ETAPAS: StatusOrc[] = ["rascunho", "enviado", "aprovado", "convertido"];
const FILTROS = [{ id: "todos", label: "Todos" }, { id: "rascunho", label: "Rascunho" }, { id: "enviado", label: "Enviado" }, { id: "aprovado", label: "Aprovado" }, { id: "convertido", label: "Convertido" }] as const;
const ORIGENS = ["Fachada", "Indicação", "Instrutor", "Instagram", "Google", "Outro"];
const PARCELAS = ["1", "2", "3", "4", "5", "6", "10", "12"];
const rotulo = "mb-1 block text-xs font-semibold text-slate-600";

function Progresso({ status }: { status: StatusOrc }) {
  const atual = ETAPAS.indexOf(status);
  return (
    <ol className="flex items-center gap-1 text-[11px] text-slate-500" aria-label="Andamento">
      {ETAPAS.map((e, i) => (
        <li key={e} className="flex items-center gap-1">
          <span className={`h-2 w-2 rounded-full ${i <= atual ? "bg-orange-600" : "bg-slate-300"}`} />
          <span className={i === atual ? "font-semibold text-slate-800" : ""}>{e}</span>
          {i < ETAPAS.length - 1 && <span className="mx-0.5 text-slate-300">›</span>}
        </li>
      ))}
    </ol>
  );
}

export function OrcamentosView() {
  const { state, run, intencao } = useStore();
  const u = useUsuarioAtual();
  const iniciarMatricula = useIniciarMatricula();

  // vindo do CRM: já abre com os dados do interessado (novo orçamento) ou só com os orçamentos dele
  const deLeadId = intencao?.startsWith("orcamentos:lead:") ? intencao.split(":")[2] : "";
  const deLead = state.leads.find((l) => l.id === deLeadId);
  const verLead = intencao?.startsWith("orcamentos:ver:") ? intencao.split(":")[2] : "";

  const [aba, setAba] = useState<"novo" | "relatorio">(verLead ? "relatorio" : "novo");
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["id"]>("todos");
  const [soLead, setSoLead] = useState(verLead);
  const [soOrc, setSoOrc] = useState("");
  const [revisando, setRevisando] = useState<string | null>(null);
  const [conv, setConv] = useState<{ id: string; nome: string; cpf: string; categoria: string } | null>(null);

  const [p, setP] = useState({
    nome: deLead?.nome ?? "", cpf: deLead?.cpf ? maskCpf(deLead.cpf) : "", email: deLead?.email ?? "", whatsapp: deLead?.whatsapp ?? "", telefone: deLead?.telefone ?? "",
    unidade: deLead?.unidade ?? unidadesLista(state)[0]?.id ?? "", origem: deLead?.origem ?? "Fachada", indicadoPor: deLead?.indicadoPor ?? "", obs: "",
  });
  const [cond, setCond] = useState({ validade: addDays(HOJE, 30), desconto: "", entrada: "", parcelas: "1", aprovadorId: "", justificativa: "" });
  const [itens, setItens] = useState<LinhaItem[]>([]);
  const [escolhido, setEscolhido] = useState("");

  const ativos = state.funcionarios.filter((x) => x.ativo);
  const responsavelId = ativos.some((x) => x.id === u.id) ? u.id : ativos.find((x) => x.cargo !== "instrutor")?.id ?? "";
  const resp = state.funcionarios.find((x) => x.id === responsavelId);
  const calc = calcularOrcamento(state, itens, parseBrl(cond.desconto), parseBrl(cond.entrada), Number(cond.parcelas) || 1, resp?.cargo ?? "atendente");
  const item = (id: string) => state.catalogo.find((c) => c.id === id);
  const setQtd = (itemId: string, qtd: number) => setItens((cur) => qtd <= 0 ? cur.filter((x) => x.itemId !== itemId) : cur.some((x) => x.itemId === itemId) ? cur.map((x) => x.itemId === itemId ? { ...x, qtd } : x) : [...cur, { itemId, qtd }]);
  const out = (r: { ok: boolean; erro?: string }, okTxt: string) => setMsg(r.ok ? { t: okTxt, ok: true } : { t: (r as { erro: string }).erro, ok: false });
  const leadDaRevisao = revisando ? state.leads.find((l) => l.id === state.orcamentos.find((o) => o.id === revisando)?.leadId) : undefined;
  const leadAtual = leadDaRevisao ?? deLead ?? state.leads.find((l) => l.whatsapp.replace(/\D/g, "") === p.whatsapp.replace(/\D/g, "") && p.whatsapp.length >= 14 && l.etapa !== "perdido" && l.etapa !== "convertido");
  const indicacao = p.origem === "Indicação" || p.origem === "Instrutor";

  const limpar = () => { setItens([]); setRevisando(null); setEscolhido(""); setP({ ...p, nome: "", cpf: "", email: "", whatsapp: "", telefone: "", indicadoPor: "", obs: "" }); setCond({ validade: addDays(HOJE, 30), desconto: "", entrada: "", parcelas: "1", aprovadorId: "", justificativa: "" }); };

  const salvar = () => {
    const base = { responsavelId, itens, descontoCents: parseBrl(cond.desconto), entradaCents: parseBrl(cond.entrada), parcelas: Number(cond.parcelas) || 1, validade: cond.validade, hoje: HOJE, aprovadorId: cond.aprovadorId || undefined, justificativa: cond.justificativa || undefined };
    if (revisando) {
      const r = run((s) => revisarOrcamento(s, revisando, { leadId: "", ...base }));
      out(r, "Nova versão criada (as anteriores ficam preservadas).");
      if (r.ok) { setSoOrc(revisando); setAba("relatorio"); limpar(); }
      return;
    }
    const categoria = item(itens[0]?.itemId ?? "")?.categoria ?? "B";
    const r = run((s) => criarOrcamentoDireto(s, { nome: p.nome, cpf: p.cpf, email: p.email || undefined, whatsapp: p.whatsapp, telefone: p.telefone || undefined, categoria, unidade: p.unidade, origem: p.origem, indicadoPor: indicacao ? p.indicadoPor : undefined, obs: p.obs }, base));
    out(r, "Orçamento criado. Abra o WhatsApp para enviar.");
    if (r.ok) { setSoOrc(r.id ?? ""); setSoLead(""); setAba("relatorio"); limpar(); }
  };

  const doFiltro = state.orcamentos.filter((o) => (filtro === "todos" || o.status === filtro) && (!soLead || o.leadId === soLead) && (!soOrc || o.id === soOrc));
  const busca = useBusca(doFiltro, (o) => { const l = state.leads.find((x) => x.id === o.leadId); return [l?.nome, l?.whatsapp, l?.cpf, o.id]; });
  const lista = soLead || soOrc ? doFiltro : busca.visiveis;
  const servicos = itensAtivos(state);

  const acoes = (o: Orcamento) => {
    const lead = state.leads.find((l) => l.id === o.leadId)!;
    const v = o.versoes[o.versoes.length - 1];
    const wa = `https://wa.me/55${lead.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(mensagemWhatsApp(state, o))}`;
    const temPacote = v.itens.some((l) => state.catalogo.find((x) => x.id === l.itemId)?.grupo === "pacote");
    return (
      <div className="flex flex-wrap gap-2">
        {o.status === "rascunho" && (<>
          <a className={btnCls} href={wa} target="_blank" rel="noreferrer"><Icone nome="message" className="h-4 w-4 shrink-0" /> Abrir WhatsApp</a>
          <button className={btn2Cls} onClick={() => { if (confirm("Você já enviou a mensagem pelo WhatsApp?")) out(run((s) => marcarEnviado(s, o.id, true)), "Marcado como enviado."); }}>Já enviei</button>
        </>)}
        {o.status === "enviado" && (<>
          <button className={btnCls} onClick={() => out(run((s) => aprovarOrcamento(s, o.id)), "Orçamento aprovado pelo cliente.")}><Icone nome="thumbs" className="h-4 w-4 shrink-0" /> Cliente aprovou</button>
          <a className={btn2Cls} href={wa} target="_blank" rel="noreferrer"><Icone nome="message" className="h-4 w-4 shrink-0" /> Reenviar</a>
        </>)}
        {o.status === "aprovado" && temPacote && <button className={btnCls} onClick={() => iniciarMatricula(rascunhoDeOrcamento(state, o.id))}><Icone nome="graduation-cap" className="h-4 w-4 shrink-0" /> Iniciar matrícula</button>}
        {o.status === "aprovado" && !temPacote && <button className={btnCls} onClick={() => setConv({ id: o.id, nome: lead.nome, cpf: lead.cpf ? maskCpf(lead.cpf) : "", categoria: lead.categoria })}><Icone nome="receipt" className="h-4 w-4 shrink-0" /> Converter em venda</button>}
        {o.status !== "convertido" && (
          <button className={btn2Cls} onClick={() => {
            setRevisando(o.id); setItens(v.itens); setSoOrc("");
            setCond({ validade: v.validade, desconto: toInput(v.descontoCents), entrada: toInput(v.entradaCents), parcelas: String(v.parcelas), aprovadorId: "", justificativa: "" });
            setAba("novo"); window.scrollTo({ top: 0, behavior: "smooth" });
          }}><Icone nome="pencil" className="h-4 w-4 shrink-0" /> Nova versão</button>
        )}
      </div>
    );
  };

  const podeSalvar = itens.length > 0 && (revisando || (p.nome.trim().length >= 3 && p.cpf.length >= 14 && p.whatsapp.replace(/\D/g, "").length >= 10));

  return (
    <div className="space-y-4">
      <PageHeader titulo="Orçamentos" subtitulo="Cadastre o orçamento com os dados do aluno, envie pelo WhatsApp e, aprovado, inicie a matrícula." />
      <Abas label="Orçamentos" value={aba} onChange={(a) => { setAba(a); if (a === "relatorio") setSoOrc(""); }} options={[{ id: "novo" as const, label: revisando ? "Nova versão" : "Novo orçamento", icone: "file-text" }, { id: "relatorio" as const, label: `Relatório (${state.orcamentos.length})`, icone: "clipboard-list" }]} />
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      {aba === "novo" && (
        <Card title={revisando ? `Nova versão do orçamento ${revisando}` : "Cadastro de orçamento"}>
          <div className="space-y-4">
            {revisando
              ? <p className="rounded-2xl bg-slate-50 px-4 py-2.5 text-sm"><strong>{leadDaRevisao?.nome}</strong> — altere os serviços e as condições abaixo.</p>
              : (<>
                  <div className="grid gap-3 md:grid-cols-[2fr_1fr_2fr]">
                    <label className="block"><span className={rotulo}>Nome do aluno(a) *</span><input className={inputCls} maxLength={80} value={p.nome} onChange={(e) => setP({ ...p, nome: e.target.value })} /></label>
                    <label className="block"><span className={rotulo}>CPF *</span><input className={inputCls} {...attrsCpf} value={p.cpf} onChange={(e) => setP({ ...p, cpf: maskCpf(e.target.value) })} /></label>
                    <label className="block"><span className={rotulo}>E-mail</span><input className={inputCls} type="email" maxLength={80} value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} /></label>
                  </div>
                  <div className="grid gap-3 md:grid-cols-3">
                    <label className="block"><span className={rotulo}>Celular / WhatsApp *</span><input className={inputCls} {...attrsTelefone} value={p.whatsapp} onChange={(e) => setP({ ...p, whatsapp: maskTelefone(e.target.value) })} /></label>
                    <label className="block"><span className={rotulo}>Telefone (opcional)</span><input className={inputCls} {...attrsTelefone} value={p.telefone} onChange={(e) => setP({ ...p, telefone: maskTelefone(e.target.value) })} /></label>
                    <label className="block"><span className={rotulo}>Unidade</span>
                      <select className={inputCls} value={p.unidade} onChange={(e) => setP({ ...p, unidade: e.target.value })}>{unidadesLista(state).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
                    </label>
                  </div>
                </>)}

            <div className="grid gap-3 md:grid-cols-[1fr_2fr_1fr]">
              <label className="block"><span className={rotulo}>Data de validade *</span><input className={inputCls} type="date" min={HOJE} value={cond.validade} onChange={(e) => setCond({ ...cond, validade: e.target.value })} /></label>
              <div>
                <span className={rotulo}>Serviço pretendido *</span>
                <div className="flex gap-2">
                  <select className={inputCls} value={escolhido} onChange={(e) => setEscolhido(e.target.value)} aria-label="Serviço pretendido">
                    <option value="">&lt;selecione&gt;</option>
                    {(["pacote", "avulso", "taxa"] as const).map((g) => (
                      <optgroup key={g} label={g === "pacote" ? "Pacotes de serviço" : g === "avulso" ? "Itens de serviço" : "Taxas estaduais"}>
                        {servicos.filter((c) => c.grupo === g).map((c) => <option key={c.id} value={c.id}>{c.nome.toUpperCase()}{c.categoria ? ` / Categoria: ${c.categoria}` : ""}</option>)}
                      </optgroup>
                    ))}
                  </select>
                  <button type="button" className={btnCls} disabled={!escolhido} onClick={() => { setQtd(escolhido, (itens.find((i) => i.itemId === escolhido)?.qtd ?? 0) + 1); setEscolhido(""); }}>Adicionar</button>
                </div>
              </div>
              {!revisando && (
                <label className="block"><span className={rotulo}>Como soube do CFC</span>
                  <select className={inputCls} value={p.origem} onChange={(e) => setP({ ...p, origem: e.target.value })}>{ORIGENS.map((o) => <option key={o}>{o}</option>)}</select>
                </label>
              )}
            </div>
            {!revisando && indicacao && <label className="block"><span className={rotulo}>Quem indicou</span><input className={inputCls} maxLength={60} value={p.indicadoPor} onChange={(e) => setP({ ...p, indicadoPor: e.target.value })} /></label>}

            {itens.length > 0 && (
              <ul className="divide-y divide-slate-200/70 rounded-2xl bg-slate-50/80 px-4 text-sm ring-1 ring-slate-900/[0.05]">
                {itens.map((l) => { const c = item(l.itemId); return (
                  <li key={l.itemId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="min-w-0 flex-1"><span className="font-medium">{c?.nome}</span>{c?.creditos?.length ? <span className="block text-[11px] text-slate-500">Inclui: {resumoInclui(c)}</span> : null}</span>
                    <Stepper nome={c?.nome ?? "item"} value={l.qtd} onChange={(q) => setQtd(l.itemId, q)} />
                    <span className="w-24 text-right font-medium tabular-nums">{brl((c?.precoCents ?? 0) * l.qtd)}</span>
                    <button type="button" className="text-xs text-red-600 hover:underline" onClick={() => setQtd(l.itemId, 0)}>Remover</button>
                  </li>); })}
              </ul>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block"><span className={rotulo}>Observações para uso interno</span>
                <textarea className={`${inputCls} h-32 resize-none`} maxLength={500} value={p.obs} onChange={(e) => setP({ ...p, obs: e.target.value })} disabled={!!revisando} />
              </label>
              <div>
                <span className={rotulo}>Histórico de observações internas</span>
                <div className="h-32 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                  {leadAtual && leadAtual.historico.length > 0
                    ? <ul className="space-y-1">{[...leadAtual.historico].reverse().map((h, i) => <li key={i}><span className="font-mono text-slate-400">{fmtData(h.em)}</span> {h.texto}</li>)}</ul>
                    : <p className="text-slate-400">Nenhuma observação ainda.</p>}
                </div>
              </div>
            </div>

            <Mais resumo="Condições de pagamento do orçamento (opcional): desconto, entrada e parcelas">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block"><span className={rotulo}>Desconto (R$)</span><Dinheiro className={inputCls} inputMode="decimal" placeholder="0,00" value={cond.desconto} onChange={(e) => setCond({ ...cond, desconto: e.target.value.replace(/[^\d,]/g, "").slice(0, 10) })} /></label>
                <label className="block"><span className={rotulo}>Entrada (R$)</span><Dinheiro className={inputCls} inputMode="decimal" placeholder="0,00" value={cond.entrada} onChange={(e) => setCond({ ...cond, entrada: e.target.value.replace(/[^\d,]/g, "").slice(0, 10) })} /></label>
                <label className="block"><span className={rotulo}>Parcelas do restante</span><select className={inputCls} value={cond.parcelas} onChange={(e) => setCond({ ...cond, parcelas: e.target.value })}>{PARCELAS.map((x) => <option key={x} value={x}>{x}x</option>)}</select></label>
              </div>
              {calc.precisaAprovacao && (
                <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-3">
                  <p className="text-sm text-amber-900">Desconto acima da alçada de {primeiroNome(resp?.nome ?? "")}: escolha quem aprova.</p>
                  <select className={inputCls} value={cond.aprovadorId} onChange={(e) => setCond({ ...cond, aprovadorId: e.target.value })} aria-label="Aprovador">
                    <option value="">&lt;selecione o aprovador&gt;</option>
                    {ativos.filter((x) => x.cargo === "gerente" || x.cargo === "gestor").map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                  </select>
                  <input className={inputCls} placeholder="Motivo da aprovação" value={cond.justificativa} onChange={(e) => setCond({ ...cond, justificativa: e.target.value })} />
                </div>
              )}
            </Mais>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div><p className="text-2xl font-bold tabular-nums">{brl(calc.total)}</p><p className="text-xs text-slate-500">{itens.length === 0 ? "Escolha o serviço pretendido" : `${itens.reduce((a, i) => a + i.qtd, 0)} item(ns)${calc.taxas ? ` · inclui ${brl(calc.taxas)} de taxas` : ""}`}</p></div>
              <div className="flex gap-2">
                <button className={btn2Cls} onClick={() => { limpar(); setMsg({ t: "", ok: true }); }}>Limpar</button>
                <button className={btn2Cls} onClick={() => { setSoOrc(""); setAba("relatorio"); }}><Icone nome="clipboard-list" className="h-4 w-4 shrink-0" /> Relatório</button>
                <button className={btnCls} disabled={!podeSalvar} onClick={salvar}>{revisando ? "Salvar nova versão" : "Novo orçamento"}</button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {aba === "relatorio" && (<>
        <div className="flex flex-wrap items-center gap-2">
          {FILTROS.map((x) => <button key={x.id} type="button" aria-pressed={filtro === x.id} onClick={() => setFiltro(x.id)} className={`rounded-full border px-3.5 py-1 text-xs font-medium transition ${filtro === x.id ? "border-transparent bg-orange-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-orange-300"}`}>{x.label}</button>)}
        </div>
        {(soLead || soOrc) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-orange-50 px-4 py-2.5 text-sm text-orange-900 ring-1 ring-orange-200/70">
            <span>{soOrc ? "Mostrando o orçamento que você acabou de criar." : <>Mostrando só os orçamentos de <strong>{state.leads.find((l) => l.id === soLead)?.nome}</strong>.</>}</span>
            <button type="button" className="font-semibold underline" onClick={() => { setSoLead(""); setSoOrc(""); }}>Mostrar todos</button>
          </div>
        )}
        {!soLead && !soOrc && <CampoBusca b={busca} placeholder="Nome, CPF ou celular do aluno, ou nº do orçamento" />}
        {lista.map((o) => {
          const lead = state.leads.find((l) => l.id === o.leadId)!;
          const v = o.versoes[o.versoes.length - 1];
          const c = calcularOrcamento(state, v.itens, v.descontoCents, v.entradaCents, v.parcelas, state.funcionarios.find((x) => x.id === o.responsavelId)!.cargo);
          return (
            <Card key={o.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{lead.nome} <span className="text-xs font-normal text-slate-500">{o.id} · v{v.n}</span></p>
                  <p className="text-lg font-bold">{brl(c.total)}</p>
                </div>
                <Badge tom={tom[o.status]}>{o.status}</Badge>
              </div>
              <div className="mt-2"><Progresso status={o.status} /></div>
              <div className="mt-3">{acoes(o)}</div>
              <div className="mt-3">
                <Mais resumo="Ver detalhes">
                  <ul className="list-disc pl-5 text-xs">{v.itens.map((l) => <li key={l.itemId}>{l.qtd}x {state.catalogo.find((x) => x.id === l.itemId)?.nome}</li>)}</ul>
                  <p className="text-xs text-slate-600">
                    Desconto {brl(c.desconto)} · entrada {brl(c.entrada)}{c.valoresParcelas.length ? ` + ${c.valoresParcelas.length}x (1ª de ${brl(c.valoresParcelas[0])})` : ""} · válido até {fmtData(v.validade)}<br />
                    Responsável: {nomeFunc(state, o.responsavelId)}{v.aprovacaoDesconto ? ` · desconto aprovado por ${nomeFunc(state, v.aprovacaoDesconto.porId)}` : ""}{o.versoes.length > 1 ? ` · ${o.versoes.length} versões preservadas` : ""}
                  </p>
                  {lead.historico.length > 0 && <p className="text-[11px] text-slate-500">Histórico: {lead.historico.slice(-3).map((h) => h.texto).join(" · ")}</p>}
                </Mais>
              </div>
              {conv?.id === o.id && (
                <div className="mt-3 grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-3">
                  <input className={inputCls} value={conv.nome} onChange={(e) => setConv({ ...conv, nome: e.target.value })} aria-label="Nome do aluno" />
                  <input className={inputCls} {...attrsCpf} aria-label="CPF" value={conv.cpf} onChange={(e) => setConv({ ...conv, cpf: maskCpf(e.target.value) })} />
                  <button className={btnCls} onClick={() => {
                    const r = run((s) => converterOrcamento(s, o.id, { aluno: { nome: conv.nome, cpf: conv.cpf, telefone: lead.whatsapp, unidade: lead.unidade }, operadorId: u.id, caixaId: u.id, categoria: conv.categoria, tipoProcesso: "Primeira habilitação", hoje: HOJE, unidade: lead.unidade }));
                    out(r, "Convertido sem redigitação e sem duplicar vendas."); if (r.ok) setConv(null);
                  }}>Confirmar</button>
                </div>
              )}
            </Card>
          );
        })}
        {lista.length === 0 && <p className="rounded-2xl bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">Nenhum orçamento por aqui.</p>}
        <MaisResultados b={busca} />
      </>)}
    </div>
  );
}
