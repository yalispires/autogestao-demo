"use client";
import { parteDe } from "@/lib/destinos";
import { veUnidade } from "@/domain/permissoes";
import { Dinheiro } from "@/components/Dinheiro";
import { useState } from "react";
import { Badge, Card, Chips, Mais, Secao, Simulado, StatCard, PageHeader, Abas } from "@/components/ui";
import { CampoBusca, MaisResultados, useBusca } from "@/components/Busca";
import {
  NOME_SITUACAO, NOME_TIPO_CONTA, abertoPagar, abertoRecebivel, alterarConta, criarConta,
  definirTaxasCartao, estornar, fluxoCaixa, pendenteDe, renegociar, saldoConsolidado, saldoConta, situacaoParcela, transferir, vencidasParaCobrar, type SituacaoParcela,
} from "@/domain/finance";
import type { Conta } from "@/domain/types";
import { HOJE } from "@/domain/relogio";
import { addDays, brl, parseBrl, toInput } from "@/lib/money";
import { unidadesLista } from "@/domain/cadastro";
import { Aviso, btn2Cls, btnCls, inputCls, useIrPara, useStore } from "@/components/fase2/store";
import { FluxoCaixaView } from "@/components/fase6/FluxoCaixaView";
import { APagar, salariosEmAberto, type TipoPagar } from "./APagar";
import { ReceberPanel, data, nomeAluno, nomeConta, useEscopoUnidade, useUsuarioAtual } from "./shared";

type Aba = "resumo" | "receber" | "pagar" | "contas";
const ABAS: { id: Aba; label: string; icone: string }[] = [
  { id: "resumo", label: "Resumo", icone: "bar-chart" }, { id: "receber", label: "A receber", icone: "wallet" },
  { id: "pagar", label: "A pagar", icone: "receipt" }, { id: "contas", label: "Contas", icone: "banknote" },
];
const PERIODOS = [{ id: "7", label: "7 dias" }, { id: "30", label: "30 dias" }, { id: "mes", label: "Este mês" }];
const SITUACOES: { id: "abertas" | SituacaoParcela | "parcial" | "todas"; label: string }[] = [{ id: "abertas", label: "Em aberto" }, { id: "a_vencer", label: "A vencer" }, { id: "vence_hoje", label: "Vence hoje" }, { id: "vencida", label: "Vencidas" }, { id: "parcial", label: "Parcialmente pagas" }, { id: "paga", label: "Pagas" }, { id: "renegociada", label: "Renegociadas" }, { id: "cancelada", label: "Canceladas" }, { id: "todas", label: "Todas" }];
const TOM_SIT = { a_vencer: "info", vence_hoje: "media", vencida: "alta", paga: "ok", renegociada: "baixa", cancelada: "baixa" } as const;
const lbl = "mb-1 block text-xs font-medium text-slate-600";
const GRUPOS_CONTA: { nome: string; total: "caixas" | "cofre" | "bancos"; tipos: Conta["tipo"][] }[] = [
  { nome: "Caixas físicos", total: "caixas", tipos: ["caixa"] }, { nome: "Cofre", total: "cofre", tipos: ["cofre"] }, { nome: "Bancos", total: "bancos", tipos: ["banco", "pix", "cartao"] },
];
const pctDe = (bp?: number) => (bp ? (bp / 100).toString().replace(".", ",") : "");
const bpDe = (txt: string) => Math.round((Number(txt.replace(",", ".")) || 0) * 100);

function Barra({ rotulo, valor, max, cor }: { rotulo: string; valor: number; max: number; cor: string }) {
  return (
    <div className="text-sm">
      <div className="flex justify-between"><span>{rotulo}</span><strong>{brl(valor)}</strong></div>
      <div className="mt-1 h-2 rounded bg-slate-100"><div className={`h-2 rounded ${cor}`} style={{ width: `${max ? Math.min(100, (Math.max(0, valor) / max) * 100) : 0}%` }} /></div>
    </div>
  );
}

export function FinanceiroView() {
  const { state, run, intencao } = useStore();
  const UNIDADES = [{ id: "", label: "Empresa toda" }, ...unidadesLista(state)];
  const u = useUsuarioAtual();
  const irPara = useIrPara();
  const [aba, setAba] = useState<Aba>(() => { const a = parteDe(intencao, "financeiro", 0); return a === "folha" || a === "pagar" ? "pagar" : a === "receber" ? "receber" : "resumo"; });
  const [tipoPagar, setTipoPagar] = useState<TipoPagar>(() => (intencao === "financeiro:folha" ? "salarios" : parteDe(intencao, "financeiro", 0) === "pagar" ? (parteDe(intencao, "financeiro", 1) as TipoPagar) || "tudo" : "tudo"));
  const [verFluxo, setVerFluxo] = useState(intencao === "financeiro:fluxo");
  const [qtdExtrato, setQtdExtrato] = useState(10);
  const [periodo, setPeriodo] = useState("mes");
  const [unidadeSel, setUnidade] = useState(() => (["receber", "pagar"].includes(parteDe(intencao, "financeiro", 0)) ? parteDe(intencao, "financeiro", 2) : ""));
  const esc = useEscopoUnidade(unidadeSel);
  const unidade = esc.efetiva;
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const out = (r: { ok: boolean; erro?: string }, t: string) => setMsg(r.ok ? { t, ok: true } : { t: (r as { erro: string }).erro, ok: false });

  const de = periodo === "mes" ? `${HOJE.slice(0, 8)}01` : addDays(HOJE, -Number(periodo));
  const f = fluxoCaixa(state, { de, ate: HOJE, hoje: HOJE, unidade: unidade || undefined });
  const maxBarra = Math.max(f.entradas, f.saidas, f.repassesPagos, 1);

  // ---- estado de painéis ----
  const [receber, setReceber] = useState<string | null>(null);
  const [reneg, setReneg] = useState<{ alunoId: string; vendaId: string; entrada: string; parcelas: string; venc: string; acordo: boolean } | null>(null);
  const contasAtivas = state.fin.contas.filter((c) => c.ativa !== false);
  const [tr, setTr] = useState({ origem: contasAtivas[0]?.id ?? "", destino: contasAtivas[1]?.id ?? "", valor: "" });
  const [sitFiltro, setSitFiltro] = useState<(typeof SITUACOES)[number]["id"]>(() => (parteDe(intencao, "financeiro", 0) === "receber" && parteDe(intencao, "financeiro", 1) === "vencida" ? "vencida" : "abertas"));
  const [novaFin, setNovaFin] = useState({ nome: "", tipo: "pix" as Conta["tipo"], unidade: "", donoId: "", saldo: "" });
  const tx = state.config.taxasCartao;
  const [taxas, setTaxas] = useState({ debito: pctDe(tx?.debitoBp), vista: pctDe(tx?.creditoVistaBp), parc: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [String(i + 2), pctDe(tx?.parceladoBp[String(i + 2)])])) as Record<string, string> });
  const [extFiltro, setExtFiltro] = useState("todos");
  const [estornoId, setEstornoId] = useState<string | null>(null);
  const [estornoJust, setEstornoJust] = useState("");

  const abertos = state.fin.recebiveis.filter((r) => abertoRecebivel(r) > 0 && (!unidade || r.unidade === unidade));
  // mesma definição dos painéis e das pendências: o que tem pagamento aguardando confirmação não está "para cobrar"
  const vencidos = vencidasParaCobrar(state, HOJE, unidade || undefined);
  const alunoDe = (id: string) => state.alunos.find((a) => a.id === id);
  const listaReceber = state.fin.recebiveis.filter((r) => (!unidade || r.unidade === unidade) && (() => {
    const s = situacaoParcela(r, HOJE);
    return sitFiltro === "vencida" ? vencidos.includes(r) : sitFiltro === "todas" ? true : sitFiltro === "abertas" ? abertoRecebivel(r) > 0 : sitFiltro === "parcial" ? s.parcial && abertoRecebivel(r) > 0 : s.situacao === sitFiltro;
  })()).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const bReceber = useBusca(listaReceber, (r) => { const a = alunoDe(r.alunoId); return [a?.nome, a?.cpf, a?.codigo]; });
  const alunosVencidos = [...new Set(vencidos.map((r) => r.alunoId))];
  const somaAberto = (l: typeof abertos) => l.reduce((a, r) => a + abertoRecebivel(r) - (r.vencimento < HOJE ? pendenteDe(state, r.id) : 0), 0);
  const totaisReceber = [
    { id: "vencida" as const, nome: "Vencido", lista: vencidos },
    { id: "vence_hoje" as const, nome: "Vence hoje", lista: abertos.filter((r) => r.vencimento === HOJE) },
    { id: "a_vencer" as const, nome: "A vencer", lista: abertos.filter((r) => r.vencimento > HOJE) },
  ].map((x) => ({ id: x.id, nome: x.nome, qtd: x.lista.length, valor: somaAberto(x.lista) }));

  const irPagar = (tipo: TipoPagar) => () => { setTipoPagar(tipo); setAba("pagar"); };
  const contasAbertas = state.fin.contasPagar.filter((c) => !c.cancelada && abertoPagar(c) > 0 && (!unidade || c.unidade === unidade));
  const somaPagar = (l: typeof contasAbertas) => l.reduce((a, c) => a + abertoPagar(c), 0);
  const aPagarVencidas = contasAbertas.filter((c) => c.vencimento < HOJE);
  const aPagar7 = contasAbertas.filter((c) => c.vencimento >= HOJE && c.vencimento <= addDays(HOJE, 7));
  const salarios = u.pode("folha") ? salariosEmAberto(state, unidade || undefined) : [];
  const taxasAbertas = state.fin.repasses.filter((p) => !p.pago && (!unidade || p.unidade === unidade));
  const atencao = [
    ...(vencidos.length ? [{ id: "venc", grave: true, texto: `${vencidos.length} parcela(s) vencida(s) para receber`, valor: somaAberto(vencidos), acao: "Cobrar", ir: () => { setSitFiltro("vencida"); setAba("receber"); } }] : []),
    ...(aPagarVencidas.length ? [{ id: "pgv", grave: true, texto: `${aPagarVencidas.length} conta(s) a pagar vencida(s)`, valor: somaPagar(aPagarVencidas), acao: "Pagar", ir: irPagar("contas") }] : []),
    ...(aPagar7.length ? [{ id: "pg7", grave: false, texto: `${aPagar7.length} conta(s) vencem nos próximos 7 dias`, valor: somaPagar(aPagar7), acao: "Ver", ir: irPagar("contas") }] : []),
    ...(salarios.length ? [{ id: "sal", grave: false, texto: `${salarios.length} pagamento(s) de salário em aberto`, valor: salarios.reduce((a, l) => a + l.totalCents, 0), acao: "Dar baixa", ir: irPagar("salarios") }] : []),
    ...(taxasAbertas.length ? [{ id: "tax", grave: false, texto: `${taxasAbertas.length} taxa(s) do Detran para repassar`, valor: taxasAbertas.reduce((a, p) => a + p.valorCents, 0), acao: "Ver", ir: irPagar("taxas") }] : []),
    ...(f.pendentesConfirmacao > 0 && u.pode("confirmar_recebimentos") ? [{ id: "conf", grave: false, texto: "Pix e cartão aguardando confirmação", valor: f.pendentesConfirmacao, acao: "Confirmar no caixa", ir: () => irPara("caixa") }] : []),
  ];

  const renegociarAluno = () => {
    if (!reneg) return;
    const ids = vencidos.filter((r) => r.alunoId === reneg.alunoId && r.vendaId === reneg.vendaId).map((r) => r.id);
    const r = run((s) => renegociar(s, { recebiveisIds: ids, entradaCents: parseBrl(reneg.entrada), entradaMeio: "dinheiro", parcelas: Number(reneg.parcelas), primeiroVencimento: addDays(HOJE, Number(reneg.venc)), meio: "promissoria", acordoFormalizado: reneg.acordo, usuarioId: u.id, hoje: HOJE }));
    out(r, "Renegociado: as parcelas antigas foram substituídas e os pagamentos já feitos foram mantidos.");
    if (r.ok) setReneg(null);
  };

  return (
    <div className="space-y-4">
      <PageHeader titulo="Financeiro e caixa" />
      <Simulado>Indicadores financeiros — não são lucro contábil. A classificação de despesas, tributos e repasses depende do contador (decisão pendente).</Simulado>
      <Abas label="Seção" value={aba} onChange={(v) => { setAba(v); if (v === "pagar") setTipoPagar("tudo"); }} options={ABAS} />
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
      {(aba === "receber" || aba === "pagar") && <Chips small label="Unidade" value={unidade} onChange={setUnidade} options={esc.opcoes} />}

      {aba === "resumo" && (<>
        <div className="space-y-2">
          <Chips small label="Período" value={periodo} onChange={setPeriodo} options={PERIODOS} />
          <Chips small label="Unidade" value={unidade} onChange={setUnidade} options={esc.opcoes} />
        </div>
        <Card title="Precisa de atenção">
          {atencao.length === 0 ? <p className="text-sm text-emerald-700">Nada atrasado nem esperando por você.</p> : (
            <ul className="divide-y divide-slate-100">
              {atencao.map((a) => (
                <li key={a.id}><button type="button" onClick={a.ir} className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-orange-600">
                  <span><span className={`mr-2 inline-block h-2 w-2 rounded-full ${a.grave ? "bg-red-500" : "bg-amber-400"}`} aria-hidden />{a.texto}</span>
                  <span className="flex items-center gap-3"><strong className="tabular-nums">{brl(a.valor)}</strong><span className="text-xs font-semibold text-orange-700">{a.acao}</span></span>
                </button></li>
              ))}
            </ul>
          )}
        </Card>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <StatCard label="Saldo inicial" value={brl(f.saldoInicial)} />
          <StatCard label="Entradas confirmadas" value={brl(f.entradas)} />
          <StatCard label="Saídas pagas" value={brl(f.saidas)} note="Despesas" />
          <StatCard label="Repasses pagos" value={brl(f.repassesPagos)} note="Taxas Detran" />
          <StatCard label="Saldo final" value={brl(f.saldoFinal)} />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Entradas × saídas no período">
            <div className="space-y-3"><Barra rotulo="Entradas" valor={f.entradas} max={maxBarra} cor="bg-emerald-500" /><Barra rotulo="Saídas (despesas)" valor={f.saidas} max={maxBarra} cor="bg-red-400" /><Barra rotulo="Repasses de taxas" valor={f.repassesPagos} max={maxBarra} cor="bg-amber-400" /></div>
          </Card>
          <Card title="Onde está o dinheiro (confirmado)">
            <div className="space-y-2 text-sm">
              {GRUPOS_CONTA.map((g) => (
                <div key={g.nome}>
                  <div className="flex justify-between"><span>{g.nome}</span><strong className="tabular-nums">{brl(f[g.total])}</strong></div>
                  <ul className="mt-0.5 space-y-0.5 border-l-2 border-slate-100 pl-3 text-xs text-slate-500">
                    {state.fin.contas.filter((c) => g.tipos.includes(c.tipo) && (!unidade || c.unidade === unidade)).map((c) => ({ c, saldo: saldoConta(state, c.id, HOJE) })).filter((x) => x.saldo !== 0).map((x) => <li key={x.c.id} className="flex justify-between gap-3"><span className="truncate">{x.c.nome}</span><span className="tabular-nums">{brl(x.saldo)}</span></li>)}
                  </ul>
                </div>
              ))}
              <div className="flex justify-between border-t border-slate-100 pt-2"><span>Aguardando confirmação</span><strong className="text-amber-700">{brl(f.pendentesConfirmacao)}</strong></div>
              <p className="text-xs text-slate-500">Valores pendentes não entram no saldo.</p>
              {u.pode("confirmar_recebimentos") && f.pendentesConfirmacao > 0 && <button className={btnCls} onClick={() => irPara("caixa")}>Confirmar Pix e cartão no Caixa →</button>}
            </div>
          </Card>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="A receber (a vencer)" value={brl(f.recebiveisFuturos)} note="Não é caixa" />
          <StatCard label="A receber (vencido)" value={brl(f.recebiveisVencidos)} />
          <StatCard label="Contas a pagar" value={brl(f.contasAPagar)} />
          <StatCard label="Despesas vencidas" value={brl(f.despesasVencidas)} />
        </div>
        {u.pode("fluxo_caixa") && (
          <section aria-label="Fluxo de caixa" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h2 className="font-semibold text-slate-900">Fluxo de caixa</h2><p className="text-xs text-slate-500">Previsão dos próximos dias, com cenários e alerta de saldo negativo.</p></div>
              <button type="button" className={btn2Cls} aria-expanded={verFluxo} onClick={() => setVerFluxo(!verFluxo)}>{verFluxo ? "Recolher" : "Ver o fluxo de caixa"}</button>
            </div>
            {verFluxo && <div className="mt-4"><FluxoCaixaView /></div>}
          </section>
        )}
      </>)}

      {aba === "receber" && (<>
        <div className="grid grid-cols-3 gap-3">
          {totaisReceber.map((x) => (
            <button key={x.id} type="button" aria-pressed={sitFiltro === x.id} onClick={() => setSitFiltro(sitFiltro === x.id ? "abertas" : x.id)} className={`rounded-2xl border bg-white p-3 text-left shadow-sm transition-colors hover:border-orange-300 focus-visible:outline-2 focus-visible:outline-orange-600 ${sitFiltro === x.id ? "border-orange-500" : "border-slate-200"}`}>
              <span className="block text-xs text-slate-500">{x.nome}</span>
              <span className={`block text-lg font-semibold tabular-nums ${x.id === "vencida" && x.valor > 0 ? "text-red-700" : "text-slate-900"}`}>{brl(x.valor)}</span>
              <span className="block text-xs text-slate-500">{x.qtd} parcela(s)</span>
            </button>
          ))}
        </div>
        <Card title={`Parcelas (${listaReceber.length})`}>
          {alunosVencidos.length > 0 && <p className="mb-2 text-sm text-red-700">{alunosVencidos.length} aluno(s) com parcelas vencidas.</p>}
          <div className="mb-3 grid gap-2 sm:grid-cols-[14rem_minmax(0,1fr)]">
            <label className="block"><span className={lbl}>Situação</span><select className={inputCls} value={sitFiltro} onChange={(e) => setSitFiltro(e.target.value as typeof sitFiltro)}>{SITUACOES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
            <div><span className={lbl}>Aluno</span><CampoBusca b={bReceber} placeholder="Nome, CPF ou ID do aluno" /></div>
          </div>
          <ul className="divide-y divide-slate-100">
            {bReceber.visiveis.map((r) => (
              <li key={r.id} className="py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><p className="text-sm font-medium">{nomeAluno(state, r.alunoId)} <span className="text-xs font-normal text-slate-500">{r.descricao} · {r.meio}</span></p><p className="text-xs text-slate-500">vence {data(r.vencimento)} <Badge tom={TOM_SIT[situacaoParcela(r, HOJE).situacao]}>{NOME_SITUACAO[situacaoParcela(r, HOJE).situacao]}</Badge> {situacaoParcela(r, HOJE).parcial && <Badge tom="media">pago {brl(r.pagoCents)} de {brl(r.valorCents)}</Badge>} {pendenteDe(state, r.id) > 0 && <Badge tom="media">pagamento aguardando confirmação</Badge>}</p></div>
                  <div className="flex items-center gap-2"><strong>{brl(abertoRecebivel(r) || r.valorCents)}</strong>{abertoRecebivel(r) > 0 && <button className={btn2Cls} onClick={() => setReceber(receber === r.id ? null : r.id)}>Receber</button>}</div>
                </div>
                {receber === r.id && <ReceberPanel r={r} onDone={() => setReceber(null)} />}
                {r.vencimento < HOJE && alunosVencidos.includes(r.alunoId) && (
                  <div className="mt-1"><button className="text-xs font-medium text-orange-700 underline" onClick={() => setReneg({ alunoId: r.alunoId, vendaId: r.vendaId, entrada: "", parcelas: "3", venc: "30", acordo: false })}>Renegociar dívida de {nomeAluno(state, r.alunoId)} (compra {r.vendaId})</button></div>
                )}
                {reneg?.alunoId === r.alunoId && reneg.vendaId === r.vendaId && r.vencimento < HOJE && vencidos.find((x) => x.alunoId === r.alunoId && x.vendaId === r.vendaId)?.id === r.id && (
                  <div className="mt-2 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <p className="text-sm">Saldo vencido a renegociar: <strong>{brl(vencidos.filter((x) => x.alunoId === r.alunoId && x.vendaId === r.vendaId).reduce((a, x) => a + abertoRecebivel(x), 0))}</strong></p>
                    <Secao titulo="Entrada do acordo">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Chips small label="Entrada" value={null} onChange={(v) => setReneg({ ...reneg, entrada: toInput(Math.round((vencidos.filter((x) => x.alunoId === r.alunoId && x.vendaId === r.vendaId).reduce((a, x) => a + abertoRecebivel(x), 0) * Number(v)) / 100)) })} options={[{ id: "10", label: "10%" }, { id: "20", label: "20%" }, { id: "30", label: "30%" }]} />
                        <Dinheiro className={`${inputCls} !w-28`} placeholder="R$" aria-label="Entrada" value={reneg.entrada} onChange={(e) => setReneg({ ...reneg, entrada: e.target.value })} />
                      </div>
                    </Secao>
                    <Secao titulo="Restante em quantas parcelas?"><Chips small label="Parcelas" value={reneg.parcelas} onChange={(v) => setReneg({ ...reneg, parcelas: v })} options={["2", "3", "6", "12"].map((p) => ({ id: p, label: `${p}x` }))} /></Secao>
                    <Secao titulo="1º vencimento"><Chips small label="Vencimento" value={reneg.venc} onChange={(v) => setReneg({ ...reneg, venc: v })} options={[{ id: "30", label: "Em 30 dias" }, { id: "45", label: "Em 45 dias" }, { id: "60", label: "Em 60 dias" }]} /></Secao>
                    <Chips small label="Acordo" value={reneg.acordo ? "sim" : null} onChange={() => setReneg({ ...reneg, acordo: !reneg.acordo })} options={[{ id: "sim", label: reneg.acordo ? "✓ Acordo assinado pelo aluno" : "Acordo assinado pelo aluno?" }]} />
                    <div className="flex gap-2"><button className={btnCls} onClick={renegociarAluno}>Confirmar renegociação</button><button className={btn2Cls} onClick={() => setReneg(null)}>Cancelar</button></div>
                    <p className="text-xs text-slate-500">Substitui as parcelas vencidas; pagamentos já feitos são mantidos e nada é cobrado em dobro. Sem juros (política pendente).</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <MaisResultados b={bReceber} />
        </Card>
      </>)}

      {aba === "pagar" && <APagar key={tipoPagar} unidade={unidade || undefined} filtroInicial={tipoPagar} onMsg={(texto, ok) => setMsg({ t: texto, ok })} />}

      {aba === "contas" && (<>
        <Card title="Contas financeiras">
          <ul className="divide-y divide-slate-100">
            {state.fin.contas.filter((c) => veUnidade(state, u.id, c.unidade)).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span><strong className={c.ativa === false ? "text-slate-400" : ""}>{c.nome}</strong> <span className="text-xs text-slate-500">{NOME_TIPO_CONTA[c.tipo]}{c.unidade ? ` · ${c.unidade.replace("Unidade ", "")}` : ""}{c.donoId ? ` · ${state.funcionarios.find((f) => f.id === c.donoId)?.nome.split(" ")[0] ?? ""}` : ""}</span></span>
                <span className="flex items-center gap-2"><strong className="tabular-nums">{brl(saldoConta(state, c.id))}</strong>{c.ativa === false && <Badge tom="baixa">inativa</Badge>}{u.gerencia && <button className={`${btn2Cls} !py-1`} onClick={() => out(run((s) => alterarConta(s, c.id, { ativa: c.ativa === false, usuarioId: u.id })), c.ativa === false ? "Conta reativada." : "Conta desativada (o histórico continua).")}>{c.ativa === false ? "Reativar" : "Desativar"}</button>}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm">{esc.restrito ? "Total das contas que você acompanha" : "Total consolidado"}: <strong>{brl(esc.restrito ? state.fin.contas.filter((c) => veUnidade(state, u.id, c.unidade)).reduce((a, c) => a + saldoConta(state, c.id), 0) : saldoConsolidado(state))}</strong> <span className="text-xs text-slate-500">(transferências não mudam este total; o saldo vem só das movimentações)</span></p>
        </Card>
        {u.pode("pagar_contas") && (        <Card title="Transferir entre contas">
          <div className="space-y-4">
            <Secao titulo="De"><Chips small label="Origem" value={tr.origem} onChange={(v) => setTr({ ...tr, origem: v })} options={contasAtivas.map((c) => ({ id: c.id, label: c.nome.replace("Banco — ", "").replace("Caixa — ", "Cx ") }))} /></Secao>
            <Secao titulo="Para"><Chips small label="Destino" value={tr.destino} onChange={(v) => setTr({ ...tr, destino: v })} options={contasAtivas.map((c) => ({ id: c.id, label: c.nome.replace("Banco — ", "").replace("Caixa — ", "Cx ") }))} /></Secao>
            <div className="flex flex-wrap items-center gap-2"><Dinheiro className={`${inputCls} !w-32`} aria-label="Valor da transferência" placeholder="R$" value={tr.valor} onChange={(e) => setTr({ ...tr, valor: e.target.value })} /><button className={btnCls} onClick={() => { const r = run((s) => transferir(s, { origemId: tr.origem, destinoId: tr.destino, valorCents: parseBrl(tr.valor), hoje: HOJE, usuarioId: u.id })); out(r, "Transferência registrada (não é receita nem despesa)."); if (r.ok) setTr({ ...tr, valor: "" }); }}>Transferir</button></div>
          </div>
        </Card>)}
        <Card title="Extrato" action={<Chips small label="Tipo" value={extFiltro} onChange={setExtFiltro} options={[{ id: "todos", label: "Tudo" }, { id: "entrada", label: "Entradas" }, { id: "saida", label: "Saídas" }, { id: "transferencia", label: "Transferências" }, { id: "estorno", label: "Estornos" }]} />}>
          <ul className="divide-y divide-slate-100">
            {[...state.fin.movimentos].reverse().filter((m) => veUnidade(state, u.id, m.unidade) && (extFiltro === "todos" || m.tipo === extFiltro)).slice(0, qtdExtrato).map((m) => {
              const jaEstornado = state.fin.movimentos.some((x) => x.estornoDe === m.id);
              return (
                <li key={m.id} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div><p className="text-sm font-medium">{m.descricao}</p><p className="text-xs text-slate-500">{data(m.data)} · {m.categoria}{m.contaOrigemId ? ` · de ${nomeConta(state, m.contaOrigemId)}` : ""}{m.contaDestinoId ? ` · para ${nomeConta(state, m.contaDestinoId)}` : ""}</p></div>
                    <div className="flex items-center gap-2">
                      {!m.confirmado && !m.rejeitado && <Badge tom="media">pendente</Badge>}{m.rejeitado && <Badge tom="baixa">rejeitado</Badge>}{jaEstornado && <Badge tom="baixa">estornado</Badge>}
                      <strong>{brl(m.valorCents)}</strong>
                      {m.confirmado && !jaEstornado && m.tipo !== "transferencia" && m.tipo !== "estorno" && <button className={`${btn2Cls} !py-1`} onClick={() => setEstornoId(estornoId === m.id ? null : m.id)}>Estornar</button>}
                    </div>
                  </div>
                  {estornoId === m.id && (
                    <div className="mt-2 flex flex-wrap gap-2"><input className={`${inputCls} !w-64`} placeholder="Justificativa do estorno" value={estornoJust} onChange={(e) => setEstornoJust(e.target.value)} /><button className={btnCls} onClick={() => { const r = run((s) => estornar(s, m.id, estornoJust, u.id, HOJE)); out(r, "Estorno registrado; o lançamento original foi mantido."); if (r.ok) { setEstornoId(null); setEstornoJust(""); } }}>Confirmar estorno</button></div>
                  )}
                </li>
              );
            })}
          </ul>
          {state.fin.movimentos.filter((m) => veUnidade(state, u.id, m.unidade) && (extFiltro === "todos" || m.tipo === extFiltro)).length > qtdExtrato && <div className="mt-2 text-center"><button type="button" className="rounded px-2 py-1 text-sm text-slate-500 underline-offset-4 hover:text-orange-700 hover:underline" onClick={() => setQtdExtrato(qtdExtrato + 20)}>Ver mais lançamentos</button></div>}
          <div className="mt-2"><Mais resumo="Sobre o extrato"><p className="text-xs">Mostra só lançamentos efetivos e pendentes de conferência. Contas a pagar e parcelas a receber ficam nas outras seções.</p></Mais></div>
        </Card>
        {u.gerencia && (
          <details className="rounded-2xl border border-slate-200/80 bg-slate-50/60 px-4 py-2.5">
            <summary className="cursor-pointer text-xs font-semibold text-orange-700 hover:text-orange-900">Cadastrar conta e taxas da maquininha</summary>
            <div className="mt-3">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Nova conta">
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block"><span className={lbl}>Nome *</span><input className={inputCls} maxLength={50} placeholder="Ex.: Pix — Banco do Brasil" value={novaFin.nome} onChange={(e) => setNovaFin({ ...novaFin, nome: e.target.value })} /></label>
                  <label className="block"><span className={lbl}>Tipo *</span><select className={inputCls} value={novaFin.tipo} onChange={(e) => setNovaFin({ ...novaFin, tipo: e.target.value as Conta["tipo"] })}>{(Object.keys(NOME_TIPO_CONTA) as Conta["tipo"][]).map((k) => <option key={k} value={k}>{NOME_TIPO_CONTA[k]}</option>)}</select></label>
                  <label className="block"><span className={lbl}>Unidade</span><select className={inputCls} value={novaFin.unidade} onChange={(e) => setNovaFin({ ...novaFin, unidade: e.target.value })}><option value="">Empresa (geral)</option>{UNIDADES.slice(1).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
                  {novaFin.tipo === "caixa" ? <label className="block"><span className={lbl}>Responsável *</span><select className={inputCls} value={novaFin.donoId} onChange={(e) => setNovaFin({ ...novaFin, donoId: e.target.value })}><option value="">Selecione…</option>{state.funcionarios.filter((f) => f.ativo && f.cargo !== "instrutor").map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>
                    : <label className="block"><span className={lbl}>Saldo inicial (R$)</span><Dinheiro className={inputCls} inputMode="decimal" placeholder="0,00" value={novaFin.saldo} onChange={(e) => setNovaFin({ ...novaFin, saldo: e.target.value })} /></label>}
                </div>
                <button className={btnCls} onClick={() => { const r = run((s) => criarConta(s, { nome: novaFin.nome, tipo: novaFin.tipo, unidade: novaFin.unidade || undefined, donoId: novaFin.donoId || undefined, saldoInicialCents: parseBrl(novaFin.saldo || "0"), usuarioId: u.id })); out(r, "Conta criada."); if (r.ok) setNovaFin({ ...novaFin, nome: "", saldo: "" }); }}>Criar conta</button>
              </div>
            </Card>
            <Card title="Taxas da maquininha">
              <div className="space-y-3">
                <p className="text-xs text-slate-500">Débito e crédito à vista: a empresa absorve a taxa (vira despesa “taxas de cartão” quando o recebimento é confirmado). Crédito parcelado: a taxa é repassada ao aluno (acréscimo na maquininha).</p>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block"><span className={lbl}>Débito (%)</span><input className={inputCls} inputMode="decimal" placeholder="0,00" value={taxas.debito} onChange={(e) => setTaxas({ ...taxas, debito: e.target.value })} /></label>
                  <label className="block"><span className={lbl}>Crédito à vista (%)</span><input className={inputCls} inputMode="decimal" placeholder="0,00" value={taxas.vista} onChange={(e) => setTaxas({ ...taxas, vista: e.target.value })} /></label>
                </div>
                <div><span className={lbl}>Crédito parcelado (%) — repassado ao aluno</span>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{Object.keys(taxas.parc).map((n) => <label key={n} className="flex items-center gap-1.5 text-xs text-slate-600"><span className="w-7 shrink-0 font-medium">{n}x</span><input className={`${inputCls} !py-1.5`} inputMode="decimal" placeholder="—" value={taxas.parc[n]} onChange={(e) => setTaxas({ ...taxas, parc: { ...taxas.parc, [n]: e.target.value } })} /></label>)}</div>
                </div>
                <button className={btnCls} onClick={() => out(run((s) => definirTaxasCartao(s, { debitoBp: bpDe(taxas.debito), creditoVistaBp: bpDe(taxas.vista), parceladoBp: Object.fromEntries(Object.entries(taxas.parc).map(([n, v]) => [n, bpDe(v)])), usuarioId: u.id, hoje: HOJE })), "Taxas salvas.")}>Salvar taxas</button>
              </div>
            </Card>
          </div>
            </div>
          </details>
        )}
      </>)}
    </div>
  );
}
