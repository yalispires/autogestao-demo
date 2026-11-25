"use client";
// Formulário de orçamento (o mesmo de antes), usado para criar e para fazer nova versão.
import { useState } from "react";
import { Dinheiro } from "@/components/Dinheiro";
import { Card, Mais, Stepper } from "@/components/ui";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { unidadesLista } from "@/domain/cadastro";
import { itensAtivos, resumoInclui } from "@/domain/catalogo";
import { calcularOrcamento } from "@/domain/engine";
import { criarOrcamentoDireto } from "@/domain/orcamento";
import { NOME_ETAPA, aberta, historicoDaPessoa, reabrirOportunidade, regrasComerciais, revisarProposta, valoresDaVersao, versaoVigente } from "@/domain/propostas";
import { HOJE } from "@/domain/relogio";
import type { LinhaItem } from "@/domain/types";
import { attrsCpf, attrsTelefone, maskCpf, maskTelefone } from "@/lib/mask";
import { addDays, brl, fmtData, parseBrl, primeiroNome, toInput } from "@/lib/money";
import { rotulo } from "./comum";

export const ORIGENS = ["Fachada", "Indicação", "Instrutor", "WhatsApp", "Instagram", "Google", "Presencial", "Campanha", "Outro"];
const PARCELAS = ["1", "2", "3", "4", "5", "6", "10", "12"];

export function NovoOrcamento({ leadId, revisarId, onPronto, onCancelar }: { leadId?: string; revisarId?: string; onPronto: (leadId: string, texto: string) => void; onCancelar: () => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const revisao = state.orcamentos.find((o) => o.id === revisarId);
  const deLead = state.leads.find((l) => l.id === (revisao?.leadId ?? leadId));
  const anterior = revisao && versaoVigente(revisao);
  const validadePadrao = addDays(HOJE, regrasComerciais(state).validadeDias);

  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [p, setP] = useState({
    nome: deLead?.nome ?? "", cpf: deLead?.cpf ? maskCpf(deLead.cpf) : "", email: deLead?.email ?? "", whatsapp: deLead?.whatsapp ?? "", telefone: deLead?.telefone ?? "",
    unidade: deLead?.unidade ?? "", origem: deLead?.origem ?? "", indicadoPor: deLead?.indicadoPor ?? "", obs: "",
  });
  const [cond, setCond] = useState({
    validade: anterior && anterior.validade >= HOJE ? anterior.validade : validadePadrao, desconto: anterior ? toInput(anterior.descontoCents) : "",
    entrada: anterior ? toInput(anterior.entradaCents) : "", parcelas: String(anterior?.parcelas ?? 1), aprovadorId: "", justificativa: "",
  });
  const [motivo, setMotivo] = useState(anterior && anterior.validade < HOJE ? "Revalidação de preços e validade" : "");
  const [itens, setItens] = useState<LinhaItem[]>(anterior?.itens ?? []);
  const [escolhido, setEscolhido] = useState("");
  const [outra, setOutra] = useState(false);

  const ativos = state.funcionarios.filter((x) => x.ativo);
  const responsavelId = revisao?.responsavelId ?? (ativos.some((x) => x.id === u.id) ? u.id : ativos.find((x) => x.cargo !== "instrutor")?.id ?? "");
  const resp = state.funcionarios.find((x) => x.id === responsavelId);
  const calc = calcularOrcamento(state, itens, parseBrl(cond.desconto), parseBrl(cond.entrada), Number(cond.parcelas) || 1, resp?.cargo ?? "atendente");
  const item = (id: string) => state.catalogo.find((c) => c.id === id);
  const setQtd = (itemId: string, qtd: number) => setItens((cur) => qtd <= 0 ? cur.filter((x) => x.itemId !== itemId) : cur.some((x) => x.itemId === itemId) ? cur.map((x) => x.itemId === itemId ? { ...x, qtd } : x) : [...cur, { itemId, qtd }]);
  const indicacao = p.origem === "Indicação" || p.origem === "Instrutor";
  const categoria = item(itens[0]?.itemId ?? "")?.categoria ?? deLead?.categoria ?? "B";
  const precoMudou = !!anterior?.precos && anterior.itens.some((i) => item(i.itemId) && anterior.precos![i.itemId] !== undefined && anterior.precos![i.itemId] !== item(i.itemId)!.precoCents);

  // a mesma pessoa já passou por aqui? (evita cadastro repetido e mostra o histórico)
  const conhecida = !revisao && !leadId ? historicoDaPessoa(state, { whatsapp: p.whatsapp, cpf: p.cpf }) : undefined;
  const emAberto = conhecida?.leads.find((x) => aberta(x.etapa));
  const encerrada = !emAberto ? conhecida?.leads.find((x) => x.etapa !== "ganha") : undefined;

  const salvar = () => {
    const base = { responsavelId, itens, descontoCents: parseBrl(cond.desconto), entradaCents: parseBrl(cond.entrada), parcelas: Number(cond.parcelas) || 1, validade: cond.validade, hoje: HOJE, aprovadorId: cond.aprovadorId || undefined, justificativa: cond.justificativa || undefined };
    if (revisao) {
      const r = run((s) => revisarProposta(s, revisao.id, { ...base, leadId: revisao.leadId, motivo, usuarioId: u.id }));
      if (!r.ok) return setMsg({ t: r.erro, ok: false });
      return onPronto(revisao.leadId, "Nova versão salva. As anteriores continuam guardadas.");
    }
    let ligado = "";
    const r = run((s) => {
      const x = criarOrcamentoDireto(s, { nome: p.nome, cpf: p.cpf, email: p.email || undefined, whatsapp: p.whatsapp, telefone: p.telefone || undefined, categoria, unidade: p.unidade, origem: p.origem, indicadoPor: indicacao ? p.indicadoPor : undefined, obs: p.obs, outraNegociacao: outra }, base);
      if (x.ok) ligado = x.state.orcamentos.find((o) => o.id === x.id)?.leadId ?? "";
      return x;
    });
    if (!r.ok) return setMsg({ t: r.erro, ok: false });
    onPronto(ligado, "Orçamento criado e já está no acompanhamento. Envie ao cliente.");
  };

  const pode = itens.length > 0 && (revisao ? motivo.trim().length >= 3 : p.nome.trim().length >= 3 && (p.cpf === "" || p.cpf.length >= 14) && !!p.unidade && !!p.origem && p.whatsapp.replace(/\D/g, "").length >= 10);

  return (
    <Card title={revisao ? `Nova versão do orçamento ${revisao.id}` : "Cadastro de orçamento"} action={<button type="button" className={btn2Cls} onClick={onCancelar}>Voltar</button>}>
      <div className="space-y-4">
        {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
        {revisao ? (
          <>
            <p className="rounded-xl bg-slate-50 px-4 py-2.5 text-sm"><strong>{deLead?.nome}</strong>: altere os serviços e as condições. A versão atual fica guardada.</p>
            {precoMudou && <p role="status" className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900">Os preços do catálogo mudaram. Antes: <strong>{brl(valoresDaVersao(state, revisao).total)}</strong>; com os preços de hoje, estes itens somam <strong>{brl(calc.total)}</strong>. Confirme com o cliente.</p>}
          </>
        ) : (<>
          <div className="grid gap-3 md:grid-cols-[2fr_1fr_2fr]">
            <label className="block"><span className={rotulo}>Nome do aluno(a) *</span><input className={inputCls} maxLength={80} autoComplete="off" value={p.nome} onChange={(e) => setP({ ...p, nome: e.target.value })} /></label>
            <label className="block"><span className={rotulo}>CPF (opcional)</span><input className={inputCls} {...attrsCpf} value={p.cpf} onChange={(e) => setP({ ...p, cpf: maskCpf(e.target.value) })} /></label>
            <label className="block"><span className={rotulo}>E-mail</span><input className={inputCls} type="email" maxLength={80} value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} /></label>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="block"><span className={rotulo}>Celular / WhatsApp *</span><input className={inputCls} {...attrsTelefone} value={p.whatsapp} onChange={(e) => setP({ ...p, whatsapp: maskTelefone(e.target.value) })} /></label>
            <label className="block"><span className={rotulo}>Telefone (opcional)</span><input className={inputCls} {...attrsTelefone} value={p.telefone} onChange={(e) => setP({ ...p, telefone: maskTelefone(e.target.value) })} /></label>
            <label className="block"><span className={rotulo}>Unidade *</span><select className={inputCls} required value={p.unidade} disabled={!!leadId} onChange={(e) => setP({ ...p, unidade: e.target.value })}><option value="" disabled>Selecione</option>{unidadesLista(state).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
          </div>
          {conhecida && (conhecida.aluno || conhecida.leads.length > 0) && (
            <div role="status" className="rounded-xl bg-sky-50 px-4 py-2.5 text-sm text-sky-900">
              <p className="font-semibold">Essa pessoa já passou por aqui.{conhecida.aluno ? ` Já é aluna(o) (${conhecida.aluno.codigo}): o cadastro será reaproveitado.` : ""}</p>
              {conhecida.leads.length > 0 && <ul className="text-xs">{conhecida.leads.map((x) => <li key={x.lead.id}>{x.lead.nome}, categoria {x.lead.categoria}: {NOME_ETAPA[x.etapa]}</li>)}</ul>}
              {emAberto && <p className="mt-1 text-xs">Este orçamento entra na negociação aberta, como mais uma opção.</p>}
              {emAberto && emAberto.lead.categoria !== categoria && itens.length > 0 && <label className="mt-1 flex items-center gap-2 text-xs"><input type="checkbox" checked={outra} onChange={(e) => setOutra(e.target.checked)} /> É outra contratação: abrir uma negociação separada</label>}
              {encerrada && encerrada.etapa !== "ganha" && <button type="button" className={`${btn2Cls} mt-2 !py-1 text-xs`} onClick={() => { const r = run((s) => reabrirOportunidade(s, { leadId: encerrada.lead.id, usuarioId: u.id, hoje: HOJE, motivo: "Voltou a pedir orçamento" })); setMsg(r.ok ? { t: "Negociação anterior reaberta: o orçamento vai entrar nela.", ok: true } : { t: r.erro, ok: false }); }}>Reabrir a negociação anterior</button>}
            </div>
          )}
        </>)}

        <div className="grid gap-3 md:grid-cols-[1fr_2fr_1fr]">
          <label className="block"><span className={rotulo}>Data de validade *</span><input className={inputCls} type="date" min={HOJE} value={cond.validade} onChange={(e) => setCond({ ...cond, validade: e.target.value })} /></label>
          <div>
            <span className={rotulo}>Serviço pretendido *</span>
            <div className="flex gap-2">
              <select className={inputCls} value={escolhido} onChange={(e) => setEscolhido(e.target.value)} aria-label="Serviço pretendido">
                <option value="">Selecione</option>
                {(["pacote", "avulso", "taxa"] as const).map((g) => (
                  <optgroup key={g} label={g === "pacote" ? "Pacotes de serviço" : g === "avulso" ? "Itens de serviço" : "Taxas estaduais"}>
                    {itensAtivos(state).filter((c) => c.grupo === g).map((c) => <option key={c.id} value={c.id}>{c.nome.toUpperCase()}{c.categoria ? ` / Categoria: ${c.categoria}` : ""}</option>)}
                  </optgroup>
                ))}
              </select>
              <button type="button" className={btnCls} disabled={!escolhido} onClick={() => { setQtd(escolhido, (itens.find((i) => i.itemId === escolhido)?.qtd ?? 0) + 1); setEscolhido(""); }}>Adicionar</button>
            </div>
          </div>
          {!revisao && <label className="block"><span className={rotulo}>Como soube do CFC *</span><select className={inputCls} required value={p.origem} disabled={!!leadId} onChange={(e) => setP({ ...p, origem: e.target.value })}><option value="" disabled>Selecione</option>{[...new Set([p.origem, ...ORIGENS])].filter(Boolean).map((o) => <option key={o}>{o}</option>)}</select></label>}
        </div>
        {!revisao && indicacao && <label className="block"><span className={rotulo}>Quem indicou</span><input className={inputCls} maxLength={60} value={p.indicadoPor} onChange={(e) => setP({ ...p, indicadoPor: e.target.value })} /></label>}

        {itens.length > 0 && (
          <ul className="divide-y divide-slate-200 rounded-xl bg-slate-50 px-4 text-sm">
            {itens.map((l) => { const c = item(l.itemId); return (
              <li key={l.itemId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0 flex-1"><span className="font-medium">{c?.nome}</span>{c?.creditos?.length ? <span className="block text-[11px] text-slate-500">Inclui: {resumoInclui(c)}</span> : null}</span>
                <Stepper nome={c?.nome ?? "item"} value={l.qtd} onChange={(q) => setQtd(l.itemId, q)} />
                <span className="w-24 text-right font-medium tabular-nums">{brl((c?.precoCents ?? 0) * l.qtd)}</span>
                <button type="button" className="text-xs text-red-700 hover:underline" onClick={() => setQtd(l.itemId, 0)}>Remover</button>
              </li>); })}
          </ul>
        )}

        {revisao
          ? <label className="block"><span className={rotulo}>Motivo da revisão *</span><input className={inputCls} maxLength={120} placeholder="Ex.: cliente pediu menos aulas" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
          : <label className="block"><span className={rotulo}>Observações para uso interno</span><textarea className={`${inputCls} h-20 resize-none`} maxLength={500} value={p.obs} onChange={(e) => setP({ ...p, obs: e.target.value })} /></label>}
        {!revisao && deLead && deLead.historico.length > 0 && <Mais resumo={`Histórico desta pessoa (${deLead.historico.length})`}><ul className="space-y-1 text-xs">{[...deLead.historico].reverse().map((h, i) => <li key={i}><span className="text-slate-500">{fmtData(h.em)}</span> {h.texto}</li>)}</ul></Mais>}

        <Mais resumo="Condições de pagamento do orçamento (opcional): desconto, entrada e parcelas">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block"><span className={rotulo}>Desconto (R$)</span><Dinheiro className={inputCls} inputMode="decimal" placeholder="0,00" value={cond.desconto} onChange={(e) => setCond({ ...cond, desconto: e.target.value.replace(/[^\d,]/g, "").slice(0, 10) })} /></label>
            <label className="block"><span className={rotulo}>Entrada (R$)</span><Dinheiro className={inputCls} inputMode="decimal" placeholder="0,00" value={cond.entrada} onChange={(e) => setCond({ ...cond, entrada: e.target.value.replace(/[^\d,]/g, "").slice(0, 10) })} /></label>
            <label className="block"><span className={rotulo}>Parcelas do restante</span><select className={inputCls} value={cond.parcelas} onChange={(e) => setCond({ ...cond, parcelas: e.target.value })}>{PARCELAS.map((x) => <option key={x} value={x}>{x}x</option>)}</select></label>
          </div>
        </Mais>
        {calc.precisaAprovacao && (
          <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
            <p className="text-sm text-amber-900">Desconto acima da alçada de {primeiroNome(resp?.nome ?? "")}: escolha quem aprova.</p>
            <select className={inputCls} value={cond.aprovadorId} onChange={(e) => setCond({ ...cond, aprovadorId: e.target.value })} aria-label="Aprovador">
              <option value="">&lt;selecione o aprovador&gt;</option>
              {ativos.filter((x) => x.cargo === "gerente" || x.cargo === "gestor").map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </select>
            <input className={inputCls} placeholder="Motivo da aprovação" aria-label="Motivo da aprovação" value={cond.justificativa} onChange={(e) => setCond({ ...cond, justificativa: e.target.value })} />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <div><p className="text-2xl font-bold tabular-nums">{brl(calc.total)}</p><p className="text-xs text-slate-500">{itens.length === 0 ? "Escolha o serviço pretendido" : `${itens.reduce((a, i) => a + i.qtd, 0)} item(ns)${calc.taxas ? ` · inclui ${brl(calc.taxas)} de taxas` : ""}`}</p></div>
          {!revisao && !pode && itens.length > 0 && <p className="ml-auto text-xs text-slate-600">Preencha os campos com * para salvar.</p>}
          <button type="button" className={btnCls} disabled={!pode} onClick={salvar}>{revisao ? "Salvar nova versão" : "Novo orçamento"}</button>
        </div>
      </div>
    </Card>
  );
}
