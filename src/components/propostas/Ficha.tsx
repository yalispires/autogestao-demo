"use client";
// Ficha da oportunidade: tudo da negociação num lugar só, com as ações feitas ali mesmo.
import { useState } from "react";
import { Mais } from "@/components/ui";
import { Aviso, btn2Cls, btnCls, inputCls, useIrPara, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import {
  aberta, alterarResponsavelComercial, aprovarProposta, cancelarProposta, classificarProposta, iniciarNegociacao, oportunidade, podeVer, propostasDe,
  reabrirOportunidade, registrarApoio, transferirAcompanhamento, valoresDaVersao, validadeDe, versaoVigente,
} from "@/domain/propostas";
import { HOJE } from "@/domain/relogio";
import type { Resultado } from "@/domain/types";
import { brl } from "@/lib/money";
import { ContatoForm, ConverterForm, EncerrarForm, EnviarForm, RetornoForm } from "./Acoes";
import { Gaveta, SeloEtapa, SeloStatus, TextoValidade, dm, nomeCurto, rotulo, unCurta } from "./comum";

export type AcaoFicha = "contato" | "retorno" | "enviar" | "converter" | "encerrar" | "responsaveis" | undefined;

export function Ficha({ leadId, acaoInicial, orcInicial, onFechar, onRevisar, onNovaProposta }: { leadId: string; acaoInicial?: AcaoFicha; orcInicial?: string; onFechar: () => void; onRevisar: (orcId: string) => void; onNovaProposta: (leadId: string) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const irPara = useIrPara();
  const lead = state.leads.find((l) => l.id === leadId);
  const [acao, setAcao] = useState<AcaoFicha>(acaoInicial);
  const [orcSel, setOrcSel] = useState(orcInicial);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [cancelando, setCancelando] = useState("");
  const [just, setJust] = useState("");
  const [resp, setResp] = useState({ acompanha: "", comercial: "", motivo: "", apoio: "" });

  if (!lead || !podeVer(state, u.id, lead)) return <Gaveta titulo="Oportunidade" onFechar={onFechar}><p className="text-sm">Esta oportunidade não existe ou você não tem acesso a ela.</p></Gaveta>;
  const o = oportunidade(state, lead, HOJE);
  const propostas = propostasDe(state, lead.id);
  const orc = propostas.find((x) => x.id === orcSel) ?? o.proposta;
  const viva = aberta(o.etapa);
  const equipe = state.funcionarios.filter((f) => f.ativo && f.cargo !== "instrutor");
  const feito = (r: Resultado, texto: string) => { setMsg(r.ok ? { t: texto, ok: true } : { t: r.erro, ok: false }); if (r.ok && acao !== "converter") setAcao(undefined); return r.ok; };
  const abrir = (a: AcaoFicha, id?: string) => { setMsg({ t: "", ok: false }); if (id) setOrcSel(id); setAcao(acao === a && (!id || id === orc?.id) ? undefined : a); };
  const aba = (a: AcaoFicha, texto: string, principal = false) => <button type="button" aria-expanded={acao === a} className={principal ? btnCls : btn2Cls} onClick={() => abrir(a)}>{texto}</button>;
  const dado = (t: string, v: React.ReactNode) => <div><dt className="text-xs text-slate-500">{t}</dt><dd className="text-sm font-semibold text-slate-900">{v}</dd></div>;

  return (
    <Gaveta titulo={`${lead.nome} · categoria ${lead.categoria}`} onFechar={onFechar} travada={!!acao || !!cancelando}>
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2"><h2 className="text-xl font-bold text-[#c2410c]">{lead.nome}</h2><SeloEtapa e={o.etapa} /></div>
        <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
          {dado("Valor vigente", o.proposta ? brl(o.totalCents) : "Sem proposta")}
          {dado("Proposta", o.proposta?.id ?? "—")}
          {dado("Responsável comercial", nomeCurto(state, o.responsavelId))}
          {dado("Quem acompanha", nomeCurto(state, o.acompanhaId))}
          {dado("Unidade", unCurta(lead.unidade))}
          {dado("Origem", `${lead.origem}${lead.indicadoPor ? ` (${lead.indicadoPor})` : ""}`)}
          {dado("WhatsApp", lead.whatsapp)}
          {dado("Oportunidade", `${lead.id}, desde ${dm(o.criadaEm)}`)}
        </dl>
      </header>

      <section aria-label="Próxima ação" className={`rounded-xl border p-3 text-sm ${o.atrasada ? "border-red-200 bg-red-50" : "border-slate-200 bg-slate-50"}`}>
        {!viva ? <p>{o.etapa === "ganha" ? "Venda fechada: não há mais retornos desta negociação." : `Encerrada em ${dm(lead.desfecho?.em)}${lead.desfecho?.motivo ? `: ${lead.desfecho.motivo}` : ""}.`}</p>
          : o.proximoContato ? <p><strong>{o.atrasada ? "Atrasado: " : "Próximo passo: "}</strong>{lead.proximaAcao ?? "Retornar contato"}, por {nomeCurto(state, o.acompanhaId)}, em {dm(o.proximoContato)}.</p>
          : <p><strong>Sem próximo passo marcado.</strong> {lead.semAcompanhamento ? "O cliente pediu para não receber retornos." : "Agende um retorno para não esquecer esta negociação."}</p>}
      </section>

      <div className="flex flex-wrap gap-2">
        {viva ? (<>
          {aba("contato", "Registrar contato", true)}{aba("retorno", "Agendar retorno")}
          {o.proposta && aba("converter", "Converter em venda")}
          <button type="button" className={btn2Cls} onClick={() => onNovaProposta(lead.id)}>{propostas.length ? "Outra opção de orçamento" : "Fazer orçamento"}</button>
          {aba("encerrar", "Encerrar sem venda")}
          {u.gerencia && aba("responsaveis", "Responsáveis")}
        </>) : o.etapa !== "ganha" ? (
          <button type="button" className={btnCls} onClick={() => feito(run((s) => reabrirOportunidade(s, { leadId: lead.id, usuarioId: u.id, hoje: HOJE })), "Oportunidade reaberta, com o histórico preservado.")}>Reabrir oportunidade</button>
        ) : <button type="button" className={btn2Cls} onClick={() => irPara("vendas")}>Ver em Autoria das vendas</button>}
      </div>
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      {acao === "contato" && viva && <ContatoForm lead={lead} feito={feito} onPerda={() => setAcao("encerrar")} onAprovar={() => setAcao("converter")} />}
      {acao === "retorno" && viva && <RetornoForm lead={lead} feito={feito} />}
      {acao === "encerrar" && viva && <EncerrarForm lead={lead} feito={feito} />}
      {acao === "converter" && <ConverterForm lead={lead} propostas={propostas} inicial={orc?.id} feito={feito} onRevalidar={onRevisar} />}
      {acao === "enviar" && orc && <EnviarForm key={`${orc.id}-${versaoVigente(orc).n}`} lead={lead} orc={orc} feito={feito} />}
      {acao === "responsaveis" && viva && u.gerencia && (
        <div className="space-y-3 rounded-xl border border-orange-300 bg-slate-50 p-4">
          <div className="flex flex-wrap items-end gap-2">
            <label className="block min-w-48 flex-1"><span className={rotulo}>Passar o acompanhamento para</span><select className={inputCls} value={resp.acompanha} onChange={(e) => setResp({ ...resp, acompanha: e.target.value })}><option value="">Selecione…</option>{equipe.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>
            <button type="button" className={btnCls} disabled={!resp.acompanha} onClick={() => feito(run((s) => transferirAcompanhamento(s, { leadId: lead.id, paraId: resp.acompanha, usuarioId: u.id, hoje: HOJE })), "Acompanhamento redistribuído. O crédito comercial não mudou.")}>Redistribuir</button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block min-w-48 flex-1"><span className={rotulo}>Registrar apoio na negociação</span><select className={inputCls} value={resp.apoio} onChange={(e) => setResp({ ...resp, apoio: e.target.value })}><option value="">Selecione…</option>{equipe.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>
            <button type="button" className={btn2Cls} disabled={!resp.apoio} onClick={() => feito(run((s) => registrarApoio(s, { leadId: lead.id, funcionarioId: resp.apoio, usuarioId: u.id, hoje: HOJE })), "Apoio registrado.")}>Registrar apoio</button>
          </div>
          <Mais resumo="Mudar o responsável comercial (muda o crédito da venda)">
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block"><span className={rotulo}>Novo responsável comercial</span><select className={inputCls} value={resp.comercial} onChange={(e) => setResp({ ...resp, comercial: e.target.value })}><option value="">Selecione…</option>{equipe.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>
              <label className="block"><span className={rotulo}>Justificativa *</span><input className={inputCls} maxLength={150} value={resp.motivo} onChange={(e) => setResp({ ...resp, motivo: e.target.value })} /></label>
            </div>
            <button type="button" className={btn2Cls} disabled={!resp.comercial || resp.motivo.trim().length < 5} onClick={() => feito(run((s) => alterarResponsavelComercial(s, { leadId: lead.id, paraId: resp.comercial, justificativa: resp.motivo, usuarioId: u.id, hoje: HOJE })), "Responsável comercial alterado e registrado no histórico.")}>Mudar responsável</button>
          </Mais>
        </div>
      )}

      <section aria-labelledby="f-propostas" className="space-y-3">
        <h3 id="f-propostas" className="font-semibold text-slate-900">Propostas ({propostas.length})</h3>
        {propostas.length === 0 && <p className="text-sm text-slate-600">Ainda não há orçamento para esta negociação.</p>}
        {[...propostas].reverse().map((p) => {
          const v = versaoVigente(p), c = valoresDaVersao(state, p);
          const mexivel = viva && p.status !== "convertido" && p.status !== "cancelado";
          return (
            <article key={p.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold">{p.id}, versão {v.n}{o.proposta?.id === p.id && propostas.length > 1 ? " (vigente)" : ""}</p>
                <span className="flex items-center gap-2"><SeloStatus s={p.status} /><span className="text-xs"><TextoValidade v={validadeDe(state, v, HOJE)} data={v.validade} /></span></span>
              </div>
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead className="text-left text-xs text-slate-500"><tr><th className="py-1 font-medium">Serviço</th><th className="px-2 text-right font-medium">Qtd.</th><th className="px-2 text-right font-medium">Unitário</th><th className="text-right font-medium">Valor</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{v.itens.map((i) => { const x = state.catalogo.find((y) => y.id === i.itemId); const un = v.precos?.[i.itemId] ?? x?.precoCents ?? 0; return <tr key={i.itemId}><td className="py-1">{x?.nome}{x?.grupo === "taxa" ? " (taxa, repassada ao órgão)" : ""}</td><td className="px-2 text-right">{i.qtd}</td><td className="px-2 text-right">{brl(un)}</td><td className="text-right">{brl(un * i.qtd)}</td></tr>; })}</tbody>
              </table></div>
              <p className="text-sm">Subtotal {brl(c.comercial)}{c.desconto ? ` · desconto ${brl(c.desconto)}` : ""}{c.taxas ? ` · taxas ${brl(c.taxas)}` : ""} · <strong>total {brl(c.total)}</strong>{c.entrada ? ` · entrada ${brl(c.entrada)}` : ""}{c.valoresParcelas.length ? ` · restante em ${c.valoresParcelas.length}x` : ""}</p>
              {v.aprovacaoDesconto && <p className="text-xs text-slate-600">Desconto aprovado por {nomeCurto(state, v.aprovacaoDesconto.porId)}: {v.aprovacaoDesconto.justificativa}</p>}
              {p.encerramento && <p className="text-xs text-slate-600">Encerrada em {dm(p.encerramento.em)}: {p.encerramento.motivo}</p>}
              {p.status === "indefinido" && (
                <div className="flex flex-wrap items-center gap-2 text-sm"><span>Orçamento antigo sem situação. Em que pé está?</span>
                  {([["rascunho", "Não foi enviado"], ["enviado", "Aguardando resposta"], ["negociacao", "Em negociação"], ["recusado", "Recusado"]] as const).map(([st, nome]) => <button key={st} type="button" className={`${btn2Cls} !py-1 text-xs`} onClick={() => feito(run((s) => classificarProposta(s, p.id, st, { usuarioId: u.id, hoje: HOJE })), "Situação registrada.")}>{nome}</button>)}
                </div>
              )}
              {mexivel && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={`${btn2Cls} !py-1.5 text-xs`} onClick={() => abrir("enviar", p.id)}>{p.status === "rascunho" ? "Ver e enviar" : "Ver e compartilhar"}</button>
                  <button type="button" className={`${btn2Cls} !py-1.5 text-xs`} onClick={() => onRevisar(p.id)}>Nova versão</button>
                  {p.status === "enviado" && <button type="button" className={`${btn2Cls} !py-1.5 text-xs`} onClick={() => feito(run((s) => iniciarNegociacao(s, p.id, { usuarioId: u.id, hoje: HOJE })), "Marcada como em negociação.")}>Está negociando</button>}
                  {(p.status === "enviado" || p.status === "negociacao") && <button type="button" className={`${btn2Cls} !py-1.5 text-xs`} onClick={() => feito(run((s) => aprovarProposta(s, p.id, { usuarioId: u.id, hoje: HOJE })), "Cliente aprovou. Falta converter em venda.")}>Cliente aprovou</button>}
                  <button type="button" className="rounded px-2 text-xs text-slate-600 underline-offset-4 hover:underline" onClick={() => { setCancelando(cancelando === p.id ? "" : p.id); setJust(""); }}>Cancelar proposta</button>
                </div>
              )}
              {cancelando === p.id && <div className="flex flex-wrap gap-2"><input className={`${inputCls} !w-72`} aria-label="Justificativa do cancelamento" placeholder="Por que cancelar?" value={just} onChange={(e) => setJust(e.target.value)} /><button type="button" className={btnCls} onClick={() => { if (feito(run((s) => cancelarProposta(s, p.id, { usuarioId: u.id, hoje: HOJE, justificativa: just })), "Proposta cancelada; o histórico fica.")) setCancelando(""); }}>Confirmar cancelamento</button></div>}
              {p.versoes.length > 1 && (
                <Mais resumo={`Versões anteriores (${p.versoes.length - 1}, substituídas)`}>
                  <ul className="space-y-1 text-xs">{[...p.versoes].slice(0, -1).reverse().map((a) => { const cv = valoresDaVersao(state, p, a); return <li key={a.n}><strong>Versão {a.n}</strong> de {dm(a.criadoEm)}: {a.itens.map((i) => `${i.qtd}x ${state.catalogo.find((y) => y.id === i.itemId)?.nome}`).join("; ")}. Total {brl(cv.total)}{cv.desconto ? `, desconto ${brl(cv.desconto)}` : ""}, válida até {dm(a.validade)}.</li>; })}</ul>
                  {v.motivo && <p className="text-xs">Motivo da última revisão: {v.motivo} (por {nomeCurto(state, v.criadoPorId)}).</p>}
                </Mais>
              )}
            </article>
          );
        })}
      </section>

      <section aria-labelledby="f-hist">
        <h3 id="f-hist" className="mb-2 font-semibold text-slate-900">Histórico</h3>
        <ol className="space-y-2 border-l-2 border-slate-200 pl-4">
          {[...lead.historico].reverse().map((h, i) => (
            <li key={i} className="relative text-sm"><span aria-hidden className="absolute -left-[1.4rem] top-1.5 h-2.5 w-2.5 rounded-full bg-orange-600" />
              <p className="text-slate-900">{h.texto}</p>
              <p className="text-xs text-slate-500">{dm(h.em)}{h.hora ? ` às ${h.hora}` : ""}{h.porId ? ` · ${nomeCurto(state, h.porId)}` : ""}</p>
            </li>
          ))}
        </ol>
        {lead.obs && <p className="mt-3 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{lead.obs}</p>}
      </section>
    </Gaveta>
  );
}
