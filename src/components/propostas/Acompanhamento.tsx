"use client";
import { emStandby } from "@/domain/modalidades";
// Acompanhamento: o mesmo conjunto de oportunidades em quadro (Kanban) ou lista. Cada cartão é UMA oportunidade (não uma versão).
import { useState } from "react";
import { Card, Chips } from "@/components/ui";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { unidadesLista } from "@/domain/cadastro";
import { moverLead } from "@/domain/engine";
import {
  ETAPAS_ENCERRADAS, NOME_ATENCAO, NOME_ETAPA, aberta, casaAtencao, diasEntre, iniciarNegociacao, novoInteressado, propostasDe, transferirAcompanhamento,
  type Atencao, type EtapaOp, type Oportunidade,
} from "@/domain/propostas";
import { HOJE } from "@/domain/relogio";
import { attrsTelefone, maskTelefone } from "@/lib/mask";
import { brl } from "@/lib/money";
import { ORIGENS } from "./NovoOrcamento";
import { Exportar, Retorno, SeloEtapa, TextoValidade, dm, dmCurto, nomeCurto, rotulo, unCurta, type Recorte } from "./comum";
import type { Abrir } from "./Lista";

type ColunaId = "novos" | "aguardando_proposta" | "aguardando_resposta" | "negociacao" | "aprovada" | "ganha" | "encerradas";
const COLUNAS: { id: ColunaId; nome: string; etapas: EtapaOp[]; destino: EtapaOp }[] = [
  { id: "novos", nome: "Novos interessados", etapas: ["novo", "em_atendimento"], destino: "em_atendimento" },
  { id: "aguardando_proposta", nome: "Aguardando proposta", etapas: ["aguardando_proposta"], destino: "aguardando_proposta" },
  { id: "aguardando_resposta", nome: "Aguardando resposta", etapas: ["aguardando_resposta"], destino: "aguardando_resposta" },
  { id: "negociacao", nome: "Em negociação", etapas: ["negociacao"], destino: "negociacao" },
  { id: "aprovada", nome: "Aprovados", etapas: ["aprovada"], destino: "aprovada" },
  { id: "ganha", nome: "Convertidos (30 dias)", etapas: ["ganha"], destino: "ganha" },
];
// a cor acompanha o sentido: cinza chegou agora, azul em andamento, âmbar esperando, laranja negociando, verde ganho
const COR_COLUNA: Record<string, string> = { novos: "bg-slate-400", aguardando_proposta: "bg-sky-600", aguardando_resposta: "bg-amber-500", negociacao: "bg-orange-600", aprovada: "bg-violet-600", ganha: "bg-emerald-600", encerradas: "bg-slate-400" };
const ENCERRADAS = { id: "encerradas" as const, nome: "Perdidas, sem resposta e arquivadas", etapas: ["perdida", "sem_resposta", "arquivada"] as EtapaOp[], destino: "perdida" as EtapaOp };

function NovoInteressado({ onPronto }: { onPronto: (leadId: string) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const unidades = unidadesLista(state);
  const eu = state.funcionarios.find((f) => f.id === u.id);
  const [f, setF] = useState({ nome: "", whatsapp: "", categoria: "B", unidade: eu?.unidade && unidades.some((x) => x.id === eu.unidade) ? eu.unidade : unidades[0]?.id ?? "", origem: "WhatsApp", indicadoPor: "", responsavelId: u.id, obs: "", retorno: "" });
  const [msg, setMsg] = useState("");
  const salvar = () => {
    const r = run((s) => novoInteressado(s, { ...f, proximoContato: f.retorno || undefined, usuarioId: u.id, hoje: HOJE }));
    if (!r.ok) return setMsg(r.erro);
    onPronto(r.id!);
  };
  const campo = (t: string, el: React.ReactNode) => <label className="block"><span className={rotulo}>{t}</span>{el}</label>;
  return (
    <Card title="Novo interessado (sem orçamento ainda)">
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {campo("Nome *", <input className={inputCls} maxLength={80} autoComplete="off" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />)}
          {campo("WhatsApp *", <input className={inputCls} {...attrsTelefone} value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: maskTelefone(e.target.value) })} />)}
          {campo("Categoria de interesse", <select className={inputCls} value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>{["A", "B", "AB", "ACC", "C", "D", "E"].filter((c) => !emStandby(state, c)).map((c) => <option key={c}>{c}</option>)}</select>)}
          {campo("Unidade", <select className={inputCls} value={f.unidade} onChange={(e) => setF({ ...f, unidade: e.target.value })}>{unidades.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>)}
          {campo("Como soube do CFC", <select className={inputCls} value={f.origem} onChange={(e) => setF({ ...f, origem: e.target.value })}>{ORIGENS.map((o) => <option key={o}>{o}</option>)}</select>)}
          {(f.origem === "Indicação" || f.origem === "Instrutor") && campo("Quem indicou", <input className={inputCls} maxLength={60} value={f.indicadoPor} onChange={(e) => setF({ ...f, indicadoPor: e.target.value })} />)}
          {campo("Responsável comercial", <select className={inputCls} value={f.responsavelId} onChange={(e) => setF({ ...f, responsavelId: e.target.value })}>{state.funcionarios.filter((x) => x.ativo && x.cargo !== "instrutor").map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select>)}
          {campo("Retornar em (vazio = próximo dia útil)", <input type="date" className={inputCls} min={HOJE} value={f.retorno} onChange={(e) => setF({ ...f, retorno: e.target.value })} />)}
        </div>
        {campo("Observação", <input className={inputCls} maxLength={200} value={f.obs} onChange={(e) => setF({ ...f, obs: e.target.value })} />)}
        {msg && <Aviso msg={msg} />}
        <button type="button" className={btnCls} onClick={salvar}>Cadastrar interessado</button>
      </div>
    </Card>
  );
}

export function Acompanhamento({ ops, recorte, onLimparRecorte, abrir, onFazerOrcamento, filtrosGerais, abrirNovo }: { ops: Oportunidade[]; recorte: Recorte | null; onLimparRecorte: () => void; abrir: Abrir; onFazerOrcamento: (leadId: string) => void; filtrosGerais: string; abrirNovo?: boolean }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [visao, setVisao] = useState<"quadro" | "lista">(recorte ? "lista" : "quadro");
  const [encerradas, setEncerradas] = useState(false);
  const [atencao, setAtencao] = useState<Atencao | "">("");
  const [etapaMovel, setEtapaMovel] = useState<ColunaId>("novos");
  const [novo, setNovo] = useState(!!abrirNovo);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [limite, setLimite] = useState(20);
  const [sel, setSel] = useState<string[]>([]);
  const [para, setPara] = useState("");

  const base = ops.filter((o) => (!recorte?.leadIds || recorte.leadIds.includes(o.lead.id)) && (!atencao || casaAtencao(o, atencao)));
  const naColuna = (o: Oportunidade, c: { etapas: EtapaOp[]; id: ColunaId }) => c.etapas.includes(o.etapa) && (c.id !== "ganha" || !!recorte || diasEntre(o.ultimaMovimentacao || HOJE, HOJE) <= 30);
  const colunas = encerradas || recorte ? [...COLUNAS, ENCERRADAS] : COLUNAS;
  const ordenar = (l: Oportunidade[]) => [...l].sort((a, b) => Number(b.atrasada) - Number(a.atrasada) || (a.proximoContato ?? "9999").localeCompare(b.proximoContato ?? "9999") || b.ultimaMovimentacao.localeCompare(a.ultimaMovimentacao));

  /** Mover respeita as regras: nada vira aprovado ou convertido só por arrastar. */
  const mover = (leadId: string, destino: EtapaOp) => {
    const o = ops.find((x) => x.lead.id === leadId);
    if (!o || o.etapa === destino) return;
    setMsg({ t: "", ok: false });
    if (!aberta(o.etapa)) return setMsg({ t: o.etapa === "ganha" ? "Oportunidade com venda não volta de etapa." : "Abra a ficha e use “Reabrir oportunidade”.", ok: false });
    const props = propostasDe(state, leadId).filter((p) => p.status !== "recusado" && p.status !== "cancelado");
    if (ETAPAS_ENCERRADAS.includes(destino) && destino !== "ganha") return abrir(leadId, "encerrar");
    if (destino === "ganha" || destino === "aprovada") return props.length ? abrir(leadId, "converter") : onFazerOrcamento(leadId);
    if (destino === "aguardando_resposta" || destino === "negociacao") {
      if (!props.length) return onFazerOrcamento(leadId);
      const rascunho = props.find((p) => p.status === "rascunho");
      const enviada = props.find((p) => p.status === "enviado");
      if (destino === "negociacao" && enviada) { const r = run((s) => iniciarNegociacao(s, enviada.id, { usuarioId: u.id, hoje: HOJE })); return setMsg(r.ok ? { t: `${o.lead.nome} está em negociação.`, ok: true } : { t: r.erro, ok: false }); }
      if (rascunho) return abrir(leadId, "enviar", rascunho.id);
      return setMsg({ t: "Essa mudança não vale para a situação da proposta. Abra a ficha para ver as ações possíveis.", ok: false });
    }
    if (props.length) return setMsg({ t: "Quem já tem proposta não volta para o começo do funil.", ok: false });
    const r = run((s) => moverLead(s, leadId, destino === "aguardando_proposta" ? "orcamento" : "em_atendimento", HOJE));
    setMsg(r.ok ? { t: `${o.lead.nome} movido para ${NOME_ETAPA[destino]}.`, ok: true } : { t: r.erro, ok: false });
  };

  const cartao = (o: Oportunidade) => (
    <li key={o.lead.id} draggable={aberta(o.etapa)} onDragStart={(e) => e.dataTransfer.setData("text/plain", o.lead.id)} className={`rounded-lg border bg-[#fff] p-2.5 text-xs ${aberta(o.etapa) ? "select-none " : ""}${o.atrasada ? "border-red-300" : "border-slate-200"}`}>
      <button type="button" onClick={() => abrir(o.lead.id)} className="block w-full text-left focus-visible:outline-2 focus-visible:outline-orange-600" aria-label={`Abrir ${o.lead.nome}`}>
        <span className="flex items-start justify-between gap-2"><strong className="text-sm text-slate-900">{o.lead.nome}</strong>{o.proposta && <strong className="whitespace-nowrap tabular-nums">{brl(o.totalCents)}</strong>}</span>
        <span className="block text-slate-600">Cat. {o.lead.categoria} · {nomeCurto(state, o.acompanhaId)} · {unCurta(o.lead.unidade)}</span>
        <span className="mt-1 block text-slate-600">Último contato: {dmCurto(o.ultimoContato)}</span>
        {aberta(o.etapa) ? <span className="block">{o.proximoContato ? <span className={o.atrasada ? "font-semibold text-red-700" : o.paraHoje ? "font-semibold text-amber-700" : "text-slate-600"}>{o.atrasada ? "Atrasado desde " : "Retorno "}{o.paraHoje ? "hoje" : dmCurto(o.proximoContato)}</span> : <span className="text-slate-500">Sem retorno marcado</span>}{o.validade === "vencida" ? <span className="font-semibold text-red-700"> · proposta vencida</span> : o.validade === "proxima" ? <span className="font-semibold text-amber-700"> · vence em breve</span> : null}</span>
          : <span className="mt-1 block"><SeloEtapa e={o.etapa} /></span>}
      </button>
      {aberta(o.etapa) && (
        <select aria-label={`Mover ${o.lead.nome} para`} value="" onChange={(e) => mover(o.lead.id, e.target.value as EtapaOp)} className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-1 py-1 text-[11px]">
          <option value="" disabled>Mover para…</option>
          {[...COLUNAS.map((c) => ({ id: c.destino, nome: c.id === "ganha" ? "Converter em venda" : c.nome })), { id: "perdida" as EtapaOp, nome: "Encerrar sem venda" }].map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
        </select>
      )}
    </li>
  );

  const lista = ordenar(base.filter((o) => (recorte || atencao || encerradas ? true : aberta(o.etapa))));
  const relatorio = () => ({
    titulo: "Acompanhamento comercial", periodoTexto: `Posição em ${dm(HOJE)}`, filtrosTexto: [filtrosGerais, recorte?.titulo, atencao && NOME_ATENCAO[atencao]].filter(Boolean).join(" · "),
    colunas: [{ id: "nome", rotulo: "Interessado", tipo: "texto" as const }, { id: "etapa", rotulo: "Etapa", tipo: "texto" as const }, { id: "valor", rotulo: "Valor (sem taxas)", tipo: "brl" as const }, { id: "resp", rotulo: "Responsável", tipo: "texto" as const }, { id: "acomp", rotulo: "Acompanha", tipo: "texto" as const }, { id: "ult", rotulo: "Último contato", tipo: "data" as const }, { id: "prox", rotulo: "Próximo retorno", tipo: "data" as const }],
    linhas: lista.map((o) => [o.lead.nome, NOME_ETAPA[o.etapa], o.comercialCents, nomeCurto(state, o.responsavelId), nomeCurto(state, o.acompanhaId), o.ultimoContato ?? "", o.proximoContato ?? ""]),
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Chips botoes label="Visualização" value={visao} onChange={(v) => { setVisao(v); setSel([]); }} options={[{ id: "quadro", label: "Quadro" }, { id: "lista", label: "Lista" }]} />
        <label className="block"><span className={rotulo}>Mostrar</span><select className={`${inputCls} !w-60`} value={atencao} onChange={(e) => { setAtencao(e.target.value as Atencao | ""); setLimite(20); }}><option value="">Todas as oportunidades</option>{(Object.keys(NOME_ATENCAO) as Atencao[]).map((a) => <option key={a} value={a}>{NOME_ATENCAO[a]}</option>)}</select></label>
        <label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" checked={encerradas} onChange={(e) => setEncerradas(e.target.checked)} /> Incluir perdidas e sem resposta</label>
        <button type="button" className={`${btn2Cls} ml-auto`} aria-expanded={novo} onClick={() => setNovo(!novo)}>{novo ? "Fechar cadastro" : "+ Novo interessado"}</button>
      </div>
      {recorte && <button type="button" onClick={onLimparRecorte} className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-900 ring-1 ring-orange-300">{recorte.titulo} ×</button>}
      {novo && <NovoInteressado onPronto={(id) => { setNovo(false); setMsg({ t: "Interessado cadastrado no acompanhamento.", ok: true }); abrir(id); }} />}
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      {visao === "quadro" ? (<>
        <label className="block md:hidden"><span className={rotulo}>Etapa</span><select className={inputCls} value={etapaMovel} onChange={(e) => setEtapaMovel(e.target.value as ColunaId)}>{colunas.map((c) => <option key={c.id} value={c.id}>{c.nome} ({base.filter((o) => naColuna(o, c)).length})</option>)}</select></label>
        <h2 className="sr-only">Funil comercial</h2>
        <div className="flex gap-3 overflow-x-auto pb-3">
          {colunas.map((c) => {
            const l = ordenar(base.filter((o) => naColuna(o, c)));
            const atrasados = l.filter((o) => o.atrasada).length;
            return (
              <section key={c.id} aria-label={`${c.nome}: ${l.length}`} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); mover(e.dataTransfer.getData("text/plain"), c.destino); }}
                className={`${etapaMovel === c.id ? "flex" : "hidden"} w-full shrink-0 flex-col rounded-xl border border-slate-200 bg-white p-2.5 md:flex md:w-60`}>
                <span aria-hidden className={`mb-2 block h-1.5 rounded-full ${COR_COLUNA[c.id] ?? "bg-slate-400"}`} />
                <h3 className="text-sm font-bold text-slate-900">{c.nome} <span className="font-semibold text-slate-500">({l.length})</span></h3>
                <p className="mb-2 text-xs text-slate-600">{brl(l.reduce((a, o) => a + o.comercialCents, 0))}{atrasados ? <span className="font-semibold text-red-700"> · {atrasados} atrasado(s)</span> : null}</p>
                <ul className="space-y-2">{l.slice(0, limite).map(cartao)}</ul>
                {l.length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500">Vazio</p>}
                {l.length > limite && <button type="button" className="mt-2 text-xs font-semibold text-orange-700" onClick={() => setLimite(limite + 20)}>Ver mais {l.length - limite}</button>}
              </section>
            );
          })}
        </div>
        <p className="text-xs text-slate-500">Arraste o cartão ou use “Mover para”. Aprovar e converter sempre pedem a confirmação na ficha. Valores das colunas: proposta vigente de cada oportunidade, sem taxas.</p>
      </>) : (
        <Card title={`Oportunidades (${lista.length})`} action={<Exportar relatorio={relatorio} />}>
          {u.gerencia && sel.length > 0 && (
            <div className="mb-3 flex flex-wrap items-end gap-2 rounded-xl bg-orange-50 p-3">
              <label className="block"><span className={rotulo}>Passar {sel.length} acompanhamento(s) para</span><select className={`${inputCls} !w-56`} value={para} onChange={(e) => setPara(e.target.value)}><option value="">Selecione…</option>{state.funcionarios.filter((f) => f.ativo && f.cargo !== "instrutor").map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>
              <button type="button" className={btnCls} disabled={!para} onClick={() => {
                let feitos = 0;
                const r = run((s) => { let st = s; for (const id of sel) { const x = transferirAcompanhamento(st, { leadId: id, paraId: para, usuarioId: u.id, hoje: HOJE }); if (x.ok) { st = x.state; feitos++; } } return feitos ? { ok: true, state: st } : { ok: false, erro: "Nada a redistribuir para essa pessoa." }; });
                setMsg(r.ok ? { t: `${feitos} acompanhamento(s) redistribuído(s). O responsável comercial não mudou.`, ok: true } : { t: r.erro, ok: false }); setSel([]);
              }}>Redistribuir</button>
            </div>
          )}
          {lista.length === 0 ? <p className="py-4 text-center text-sm text-slate-600">Nenhuma oportunidade aqui.</p> : (
            <ul className="divide-y divide-slate-100">
              {lista.slice(0, limite).map((o) => (
                <li key={o.lead.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                  {u.gerencia && <input type="checkbox" aria-label={`Selecionar ${o.lead.nome}`} disabled={!aberta(o.etapa)} checked={sel.includes(o.lead.id)} onChange={() => setSel(sel.includes(o.lead.id) ? sel.filter((x) => x !== o.lead.id) : [...sel, o.lead.id])} />}
                  <button type="button" onClick={() => abrir(o.lead.id)} className="min-w-48 flex-1 text-left focus-visible:outline-2 focus-visible:outline-orange-600"><span className="block font-semibold text-slate-900">{o.lead.nome}</span><span className="block text-xs text-slate-500">Cat. {o.lead.categoria} · {unCurta(o.lead.unidade)} · acompanha {nomeCurto(state, o.acompanhaId)}{o.acompanhaId !== o.responsavelId ? ` (venda de ${nomeCurto(state, o.responsavelId)})` : ""}</span></button>
                  <SeloEtapa e={o.etapa} />
                  <span className="w-28 text-right font-semibold tabular-nums">{o.proposta ? brl(o.totalCents) : "—"}</span>
                  <span className="w-24 text-xs"><span className="block text-slate-500">Retorno</span><Retorno o={o} /></span>
                  <span className="w-20 text-xs"><span className="block text-slate-500">Validade</span><TextoValidade v={aberta(o.etapa) ? o.validade : "vigente"} data={o.proposta?.versoes.at(-1)?.validade} /></span>
                </li>
              ))}
            </ul>
          )}
          {lista.length > limite && <button type="button" className="mt-2 text-sm font-semibold text-orange-700" onClick={() => setLimite(limite + 20)}>Ver mais {Math.min(20, lista.length - limite)}</button>}
        </Card>
      )}
    </div>
  );
}
