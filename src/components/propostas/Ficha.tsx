"use client";
import { usePodeAbrir } from "@/components/navegacao";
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
import { Gaveta, SeloEtapa, SeloStatus, dm, linkCls, nomeCurto, rotulo, unCurta } from "./comum";

export type AcaoFicha = "contato" | "retorno" | "enviar" | "converter" | "encerrar" | "responsaveis" | undefined;

export function Ficha({ leadId, acaoInicial, orcInicial, onFechar, onRevisar, onNovaProposta }: { leadId: string; acaoInicial?: AcaoFicha; orcInicial?: string; onFechar: () => void; onRevisar: (orcId: string) => void; onNovaProposta: (leadId: string) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const irPara = useIrPara();
  const podeAbrir = usePodeAbrir();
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
  const atual = o.proposta;
  const vencida = !!atual && versaoVigente(atual).validade < HOJE;
  const aprovar = (id: string) => feito(run((s) => aprovarProposta(s, id, { usuarioId: u.id, hoje: HOJE })), "Cliente aprovou. Falta converter em venda.");
  type Botao = { texto: string; fazer: () => void };
  const contato: Botao = { texto: "Registrar contato", fazer: () => abrir("contato") };
  const naoFecha: Botao = { texto: "Não vai fechar", fazer: () => abrir("encerrar") };
  const quando = o.proximoContato ? (o.atrasada ? `atrasado desde ${dm(o.proximoContato)}` : o.paraHoje ? "para hoje" : `em ${dm(o.proximoContato)}`) : "sem data marcada";
  const agora: { titulo: string; texto: string; principal?: Botao; outros: Botao[] } =
    o.etapa === "ganha" ? { titulo: "Venda fechada", texto: "Não há mais nada a fazer nesta negociação.", outros: podeAbrir("vendas") ? [{ texto: "Ver em Autoria das vendas", fazer: () => irPara("vendas") }] : [] }
    : !viva ? { titulo: "Negociação encerrada", texto: `Encerrada em ${dm(lead.desfecho?.em)}${lead.desfecho?.motivo ? `: ${lead.desfecho.motivo}` : ""}.`, principal: { texto: "Reabrir oportunidade", fazer: () => feito(run((s) => reabrirOportunidade(s, { leadId: lead.id, usuarioId: u.id, hoje: HOJE })), "Oportunidade reaberta, com o histórico preservado.") }, outros: [] }
    : !atual || atual.status === "recusado" || atual.status === "cancelado" ? { titulo: "Faça o orçamento", texto: `Retorno ${quando}.`, principal: { texto: "Fazer orçamento", fazer: () => onNovaProposta(lead.id) }, outros: [contato] }
    : atual.status === "indefinido" ? { titulo: "Diga em que pé está este orçamento", texto: "É um orçamento antigo: escolha a situação logo abaixo.", outros: [] }
    : atual.status === "aprovado" ? { titulo: "Cliente aprovou: finalize a venda", texto: "Aprovar ainda não é venda. Converta para registrar.", principal: { texto: "Converter em venda", fazer: () => abrir("converter") }, outros: [contato] }
    : vencida ? { titulo: "O orçamento venceu", texto: "Confira os preços e dê uma nova validade antes de continuar.", principal: { texto: "Atualizar o orçamento", fazer: () => onRevisar(atual.id) }, outros: [contato, naoFecha] }
    : atual.status === "rascunho" ? { titulo: "Envie o orçamento ao cliente", texto: "Depois do envio, o sistema agenda o retorno sozinho.", principal: { texto: "Enviar orçamento", fazer: () => abrir("enviar", atual.id) }, outros: [] }
    : { titulo: lead.proximaAcao ?? "Saber se avaliou a proposta", texto: `Retorno ${quando}, com ${nomeCurto(state, o.acompanhaId)}.`, principal: contato, outros: [{ texto: "Cliente aprovou", fazer: () => aprovar(atual.id) }, naoFecha] };

  const jaTem = (texto: string) => agora.principal?.texto === texto || agora.outros.some((b) => b.texto === texto);
  const maisOpcoes: Botao[] = !viva ? [] : [
    contato,
    { texto: "Agendar retorno", fazer: () => abrir("retorno") },
    ...(atual ? [{ texto: "Converter em venda", fazer: () => abrir("converter") }, { texto: "Outra opção de orçamento", fazer: () => onNovaProposta(lead.id) }] : []),
    ...(atual?.status === "enviado" ? [{ texto: "Está negociando", fazer: () => { feito(run((s) => iniciarNegociacao(s, atual.id, { usuarioId: u.id, hoje: HOJE })), "Marcada como em negociação."); } }] : []),
    ...(!jaTem("Não vai fechar") ? [{ texto: "Encerrar sem venda", fazer: () => abrir("encerrar") }] : []),
    ...(u.gerencia ? [{ texto: "Responsáveis", fazer: () => abrir("responsaveis") }] : []),
  ].filter((b) => !jaTem(b.texto));

  const cartaoProposta = (p: (typeof propostas)[number]) => {
    const v = versaoVigente(p), c = valoresDaVersao(state, p);
    const mexivel = viva && p.status !== "convertido" && p.status !== "cancelado";
    const link = linkCls + " text-sm";
    return (
      <article key={p.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">{p.id}{v.n > 1 ? `, versão ${v.n}` : ""}</p>
          <span className="flex items-center gap-2"><SeloStatus s={p.status} /></span>
        </div>
        <ul className="space-y-0.5 text-sm">{v.itens.map((i) => { const x = state.catalogo.find((y) => y.id === i.itemId); return <li key={i.itemId} className="flex justify-between gap-3"><span>{i.qtd}x {x?.nome}{x?.grupo === "taxa" ? " (taxa)" : ""}</span><span className="whitespace-nowrap tabular-nums">{brl((v.precos?.[i.itemId] ?? x?.precoCents ?? 0) * i.qtd)}</span></li>; })}</ul>
        <p className="flex flex-wrap justify-between gap-x-3 border-t border-slate-100 pt-2 text-sm"><span className="text-xs text-slate-600">{c.desconto ? `desconto ${brl(c.desconto)} · ` : ""}{c.entrada ? `entrada ${brl(c.entrada)} · ` : ""}{c.valoresParcelas.length > 1 ? `restante em ${c.valoresParcelas.length}x · ` : ""}válido até {dm(v.validade)}{validadeDe(state, v, HOJE) === "vencida" && p.status !== "convertido" ? " (vencido)" : ""}</span><strong className="tabular-nums">Total {brl(c.total)}</strong></p>
        {v.aprovacaoDesconto && <p className="text-xs text-slate-600">Desconto aprovado por {nomeCurto(state, v.aprovacaoDesconto.porId)}: {v.aprovacaoDesconto.justificativa}</p>}
        {p.encerramento && <p className="text-xs text-slate-600">Encerrada em {dm(p.encerramento.em)}: {p.encerramento.motivo}</p>}
        {p.status === "indefinido" && (
          <div className="flex flex-wrap items-center gap-2 text-sm"><span>Orçamento antigo sem situação. Em que pé está?</span>
            {([["rascunho", "Não foi enviado"], ["enviado", "Aguardando resposta"], ["negociacao", "Em negociação"], ["recusado", "Recusado"]] as const).map(([st, nome]) => <button key={st} type="button" className={`${btn2Cls} !py-1 text-xs`} onClick={() => feito(run((s) => classificarProposta(s, p.id, st, { usuarioId: u.id, hoje: HOJE })), "Situação registrada.")}>{nome}</button>)}
          </div>
        )}
        {mexivel && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <button type="button" className={link} onClick={() => abrir("enviar", p.id)}>Ver e enviar</button>
            <button type="button" className={link} onClick={() => onRevisar(p.id)}>Alterar (nova versão)</button>
            {p.id !== atual?.id && (p.status === "enviado" || p.status === "negociacao") && <button type="button" className={link} onClick={() => aprovar(p.id)}>Cliente aprovou esta</button>}
            <button type="button" className="ml-auto rounded text-xs text-slate-500 underline-offset-4 hover:underline" onClick={() => { setCancelando(cancelando === p.id ? "" : p.id); setJust(""); }}>Cancelar proposta</button>
          </div>
        )}
        {cancelando === p.id && <div className="flex flex-wrap gap-2"><input className={`${inputCls} !w-72`} aria-label="Justificativa do cancelamento" placeholder="Por que cancelar?" value={just} onChange={(e) => setJust(e.target.value)} /><button type="button" className={btnCls} onClick={() => { if (feito(run((s) => cancelarProposta(s, p.id, { usuarioId: u.id, hoje: HOJE, justificativa: just })), "Proposta cancelada; o histórico fica.")) setCancelando(""); }}>Confirmar cancelamento</button></div>}
        {p.versoes.length > 1 && (
          <Mais resumo={`Versões anteriores (${p.versoes.length - 1})`}>
            <ul className="space-y-1 text-xs">{[...p.versoes].slice(0, -1).reverse().map((x) => { const cv = valoresDaVersao(state, p, x); return <li key={x.n}><strong>Versão {x.n}</strong> de {dm(x.criadoEm)}: {x.itens.map((i) => `${i.qtd}x ${state.catalogo.find((y) => y.id === i.itemId)?.nome}`).join("; ")}. Total {brl(cv.total)}{cv.desconto ? `, desconto ${brl(cv.desconto)}` : ""}, válida até {dm(x.validade)}.</li>; })}</ul>
            {v.motivo && <p className="text-xs">Motivo da última revisão: {v.motivo} (por {nomeCurto(state, v.criadoPorId)}).</p>}
          </Mais>
        )}
      </article>
    );
  };
  const outras = propostas.filter((p) => p.id !== atual?.id).reverse();
  const formAberto = !!acao && (viva || acao === "converter");
  const dado = (t: string, v: React.ReactNode) => <div><dt className="text-xs text-slate-500">{t}</dt><dd className="text-sm font-semibold text-slate-900">{v}</dd></div>;

  return (
    <Gaveta titulo={`${lead.nome} · categoria ${lead.categoria}`} onFechar={onFechar} travada={!!acao || !!cancelando}>
      <header className="space-y-1">
        <div className="flex flex-wrap items-center gap-2"><h2 className="text-xl font-bold text-[#c2410c]">{lead.nome}</h2><SeloEtapa e={o.etapa} /></div>
        <p className="text-sm text-slate-600">{o.proposta ? <><strong className="text-slate-900">{brl(o.totalCents)}</strong> · </> : null}Categoria {lead.categoria} · {lead.whatsapp}</p>
      </header>
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      {formAberto ? (
        <button type="button" className={linkCls + " text-sm"} onClick={() => { setAcao(undefined); setMsg({ t: "", ok: false }); }}>← Voltar para a negociação</button>
      ) : (
        <section aria-label="O que fazer agora" className={`space-y-3 rounded-xl border-2 p-4 ${o.atrasada ? "border-red-300 bg-red-50" : "border-orange-300 bg-slate-50"}`}>
          <div>
            <p className="text-xs font-semibold text-slate-600">O que fazer agora</p>
            <h3 className="text-lg font-bold text-slate-900">{agora.titulo}</h3>
            <p className="text-sm text-slate-700">{agora.texto}</p>
          </div>
          {(agora.principal || agora.outros.length > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              {agora.principal && <button type="button" className={btnCls} onClick={agora.principal.fazer}>{agora.principal.texto}</button>}
              {agora.outros.map((b) => <button key={b.texto} type="button" className={btn2Cls} onClick={b.fazer}>{b.texto}</button>)}
            </div>
          )}
          {maisOpcoes.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-slate-600">Mais opções</summary>
              <ul className="mt-2 grid gap-x-4 gap-y-2 sm:grid-cols-2">{maisOpcoes.map((b) => <li key={b.texto}><button type="button" className={linkCls + " text-sm"} onClick={b.fazer}>{b.texto}</button></li>)}</ul>
            </details>
          )}
        </section>
      )}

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

      {!formAberto && (<>
        {atual && (
          <section aria-label="Orçamento atual" className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Orçamento atual</h3>
            {cartaoProposta(atual)}
          </section>
        )}
        {outras.length > 0 && <Mais resumo={`Outras opções de orçamento (${outras.length})`}><div className="space-y-2">{outras.map(cartaoProposta)}</div></Mais>}
        <Mais resumo="Dados da negociação">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {dado("Unidade", unCurta(lead.unidade))}
            {dado("Como soube", `${lead.origem}${lead.indicadoPor ? ` (${lead.indicadoPor})` : ""}`)}
            {dado("Responsável comercial", nomeCurto(state, o.responsavelId))}
            {dado("Quem acompanha", nomeCurto(state, o.acompanhaId))}
            {dado("Aberta em", dm(o.criadaEm))}
            {dado("Código", lead.id)}
          </dl>
          {lead.obs && <p className="whitespace-pre-line text-xs text-slate-700">{lead.obs}</p>}
        </Mais>
        <Mais resumo={`Histórico (${lead.historico.length})`}>
          <ol className="space-y-2 border-l-2 border-slate-200 pl-4">
            {[...lead.historico].reverse().map((h, i) => (
              <li key={i} className="relative text-sm"><span aria-hidden className="absolute -left-[1.4rem] top-1.5 h-2.5 w-2.5 rounded-full bg-orange-600" />
                <p className="text-slate-900">{h.texto}</p>
                <p className="text-xs text-slate-500">{dm(h.em)}{h.hora ? ` às ${h.hora}` : ""}{h.porId ? ` · ${nomeCurto(state, h.porId)}` : ""}</p>
              </li>
            ))}
          </ol>
        </Mais>
      </>)}
    </Gaveta>
  );
}
