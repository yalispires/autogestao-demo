"use client";
import { usePodeAbrir } from "@/components/navegacao";
// Central de Propostas e Oportunidades: a área comercial num lugar só. Orçamento, acompanhamento e relatórios usam a mesma base.
import { useState } from "react";
import { Abas, Card, PageHeader } from "@/components/ui";
import { Aviso, btn2Cls, btnCls, inputCls, useIrPara, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { unidadesLista } from "@/domain/cadastro";
import { PERIODOS, periodo, type PeriodoId } from "@/domain/indicadores";
import {
  NOME_ATENCAO, NOME_ETAPA, aberta, casaAtencao, definirRegrasComerciais, metricasComerciais, filtrarOportunidades, oportunidadesVisiveis, possiveisDuplicadas, regrasComerciais,
  type Atencao, type EtapaOp, type Oportunidade,
} from "@/domain/propostas";
import { unidadesPermitidas } from "@/domain/permissoes";
import { HOJE } from "@/domain/relogio";
import { addDays, brl } from "@/lib/money";
import { Acompanhamento } from "./Acompanhamento";
import { Ficha, type AcaoFicha } from "./Ficha";
import { Lista, type Abrir } from "./Lista";
import { NovoOrcamento } from "./NovoOrcamento";
import { RelatoriosPropostas } from "./Relatorios";
import { dmCurto, linkCls, nomeCurto, pct, rotulo, unCurta, type Recorte } from "./comum";

type Aba = "geral" | "orcamentos" | "acompanhamento" | "relatorios" | "config";
type Tela = { tipo: "abas" } | { tipo: "form"; leadId?: string; revisarId?: string };

function Config() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const r = regrasComerciais(state);
  const [f, setF] = useState({ validade: String(r.validadeDias), retornos: r.retornoDias.join(", "), alerta: String(r.alertaVencimentoDias), parado: String(r.paradoDias), motivos: r.motivosPerda.join("\n"), ve: r.atendenteVe });
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const salvar = () => {
    const x = run((s) => definirRegrasComerciais(s, { validadeDias: Number(f.validade), retornoDias: f.retornos.split(/[,; ]+/).filter(Boolean).map(Number), alertaVencimentoDias: Number(f.alerta), paradoDias: Number(f.parado), motivosPerda: f.motivos.split("\n"), atendenteVe: f.ve }, u.id, HOJE));
    setMsg(x.ok ? { t: "Regras comerciais salvas.", ok: true } : { t: x.erro, ok: false });
  };
  const campo = (t: string, v: string, k: "validade" | "retornos" | "alerta" | "parado") => <label className="block"><span className={rotulo}>{t}</span><input className={inputCls} inputMode="numeric" value={v} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  return (
    <Card title="Configurações comerciais">
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {campo("Validade padrão da proposta (dias)", f.validade, "validade")}
          {campo("Prazos de retorno (dias úteis)", f.retornos, "retornos")}
          {campo("Avisar vencimento (dias antes)", f.alerta, "alerta")}
          {campo("Considerar parada após (dias)", f.parado, "parado")}
        </div>
        <p className="text-xs text-slate-600">Os prazos são sugestões: o 1º vale quando a proposta é apresentada, os seguintes a cada contato. Depois do último, o sistema para de sugerir. Os dias úteis seguem os dias de funcionamento da tela Regras.</p>
        <label className="block"><span className={rotulo}>Motivos de perda (um por linha)</span><textarea className={`${inputCls} h-44`} value={f.motivos} onChange={(e) => setF({ ...f, motivos: e.target.value })} /></label>
        <label className="block max-w-md"><span className={rotulo}>O que a atendente enxerga</span><select className={inputCls} value={f.ve} onChange={(e) => setF({ ...f, ve: e.target.value as "unidade" | "proprias" })}><option value="unidade">As negociações da unidade dela e as próprias</option><option value="proprias">Só as próprias (que negocia ou acompanha)</option></select></label>
        <p className="text-xs text-slate-600">A distribuição de negociações é manual (na ficha ou na lista do acompanhamento). Nenhuma regra automática de distribuição foi definida pela empresa.</p>
        {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
        <button type="button" className={btnCls} onClick={salvar}>Salvar regras</button>
      </div>
    </Card>
  );
}

export function CentralPropostas() {
  const { state, intencao } = useStore();
  const u = useUsuarioAtual();
  const irPara = useIrPara();
  const podeAbrir = usePodeAbrir();
  const partes = intencao?.startsWith("orcamentos:") ? intencao.split(":") : [];
  const [aba, setAba] = useState<Aba>(["atencao", "acompanhamento", "abertas", "etapa"].includes(partes[1]) ? "acompanhamento" : partes[1] === "lista" ? "orcamentos" : partes[1] === "relatorios" ? "relatorios" : "geral");
  const [tela, setTela] = useState<Tela>(partes[1] === "novo" ? { tipo: "form" } : partes[1] === "lead" ? { tipo: "form", leadId: partes[2] } : { tipo: "abas" });
  const [ficha, setFicha] = useState<{ leadId: string; acao?: AcaoFicha; orcId?: string } | null>(partes[1] === "ver" || partes[1] === "encerrar" ? { leadId: partes[2], acao: partes[1] === "encerrar" ? "encerrar" : undefined } : null);
  const todas = oportunidadesVisiveis(state, u.id, HOJE);
  // pedido vindo de um painel: orcamentos:atencao:<qual>:<unidade>:<pessoa> | abertas:<unidade>:<pessoa> | etapa:<etapa>:<unidade>:<pessoa> | relatorios:<unidade>:<pessoa>
  const semQual = partes[1] === "abertas" || partes[1] === "relatorios";
  const pedidoUnidade = ["atencao", "etapa", "abertas", "relatorios"].includes(partes[1]) ? partes[semQual ? 2 : 3] ?? "" : "";
  const pedidoPessoa = ["atencao", "etapa", "abertas", "relatorios"].includes(partes[1]) ? partes[semQual ? 3 : 4] ?? "" : "";
  const [recorte, setRecorte] = useState<Recorte | null>(() => {
    const base = todas.filter((o) => (!pedidoUnidade || o.lead.unidade === pedidoUnidade) && (!pedidoPessoa || o.responsavelId === pedidoPessoa || o.acompanhaId === pedidoPessoa));
    const de = (titulo: string, l: Oportunidade[]) => ({ titulo, leadIds: l.map((o) => o.lead.id) });
    if (partes[1] === "abertas") return de("Em aberto", base.filter((o) => aberta(o.etapa)));
    if (partes[1] === "etapa") return de(NOME_ETAPA[partes[2] as EtapaOp] ?? "Etapa", base.filter((o) => o.etapa === partes[2]));
    if (partes[1] !== "atencao") return null;
    const a = partes[2] as Atencao;
    return a in NOME_ATENCAO ? de(NOME_ATENCAO[a], base.filter((o) => casaAtencao(o, a))) : null;
  });
  const [msg, setMsg] = useState("");
  const [per, setPer] = useState<PeriodoId>("mes");
  const [datas, setDatas] = useState({ de: addDays(HOJE, -30), ate: HOJE });
  const [unidade, setUnidade] = useState(pedidoUnidade);
  const [responsavelId, setResponsavel] = useState(u.gerencia ? pedidoPessoa : "");
  const [categoria, setCategoria] = useState("");
  const [origem, setOrigem] = useState("");

  const permitidas = unidadesPermitidas(state, u.id);
  const unidades = unidadesLista(state).filter((x) => !permitidas || permitidas.includes(x.id));
  const p = periodo(per, HOJE, datas);
  const ops = filtrarOportunidades(todas, { unidade, responsavelId, categoria, origem });
  const m = metricasComerciais(state, ops, p, HOJE);
  const filtrosTexto = [unidade ? unCurta(unidade) : "Unidades que posso ver", responsavelId && `Responsável: ${nomeCurto(state, responsavelId)}`, categoria && `Categoria ${categoria}`, origem && `Origem ${origem}`].filter(Boolean).join(" · ");

  const abrir: Abrir = (leadId, acao, orcId) => { setMsg(""); setFicha({ leadId, acao, orcId }); };
  const ver = (destino: "orcamentos" | "acompanhamento", r: Recorte) => { setRecorte(r); setAba(destino); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const form = (x: { leadId?: string; revisarId?: string }) => { setFicha(null); setMsg(""); setTela({ tipo: "form", ...x }); window.scrollTo({ top: 0 }); };
  const idsDe = (l: Oportunidade[]) => l.map((o) => o.lead.id);

  const cartoes: { t: string; v: string; nota: string; alerta?: boolean; destaque?: boolean; abrir: () => void }[] = [
    { t: "Orçamentos gerados", v: String(m.gerados.length), nota: p.rotulo, abrir: () => ver("orcamentos", { titulo: `Gerados em ${p.rotulo}`, orcIds: m.gerados.map((o) => o.id) }) },
    { t: "Oportunidades em aberto", v: String(m.abertas.length), nota: `${brl(m.potencialCents)} em potencial`, abrir: () => ver("acompanhamento", { titulo: "Em aberto", leadIds: idsDe(m.abertas) }) },
    { t: "Aprovadas sem venda", v: String(m.aprovadas.length), nota: `${brl(m.aprovadoSemVendaCents)} a converter`, destaque: m.aprovadas.length > 0, abrir: () => ver("acompanhamento", { titulo: "Aprovadas sem venda", leadIds: idsDe(m.aprovadas) }) },
    { t: "Convertidas em venda", v: String(m.doPeriodo.length), nota: `${brl(m.vendidoCents)} vendidos`, abrir: () => ver("acompanhamento", { titulo: `Vendas de ${p.rotulo}`, leadIds: m.doPeriodo.map((c) => c.id) }) },
    { t: "Taxa de conversão", v: pct(m.conversaoPct), nota: `${m.convCoorte.length} de ${m.coorte.length} criadas no período`, abrir: () => ver("acompanhamento", { titulo: `Criadas em ${p.rotulo}`, leadIds: idsDe(m.coorte) }) },
    { t: "Retornos atrasados", v: String(m.atrasadas.length), nota: "posição de hoje", alerta: m.atrasadas.length > 0, abrir: () => ver("acompanhamento", { titulo: "Retornos atrasados", leadIds: idsDe(m.atrasadas) }) },
  ];

  const filtro = (t: string, valor: string, set: (v: string) => void, opcoes: [string, string][], todos: string) => (
    <label className="block"><span className={rotulo}>{t}</span><select className={`${inputCls} !w-40 !py-1.5`} value={valor} onChange={(e) => { set(e.target.value); setRecorte(null); }}><option value="">{todos}</option>{opcoes.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select></label>
  );
  const atencoes = (Object.keys(NOME_ATENCAO) as Atencao[]).map((a) => ({ a, l: ops.filter((o) => casaAtencao(o, a)).sort((x, y) => (x.proximoContato ?? "9999").localeCompare(y.proximoContato ?? "9999")) })).filter((x) => x.l.length);
  const duplicadas = possiveisDuplicadas(state, ops);

  return (
    <div className="space-y-4">
      <PageHeader titulo="Central de Propostas" subtitulo="Crie propostas, acompanhe negociações e transforme oportunidades em vendas." acoes={<>
        {u.pode("comercial") && podeAbrir("comercial") && <button type="button" className={btn2Cls} onClick={() => irPara("comercial")}>Descontos, CAC e funil do período</button>}
        <button type="button" className={btnCls} onClick={() => (tela.tipo === "form" ? setTela({ tipo: "abas" }) : form({}))}>{tela.tipo === "form" ? "Voltar à Central" : "+ Novo orçamento"}</button>
      </>} />
      {msg && <Aviso msg={msg} ok />}

      {tela.tipo === "form" ? (
        <NovoOrcamento key={`${tela.leadId ?? ""}|${tela.revisarId ?? ""}`} leadId={tela.leadId} revisarId={tela.revisarId} onCancelar={() => setTela({ tipo: "abas" })}
          onPronto={(leadId, texto) => { setTela({ tipo: "abas" }); setMsg(texto); setRecorte(null); setAba("orcamentos"); setFicha({ leadId, acao: "enviar" }); }} />
      ) : (<>
        <div className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap sm:gap-3 [&_select]:!w-full sm:[&_select]:!w-40 [&_input]:!w-full sm:[&_input]:!w-40" role="group" aria-label="Filtros da Central">
          <label className="block"><span className={rotulo}>Período dos números</span><select className={`${inputCls} !w-40 !py-1.5`} value={per} onChange={(e) => { setPer(e.target.value as PeriodoId); setRecorte(null); }}>{PERIODOS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
          {per === "personalizado" && <><label><span className={rotulo}>De</span><input type="date" className={`${inputCls} !w-40 !py-1.5`} value={datas.de} max={HOJE} onChange={(e) => setDatas({ ...datas, de: e.target.value })} /></label><label><span className={rotulo}>Até</span><input type="date" className={`${inputCls} !w-40 !py-1.5`} value={datas.ate} max={HOJE} onChange={(e) => setDatas({ ...datas, ate: e.target.value })} /></label></>}
          {unidades.length > 1 && filtro("Unidade", unidade, setUnidade, unidades.map((x) => [x.id, x.label]), "Todas")}
          {u.gerencia && filtro("Responsável", responsavelId, setResponsavel, state.funcionarios.filter((f) => f.cargo !== "instrutor").map((f) => [f.id, f.nome]), "Todos")}
          {filtro("Categoria", categoria, setCategoria, [...new Set(todas.map((o) => o.lead.categoria))].sort().map((c) => [c, c]), "Todas")}
          {filtro("Origem", origem, setOrigem, [...new Set(todas.map((o) => o.lead.origem))].sort().map((c) => [c, c]), "Todas")}
        </div>

        <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6" aria-label="Indicadores principais">
          {cartoes.map((c) => (
            <li key={c.t}>
              <button type="button" onClick={c.abrir} aria-label={`${c.t}: ${c.v}. ${c.nota}. Ver registros`} className={`flex h-full w-full flex-col rounded-xl border p-3 text-left transition-colors hover:border-orange-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 ${c.destaque ? "border-orange-300 bg-orange-50" : c.alerta ? "border-red-200 bg-white" : "border-slate-200 bg-white"}`}>
                <span className="text-[13px] font-semibold leading-snug text-slate-600">{c.t}</span>
                <span className={`mt-1 text-[1.75rem] font-bold leading-tight tabular-nums ${c.alerta ? "text-red-700" : c.destaque ? "text-orange-800" : "text-slate-900"}`}>{c.v}</span>
                <span className="text-[11px] text-slate-500">{c.nota}</span>
              </button>
            </li>
          ))}
        </ul>

        <Abas label="Central de Propostas" value={aba} onChange={(a) => { setAba(a); setRecorte(null); }} options={[
          { id: "geral" as const, label: "Visão geral", icone: "bar-chart" }, { id: "orcamentos" as const, label: "Orçamentos", icone: "file-text" }, { id: "acompanhamento" as const, label: "Acompanhamento", icone: "users" }, { id: "relatorios" as const, label: "Relatórios", icone: "trending-up" },
          ...(u.gerencia ? [{ id: "config" as const, label: "Configurações", icone: "sliders" }] : []),
        ]} />

        {aba === "geral" && (<>
          {atencoes.length === 0 ? <Card><p className="text-sm text-emerald-700">Nada pedindo atenção agora.</p></Card> : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Atenção comercial">
              {atencoes.map(({ a, l }) => (
                <Card key={a} title={`${NOME_ATENCAO[a]} (${l.length})`} action={<button type="button" className={`${linkCls} text-xs`} onClick={() => ver("acompanhamento", { titulo: NOME_ATENCAO[a], leadIds: idsDe(l) })}>Ver todas</button>}>
                  <ul className="divide-y divide-slate-100">
                    {l.slice(0, 4).map((o) => (
                      <li key={o.lead.id}><button type="button" onClick={() => abrir(o.lead.id, a === "aprovada" ? "converter" : a === "sem_acao" ? "retorno" : a === "sem_responsavel" ? "responsaveis" : undefined)} className="flex w-full items-center justify-between gap-2 py-2 text-left text-sm hover:underline focus-visible:outline-2 focus-visible:outline-orange-600">
                        <span className="min-w-0"><span className="block truncate font-semibold text-slate-900">{o.lead.nome}</span><span className="block truncate text-xs text-slate-500">{NOME_ETAPA[o.etapa]} · {nomeCurto(state, o.acompanhaId)}</span></span>
                        <span className="shrink-0 text-right text-xs"><span className="block font-semibold tabular-nums">{o.proposta ? brl(o.totalCents) : "—"}</span><span className={o.atrasada ? "font-semibold text-red-700" : "text-slate-500"}>{a === "vencendo" ? `validade ${dmCurto(o.proposta?.versoes.at(-1)?.validade)}` : o.proximoContato ? `retorno ${dmCurto(o.proximoContato)}` : "sem data"}</span></span>
                      </button></li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          )}
          <Card title="Resumo do período">
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {([["Valor orçado (novas)", brl(m.valorOrcadoCents)], ["Potencial em aberto", brl(m.potencialCents)], ["Em proposta vencida", brl(m.potencialVencidoCents)], ["Valor vendido", brl(m.vendidoCents)], ["Ticket médio orçado", m.ticketOrcadoCents === null ? "—" : brl(m.ticketOrcadoCents)], ["Ticket médio vendido", m.ticketVendidoCents === null ? "—" : brl(m.ticketVendidoCents)], ["Tempo para fechar", m.tempoMedioDias === null ? "—" : `${m.tempoMedioDias} dia(s) em média`], ["Vencendo ou vencidas", String(m.vencendo.length)]] as const).map(([t, v]) => <div key={t}><dt className="text-xs text-slate-500">{t}</dt><dd className="font-bold tabular-nums">{v}</dd></div>)}
            </dl>
            <p className="mt-2 text-xs text-slate-500">Orçamento e aceite não são venda nem recebimento. Valores sem taxas estaduais; potencial não é receita.</p>
          </Card>
          {u.gerencia && duplicadas.length > 0 && (
            <Card title={`Possíveis cadastros repetidos (${duplicadas.length})`}>
              <p className="mb-2 text-xs text-slate-600">Mesmo WhatsApp e categoria em duas negociações abertas. Nada é apagado automaticamente: confira e encerre (arquivar) a que sobrar.</p>
              <ul className="space-y-1 text-sm">{duplicadas.map((g) => <li key={g[0].lead.id} className="flex flex-wrap gap-2">{g.map((o) => <button key={o.lead.id} type="button" className={linkCls} onClick={() => abrir(o.lead.id)}>{o.lead.nome} ({o.lead.id})</button>)}</li>)}</ul>
            </Card>
          )}
        </>)}
        {aba === "orcamentos" && <Lista ops={ops} recorte={recorte} onLimparRecorte={() => setRecorte(null)} abrir={abrir} filtrosGerais={filtrosTexto} />}
        {aba === "acompanhamento" && <Acompanhamento key={recorte?.titulo ?? ""} ops={ops} recorte={recorte} onLimparRecorte={() => setRecorte(null)} abrir={abrir} onFazerOrcamento={(leadId) => form({ leadId })} filtrosGerais={filtrosTexto} abrirNovo={partes[2] === "novo"} />}
        {aba === "relatorios" && <RelatoriosPropostas ops={ops} per={p} ver={ver} filtrosTexto={filtrosTexto} />}
        {aba === "config" && u.gerencia && <Config />}
      </>)}

      {ficha && tela.tipo === "abas" && <Ficha key={`${ficha.leadId}|${ficha.acao ?? ""}|${ficha.orcId ?? ""}`} leadId={ficha.leadId} acaoInicial={ficha.acao} orcInicial={ficha.orcId} onFechar={() => setFicha(null)} onRevisar={(orcId) => form({ revisarId: orcId })} onNovaProposta={(leadId) => form({ leadId })} />}
    </div>
  );
}
