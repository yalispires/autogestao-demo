"use client";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Badge, Card, Chips, Mais, Secao, PageHeader } from "@/components/ui";
import { CampoBusca, useBusca } from "@/components/Busca";
import { addLead, calcularOrcamento, moverLead } from "@/domain/engine";
import { HOJE } from "@/domain/relogio";
import type { EtapaFunil } from "@/domain/types";
import { rascunhoDeLead } from "@/domain/wizard";
import { attrsTelefone, maskTelefone } from "@/lib/mask";
import { addDays, brl, fmtData, primeiroNome } from "@/lib/money";
import { unidadesLista } from "@/domain/cadastro";
import { Aviso, btn2Cls, btnCls, inputCls, nomeFunc, useIniciarMatricula, useIrPara, useStore } from "./store";

const etapas: { id: EtapaFunil; nome: string }[] = [
  { id: "novo", nome: "Novo" }, { id: "em_atendimento", nome: "Em atendimento" }, { id: "orcamento", nome: "Orçamento" },
  { id: "negociacao", nome: "Em negociação" }, { id: "aguardando", nome: "Aguardando retorno" },
  { id: "convertido", nome: "Convertido" }, { id: "perdido", nome: "Perdido" },
];
const PROXIMA: Partial<Record<EtapaFunil, EtapaFunil>> = { novo: "em_atendimento", em_atendimento: "orcamento", orcamento: "negociacao", negociacao: "aguardando" };
const origens = ["Indicação", "Instrutor", "Instagram", "Google", "Fachada", "Outro"].map((o) => ({ id: o, label: o }));
const categorias = ["A", "B", "AB", "ACC", "C", "D", "E"].map((c) => ({ id: c, label: c }));
const RETORNOS = [{ id: "1", label: "Amanhã" }, { id: "3", label: "Em 3 dias" }, { id: "7", label: "Em 1 semana" }, { id: "", label: "Sem data" }];

export function CrmView() {
  const { state, run, intencao } = useStore();
  const iniciarMatricula = useIniciarMatricula();
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [abertoLocal, setAbertoLocal] = useState<boolean | null>(null);
  const aberto = abertoLocal ?? intencao === "crm:novo"; // o botão flutuante abre o formulário direto
  const [f, setF] = useState({ nome: "", whatsapp: "", categoria: "B", unidade: unidadesLista(state)[0]?.id ?? "", origem: "Fachada", indicadoPor: "", responsavelId: "F3", obs: "", retorno: "" });
  const busca = useBusca(state.leads, (l) => [l.nome, l.whatsapp, l.origem, l.indicadoPor, l.id]);
  const indicacao = f.origem === "Indicação" || f.origem === "Instrutor";

  const irPara = useIrPara();
  const orcDe = (leadId: string) => {
    const o = state.orcamentos.find((x) => x.leadId === leadId);
    if (!o) return "";
    const v = o.versoes[o.versoes.length - 1];
    const c = calcularOrcamento(state, v.itens, v.descontoCents, v.entradaCents, v.parcelas, state.funcionarios.find((x) => x.id === o.responsavelId)!.cargo);
    return `${o.id} · ${brl(c.total)} (${o.status})`;
  };

  const salvar = () => {
    const r = run((s) => addLead(s, {
      nome: f.nome, whatsapp: f.whatsapp, categoria: f.categoria, unidade: f.unidade, origem: f.origem, responsavelId: f.responsavelId, obs: f.obs,
      indicadoPor: indicacao ? f.indicadoPor.trim() || undefined : undefined, proximoContato: f.retorno ? addDays(HOJE, Number(f.retorno)) : undefined, hoje: HOJE,
    }));
    setMsg(r.ok ? { t: "Interessado cadastrado.", ok: true } : { t: r.erro, ok: false });
    if (r.ok) { setF({ ...f, nome: "", whatsapp: "", obs: "", indicadoPor: "", retorno: "" }); setAbertoLocal(false); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PageHeader titulo="CRM — funil comercial" />
        <button className={btnCls} onClick={() => setAbertoLocal(!aberto)}>{aberto ? "Fechar" : "+ Novo interessado"}</button>
      </div>
      {msg.t && !aberto && <Aviso msg={msg.t} ok={msg.ok} />}

      {aberto && (
        <Card title="Novo interessado">
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <input className={inputCls} placeholder="Nome" aria-label="Nome" value={f.nome} maxLength={80} onChange={(e) => setF({ ...f, nome: e.target.value })} />
              <input className={inputCls} {...attrsTelefone} aria-label="WhatsApp" value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: maskTelefone(e.target.value) })} />
            </div>
            <Secao titulo="Quer fazer qual categoria?"><Chips label="Categoria" value={f.categoria} onChange={(v) => setF({ ...f, categoria: v })} options={categorias} /></Secao>
            <Secao titulo="Em qual unidade?"><Chips label="Unidade" value={f.unidade} onChange={(v) => setF({ ...f, unidade: v })} options={unidadesLista(state)} /></Secao>
            <Secao titulo="Como chegou até nós?">
              <Chips label="Origem" value={f.origem} onChange={(v) => setF({ ...f, origem: v })} options={origens} />
              {indicacao && <input className={inputCls} placeholder="Indicado por (nome)" value={f.indicadoPor} maxLength={60} onChange={(e) => setF({ ...f, indicadoPor: e.target.value })} />}
            </Secao>
            <Secao titulo="Quando retornar?"><Chips small label="Retorno" value={f.retorno} onChange={(v) => setF({ ...f, retorno: v })} options={RETORNOS} /></Secao>
            <Mais resumo={`Responsável: ${primeiroNome(state.funcionarios.find((x) => x.id === f.responsavelId)!.nome)} · observações`}>
              <Chips small label="Responsável" value={f.responsavelId} onChange={(v) => setF({ ...f, responsavelId: v })} options={state.funcionarios.filter((x) => x.ativo).map((x) => ({ id: x.id, label: primeiroNome(x.nome) }))} />
              <input className={inputCls} placeholder="Observações" value={f.obs} maxLength={200} onChange={(e) => setF({ ...f, obs: e.target.value })} />
            </Mais>
            <div className="flex flex-wrap items-center gap-3"><button className={btnCls} onClick={salvar}>Cadastrar</button><Aviso msg={msg.t} ok={msg.ok} /></div>
          </div>
        </Card>
      )}

      <CampoBusca b={busca} placeholder="Nome, WhatsApp ou origem do interessado" />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {etapas.map((e) => {
          const total = state.leads.filter((l) => l.etapa === e.id).length;
          const lista = busca.visiveis.filter((l) => l.etapa === e.id);
          return (
            <Card key={e.id} title={`${e.nome} (${total})`}>
              <ul className="space-y-2">
                {busca.modo === "curto" && <li className="text-xs text-slate-400">{total > 0 ? "Pesquise para ver os nomes." : "Vazio"}</li>}
                {busca.modo !== "curto" && lista.length === 0 && <li className="text-xs text-slate-400">{total > 0 ? "Nenhum nesta pesquisa." : "Vazio"}</li>}
                {lista.map((l) => {
                  const prox = PROXIMA[l.etapa];
                  return (
                    <li key={l.id} className="rounded-lg border border-slate-100 p-2.5">
                      <div className="flex items-center justify-between gap-2"><strong className="text-sm">{l.nome}</strong><Badge>Cat. {l.categoria}</Badge></div>
                      <p className="mt-0.5 text-xs text-slate-500">{l.origem}{l.indicadoPor ? ` (${l.indicadoPor})` : ""} · {primeiroNome(nomeFunc(state, l.responsavelId))}</p>
                      {(() => { const o = state.orcamentos.find((x) => x.leadId === l.id); return o
                        ? <button type="button" className="mt-2 flex w-full items-center justify-between gap-2 rounded-xl bg-orange-50 px-3 py-2 text-left text-xs text-orange-900 ring-1 ring-orange-200/70 transition hover:bg-orange-100" onClick={() => irPara("orcamentos", `orcamentos:ver:${l.id}`)}><span><Icone nome="file-text" className="mr-1 inline h-3.5 w-3.5" />{orcDe(l.id)}</span><span className="font-semibold">Abrir orçamento →</span></button>
                        : l.etapa !== "convertido" && l.etapa !== "perdido" ? <button type="button" className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-orange-300 px-3 py-2 text-xs font-semibold text-orange-700 transition hover:bg-orange-50" onClick={() => irPara("orcamentos", `orcamentos:lead:${l.id}`)}><Icone nome="file-text" className="h-3.5 w-3.5" /> Fazer orçamento</button> : null; })()}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {prox && <button className={`${btn2Cls} !px-2.5 !py-1 text-xs`} onClick={() => run((s) => moverLead(s, l.id, prox, HOJE))}>Avançar →</button>}
                        {l.etapa !== "convertido" && l.etapa !== "perdido" && <button className={`${btnCls} !px-2.5 !py-1 text-xs`} onClick={() => iniciarMatricula(rascunhoDeLead(state, l.id))}><Icone nome="graduation-cap" className="h-4 w-4 shrink-0" /> Matrícula</button>}
                      </div>
                      <div className="mt-2">
                        <Mais resumo="Detalhes">
                          <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs">
                            <dt className="text-slate-500">WhatsApp:</dt><dd>{l.whatsapp}</dd>
                            <dt className="text-slate-500">Unidade:</dt><dd>{l.unidade}</dd>
                            {orcDe(l.id) && (<><dt className="text-slate-500">Orçamento:</dt><dd>{orcDe(l.id)}</dd></>)}
                            {l.proximoContato && (<><dt className="text-slate-500">Retornar em:</dt><dd>{fmtData(l.proximoContato)}</dd></>)}
                          </dl>
                          {l.obs && <p className="text-xs italic text-slate-600">“{l.obs}”</p>}
                          <p className="text-xs text-slate-500">Mover para:</p>
                          <Chips small label={`Etapa de ${l.nome}`} value={l.etapa} onChange={(v) => run((s) => moverLead(s, l.id, v, HOJE))} options={etapas.map((x) => ({ id: x.id, label: x.nome }))} />
                        </Mais>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
