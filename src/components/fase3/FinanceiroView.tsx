"use client";
import { gruposDespesa, nomeDaCategoria } from "@/domain/despesas";
import { Dinheiro } from "@/components/Dinheiro";
import { useState } from "react";
import { Badge, Card, Chips, Mais, Secao, Simulado, StatCard, PageHeader, Abas } from "@/components/ui";
import { CampoBusca, MaisResultados, useBusca } from "@/components/Busca";
import {
  NOME_SITUACAO, NOME_TIPO_CONTA, abertoPagar, abertoRecebivel, alterarConta, alterarContaPagar, alterarRecorrencia, cancelarContaPagar, criarConta, criarContaPagar, criarRecorrencia,
  definirTaxasCartao, estornar, fluxoCaixa, pagarConta, pagarRepasse, pendenteDe, renegociar, saldoConsolidado, saldoConta, situacaoParcela, statusPagar, transferir, vencimentosRecorrencia, type SituacaoParcela,
} from "@/domain/finance";
import { FORMAS } from "@/domain/wizard";
import type { Conta, FormaPagamento } from "@/domain/types";
import { HOJE } from "@/domain/relogio";
import { addDays, brl, parseBrl, toInput } from "@/lib/money";
import { unidadesLista } from "@/domain/cadastro";
import { Aviso, btn2Cls, btnCls, inputCls, useIrPara, useStore } from "@/components/fase2/store";
import { FluxoCaixaView } from "@/components/fase6/FluxoCaixaView";
import { FolhaView } from "@/components/fase6/FolhaView";
import { ReceberPanel, data, nomeAluno, nomeConta, useEscopoUnidade, useUsuarioAtual } from "./shared";

type Aba = "geral" | "fluxo" | "receber" | "pagar" | "folha" | "repasses" | "contas" | "extrato";
const ABAS: { id: Aba; label: string; icone: string }[] = [
  { id: "geral", label: "Visão geral", icone: "bar-chart" }, { id: "fluxo", label: "Fluxo de caixa", icone: "trending-up" }, { id: "receber", label: "A receber", icone: "wallet" }, { id: "pagar", label: "A pagar", icone: "receipt" },
  { id: "folha", label: "Salários e pagamentos", icone: "wallet" }, { id: "repasses", label: "Taxas a repassar", icone: "landmark" }, { id: "contas", label: "Contas e transferências", icone: "banknote" }, { id: "extrato", label: "Extrato", icone: "file-text" },
];
const PERIODOS = [{ id: "7", label: "7 dias" }, { id: "30", label: "30 dias" }, { id: "mes", label: "Este mês" }];
const SITUACOES: { id: "abertas" | SituacaoParcela | "parcial" | "todas"; label: string }[] = [{ id: "abertas", label: "Em aberto" }, { id: "a_vencer", label: "A vencer" }, { id: "vence_hoje", label: "Vence hoje" }, { id: "vencida", label: "Vencidas" }, { id: "parcial", label: "Parcialmente pagas" }, { id: "paga", label: "Pagas" }, { id: "renegociada", label: "Renegociadas" }, { id: "cancelada", label: "Canceladas" }, { id: "todas", label: "Todas" }];
const TOM_SIT = { a_vencer: "info", vence_hoje: "media", vencida: "alta", paga: "ok", renegociada: "baixa", cancelada: "baixa" } as const;
const FREQ = { semanal: "toda semana", mensal: "todo mês", anual: "todo ano" } as const;
const lbl = "mb-1 block text-xs font-medium text-slate-600";
const pctDe = (bp?: number) => (bp ? (bp / 100).toString().replace(".", ",") : "");
const bpDe = (txt: string) => Math.round((Number(txt.replace(",", ".")) || 0) * 100);
const STATUS_TOM = { previsto: "info", vencido: "alta", parcial: "media", pago: "ok", cancelado: "baixa" } as const;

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
  const [aba, setAba] = useState<Aba>(intencao === "financeiro:fluxo" ? "fluxo" : intencao === "financeiro:folha" ? "folha" : "geral");
  const [periodo, setPeriodo] = useState("mes");
  const [unidadeSel, setUnidade] = useState("");
  const esc = useEscopoUnidade(unidadeSel);
  const unidade = esc.efetiva;
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const out = (r: { ok: boolean; erro?: string }, t: string) => setMsg(r.ok ? { t, ok: true } : { t: (r as { erro: string }).erro, ok: false });

  const de = periodo === "mes" ? "2026-11-01" : addDays(HOJE, -Number(periodo));
  const f = fluxoCaixa(state, { de, ate: HOJE, hoje: HOJE, unidade: unidade || undefined });
  const maxBarra = Math.max(f.entradas, f.saidas, f.repassesPagos, 1);

  // ---- estado de painéis ----
  const [receber, setReceber] = useState<string | null>(null);
  const [reneg, setReneg] = useState<{ alunoId: string; entrada: string; parcelas: string; venc: string; acordo: boolean } | null>(null);
  const [pagarId, setPagarId] = useState<string | null>(null);
  const [pagarValor, setPagarValor] = useState("");
  const contasAtivas = state.fin.contas.filter((c) => c.ativa !== false);
  const primeiraBanco = contasAtivas.find((c) => c.tipo === "banco")?.id ?? contasAtivas.find((c) => c.tipo !== "cofre")?.id ?? "";
  const [pagarConta_, setPagarConta] = useState(primeiraBanco);
  const [novaConta, setNovaConta] = useState(false);
  const [nc, setNc] = useState({ fornecedor: "", categoria: "aluguel", unidade: unidadesLista(state)[0]?.id ?? "", descricao: "", vencimento: addDays(HOJE, 7), competencia: "", valor: "", forma: "" as FormaPagamento | "", contaPrevista: "", repetir: "" as "" | "semanal" | "mensal" | "anual", ate: "" });
  const [repasseConta, setRepasseConta] = useState(contasAtivas.filter((c) => c.tipo === "banco")[1]?.id ?? primeiraBanco);
  const [tr, setTr] = useState({ origem: contasAtivas[0]?.id ?? "", destino: contasAtivas[1]?.id ?? "", valor: "" });
  const [sitFiltro, setSitFiltro] = useState<(typeof SITUACOES)[number]["id"]>("abertas");
  const [editPagar, setEditPagar] = useState<{ id: string; valor: string; vencimento: string } | null>(null);
  const [editRec, setEditRec] = useState<{ id: string; valor: string; aPartirDe: string } | null>(null);
  const [novaFin, setNovaFin] = useState({ nome: "", tipo: "pix" as Conta["tipo"], unidade: "", donoId: "", saldo: "" });
  const tx = state.config.taxasCartao;
  const [taxas, setTaxas] = useState({ debito: pctDe(tx?.debitoBp), vista: pctDe(tx?.creditoVistaBp), parc: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [String(i + 2), pctDe(tx?.parceladoBp[String(i + 2)])])) as Record<string, string> });
  const [extFiltro, setExtFiltro] = useState("todos");
  const [estornoId, setEstornoId] = useState<string | null>(null);
  const [estornoJust, setEstornoJust] = useState("");

  const abertos = state.fin.recebiveis.filter((r) => abertoRecebivel(r) > 0 && (!unidade || r.unidade === unidade));
  const vencidos = abertos.filter((r) => r.vencimento < HOJE);
  const alunoDe = (id: string) => state.alunos.find((a) => a.id === id);
  const listaReceber = state.fin.recebiveis.filter((r) => (!unidade || r.unidade === unidade) && (() => {
    const s = situacaoParcela(r, HOJE);
    return sitFiltro === "todas" ? true : sitFiltro === "abertas" ? abertoRecebivel(r) > 0 : sitFiltro === "parcial" ? s.parcial && abertoRecebivel(r) > 0 : s.situacao === sitFiltro;
  })()).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const bReceber = useBusca(listaReceber, (r) => { const a = alunoDe(r.alunoId); return [a?.nome, a?.cpf, a?.codigo]; });
  const repassesLista = state.fin.repasses.filter((p) => !unidade || p.unidade === unidade);
  const bRepasse = useBusca(repassesLista, (p) => { const a = alunoDe(state.vendas.find((x) => x.id === p.vendaId)?.alunoId ?? ""); return [a?.nome, a?.cpf, a?.codigo, p.vendaId]; });
  const alunosVencidos = [...new Set(vencidos.map((r) => r.alunoId))];
  const pagarLista = state.fin.contasPagar.filter((c) => !c.cancelada && (!unidade || c.unidade === unidade)).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const contasPagamento = contasAtivas.filter((c) => c.tipo !== "cofre");
  const recorrencias = (state.fin.recorrencias ?? []).filter((x) => !unidade || x.unidade === unidade);
  const cadastrarConta = () => {
    const comum = { fornecedor: nc.fornecedor, categoria: nc.categoria, unidade: nc.unidade, descricao: nc.descricao, valorCents: parseBrl(nc.valor), ...(nc.forma ? { formaPrevista: nc.forma } : {}), ...(nc.contaPrevista ? { contaPrevistaId: nc.contaPrevista } : {}) };
    const r = nc.repetir
      ? run((s) => criarRecorrencia(s, { ...comum, frequencia: nc.repetir as "semanal" | "mensal" | "anual", inicio: nc.vencimento, ...(nc.ate ? { fim: nc.ate } : {}), responsavelId: u.id, usuarioId: u.id, hoje: HOJE }))
      : run((s) => criarContaPagar(s, { ...comum, vencimento: nc.vencimento, competencia: nc.competencia || undefined, recorrente: false, responsavelId: u.id }));
    out(r, nc.repetir ? `Despesa recorrente criada: as contas ${FREQ[nc.repetir]} já foram geradas para os próximos 60 dias.` : "Conta cadastrada.");
    if (r.ok) { setNovaConta(false); setNc({ ...nc, fornecedor: "", descricao: "", valor: "", competencia: "", repetir: "", ate: "" }); }
  };

  const renegociarAluno = () => {
    if (!reneg) return;
    const ids = vencidos.filter((r) => r.alunoId === reneg.alunoId).map((r) => r.id);
    const r = run((s) => renegociar(s, { recebiveisIds: ids, entradaCents: parseBrl(reneg.entrada), entradaMeio: "dinheiro", parcelas: Number(reneg.parcelas), primeiroVencimento: addDays(HOJE, Number(reneg.venc)), meio: "promissoria", acordoFormalizado: reneg.acordo, usuarioId: u.id, hoje: HOJE }));
    out(r, "Renegociado: as parcelas antigas foram substituídas e os pagamentos já feitos foram mantidos.");
    if (r.ok) setReneg(null);
  };

  return (
    <div className="space-y-4">
      <PageHeader titulo="Financeiro e caixa" />
      <Simulado>Indicadores financeiros — não são lucro contábil. A classificação de despesas, tributos e repasses depende do contador (decisão pendente).</Simulado>
      <Abas label="Seção" value={aba} onChange={setAba} options={ABAS.filter((a) => (a.id !== "fluxo" || u.pode("fluxo_caixa")) && (a.id !== "folha" || u.pode("folha")))} />
      {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}

      {aba === "geral" && (<>
        <div className="space-y-2">
          <Chips small label="Período" value={periodo} onChange={setPeriodo} options={PERIODOS} />
          <Chips small label="Unidade" value={unidade} onChange={setUnidade} options={esc.opcoes} />
        </div>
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
              {[["Caixas físicos", f.caixas], ["Cofre", f.cofre], ["Bancos", f.bancos]].map(([r, v]) => <div key={r as string} className="flex justify-between"><span>{r}</span><strong>{brl(v as number)}</strong></div>)}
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
        {u.pode("fluxo_caixa") && <p className="text-sm text-slate-600">Projeção dos próximos dias, com cenários e alerta de saldo negativo: <button className="font-semibold text-orange-700 underline-offset-2 hover:underline" onClick={() => setAba("fluxo")}>abrir o Fluxo de caixa</button>.</p>}
      </>)}

      {aba === "fluxo" && u.pode("fluxo_caixa") && <FluxoCaixaView />}

      {aba === "receber" && (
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
                  <div className="mt-1"><button className="text-xs font-medium text-orange-700 underline" onClick={() => setReneg({ alunoId: r.alunoId, entrada: "", parcelas: "3", venc: "30", acordo: false })}>Renegociar dívida de {nomeAluno(state, r.alunoId)}</button></div>
                )}
                {reneg?.alunoId === r.alunoId && r.vencimento < HOJE && vencidos.find((x) => x.alunoId === r.alunoId)?.id === r.id && (
                  <div className="mt-2 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <p className="text-sm">Saldo vencido a renegociar: <strong>{brl(vencidos.filter((x) => x.alunoId === r.alunoId).reduce((a, x) => a + abertoRecebivel(x), 0))}</strong></p>
                    <Secao titulo="Entrada do acordo">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Chips small label="Entrada" value={null} onChange={(v) => setReneg({ ...reneg, entrada: toInput(Math.round((vencidos.filter((x) => x.alunoId === r.alunoId).reduce((a, x) => a + abertoRecebivel(x), 0) * Number(v)) / 100)) })} options={[{ id: "10", label: "10%" }, { id: "20", label: "20%" }, { id: "30", label: "30%" }]} />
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
      )}

      {aba === "pagar" && (<>
        <div className="flex justify-end"><button className={btnCls} onClick={() => setNovaConta(!novaConta)}>{novaConta ? "Fechar" : "+ Nova conta a pagar"}</button></div>
        {novaConta && (
          <Card title="Nova conta a pagar">
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block"><span className={lbl}>Fornecedor *</span><input className={inputCls} maxLength={60} value={nc.fornecedor} onChange={(e) => setNc({ ...nc, fornecedor: e.target.value })} /></label>
                <label className="block"><span className={lbl}>Descrição *</span><input className={inputCls} maxLength={80} value={nc.descricao} onChange={(e) => setNc({ ...nc, descricao: e.target.value })} /></label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block"><span className={lbl}>Categoria *</span><select className={inputCls} value={nc.categoria} onChange={(e) => setNc({ ...nc, categoria: e.target.value })}>{gruposDespesa(state).map((g) => <optgroup key={g.id} label={g.nome}>{g.categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</optgroup>)}</select></label>
                <label className="block"><span className={lbl}>Unidade / centro de custo *</span><select className={inputCls} value={nc.unidade} onChange={(e) => setNc({ ...nc, unidade: e.target.value })}>{UNIDADES.slice(1).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}<option value="Empresa">Empresa (geral)</option></select></label>
                <label className="block"><span className={lbl}>Valor (R$) *</span><Dinheiro className={inputCls} inputMode="decimal" placeholder="0,00" value={nc.valor} onChange={(e) => setNc({ ...nc, valor: e.target.value })} /></label>
                <label className="block"><span className={lbl}>{nc.repetir ? "Primeiro vencimento *" : "Vencimento *"}</span><input type="date" className={inputCls} value={nc.vencimento} onChange={(e) => setNc({ ...nc, vencimento: e.target.value })} /></label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {!nc.repetir && <label className="block"><span className={lbl}>Competência (mês da despesa)</span><input type="month" className={inputCls} value={nc.competencia || nc.vencimento.slice(0, 7)} onChange={(e) => setNc({ ...nc, competencia: e.target.value })} /></label>}
                <label className="block"><span className={lbl}>Forma prevista</span><select className={inputCls} value={nc.forma} onChange={(e) => setNc({ ...nc, forma: e.target.value as FormaPagamento | "" })}><option value="">—</option>{FORMAS.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
                <label className="block"><span className={lbl}>Conta prevista</span><select className={inputCls} value={nc.contaPrevista} onChange={(e) => setNc({ ...nc, contaPrevista: e.target.value })}><option value="">—</option>{contasPagamento.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
                <label className="block"><span className={lbl}>Repetir</span><select className={inputCls} value={nc.repetir} onChange={(e) => setNc({ ...nc, repetir: e.target.value as typeof nc.repetir })}><option value="">Não repetir</option><option value="mensal">Todo mês</option><option value="semanal">Toda semana</option><option value="anual">Todo ano</option></select></label>
                {nc.repetir && <label className="block"><span className={lbl}>Repetir até (opcional)</span><input type="date" className={inputCls} value={nc.ate} min={nc.vencimento} onChange={(e) => setNc({ ...nc, ate: e.target.value })} /></label>}
              </div>
              {nc.repetir && <p className="text-xs text-slate-500">O sistema gera as contas {FREQ[nc.repetir]} com 60 dias de antecedência, sem duplicar. Próximas: {vencimentosRecorrencia({ id: "", descricao: "", fornecedor: "", categoria: "", unidade: "", valorCents: 0, frequencia: nc.repetir, inicio: nc.vencimento, ...(nc.ate ? { fim: nc.ate } : {}), ativa: true, responsavelId: "" }, addDays(nc.vencimento, nc.repetir === "anual" ? 800 : nc.repetir === "mensal" ? 100 : 25)).slice(0, 4).map(data).join(", ")}…</p>}
              <button className={btnCls} onClick={cadastrarConta}>{nc.repetir ? "Criar despesa recorrente" : "Cadastrar"}</button>
            </div>
          </Card>
        )}
        {recorrencias.length > 0 && (
          <Card title={`Despesas recorrentes (${recorrencias.filter((x) => x.ativa).length} ativas)`}>
            <ul className="divide-y divide-slate-100">
              {recorrencias.map((x) => {
                const prox = state.fin.contasPagar.filter((c) => c.recorrenciaId === x.id && !c.cancelada && c.pagoCents < c.valorCents).sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
                return (
                  <li key={x.id} className="space-y-2 py-2.5 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span><strong>{x.descricao}</strong> <span className="text-xs text-slate-500">{x.fornecedor} · {nomeDaCategoria(state, x.categoria)} · {FREQ[x.frequencia]}{x.fim ? ` até ${data(x.fim)}` : ""}{prox ? ` · próxima ${data(prox.vencimento)}` : ""}</span></span>
                      <span className="flex items-center gap-2"><strong>{brl(x.valorCents)}</strong>{x.ativa ? <Badge tom="ok">ativa</Badge> : <Badge tom="baixa">encerrada</Badge>}{x.ativa && u.gerencia && <button className={`${btn2Cls} !py-1`} onClick={() => setEditRec(editRec?.id === x.id ? null : { id: x.id, valor: toInput(x.valorCents), aPartirDe: HOJE })}>Alterar série</button>}</span>
                    </div>
                    {editRec?.id === x.id && (
                      <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <label className="block"><span className={lbl}>Novo valor</span><Dinheiro className={`${inputCls} !w-32`} inputMode="decimal" value={editRec.valor} onChange={(e) => setEditRec({ ...editRec, valor: e.target.value })} /></label>
                        <label className="block"><span className={lbl}>A partir de</span><input type="date" className={`${inputCls} !w-40`} value={editRec.aPartirDe} onChange={(e) => setEditRec({ ...editRec, aPartirDe: e.target.value })} /></label>
                        <button className={btnCls} onClick={() => { const r = run((s) => alterarRecorrencia(s, x.id, { valorCents: parseBrl(editRec.valor), aPartirDe: editRec.aPartirDe, usuarioId: u.id, hoje: HOJE })); out(r, "Série alterada: as próximas contas em aberto já mudaram."); if (r.ok) setEditRec(null); }}>Aplicar às próximas</button>
                        <button className={btn2Cls} onClick={() => { const r = run((s) => alterarRecorrencia(s, x.id, { ativa: false, aPartirDe: editRec.aPartirDe, usuarioId: u.id, hoje: HOJE })); out(r, "Série encerrada: as próximas contas em aberto foram canceladas."); if (r.ok) setEditRec(null); }}>Encerrar a série</button>
                        <p className="w-full text-[11px] text-slate-500">Contas já pagas e as de antes da data não mudam. Para mudar só uma conta, use “Alterar” nela.</p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
        <Card title={`Contas a pagar (${pagarLista.length})`}>
          <ul className="divide-y divide-slate-100">
            {pagarLista.map((c) => {
              const st = statusPagar(c, HOJE);
              return (
                <li key={c.id} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div><p className="text-sm font-medium">{c.fornecedor} <span className="text-xs font-normal text-slate-500">{c.descricao} · {c.unidade.replace("Unidade ", "")}</span></p><p className="text-xs text-slate-500">vence {data(c.vencimento)} · {nomeDaCategoria(state, c.categoria)} · competência {c.competencia.split("-").reverse().join("/")}{c.recorrenciaId || c.recorrente ? " · recorrente" : ""}{c.formaPrevista ? ` · previsto: ${FORMAS.find((x) => x.id === c.formaPrevista)?.nome ?? c.formaPrevista}${c.contaPrevistaId ? ` (${nomeConta(state, c.contaPrevistaId)})` : ""}` : ""}{c.pagoCents > 0 && c.pagoCents < c.valorCents ? ` · pago ${brl(c.pagoCents)} de ${brl(c.valorCents)}` : ""}</p></div>
                    <div className="flex items-center gap-2"><Badge tom={STATUS_TOM[st]}>{st}</Badge><strong>{brl(abertoPagar(c) || c.valorCents)}</strong>{st !== "pago" && u.pode("pagar_contas") && <button className={btn2Cls} onClick={() => { setPagarId(pagarId === c.id ? null : c.id); setPagarValor(toInput(abertoPagar(c))); setPagarConta(c.contaPrevistaId ?? pagarConta_); }}>Pagar</button>}{st !== "pago" && u.gerencia && <button className={btn2Cls} onClick={() => setEditPagar(editPagar?.id === c.id ? null : { id: c.id, valor: toInput(c.valorCents), vencimento: c.vencimento })}>Alterar</button>}</div>
                  </div>
                  {editPagar?.id === c.id && (
                    <div className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <label className="block"><span className={lbl}>Valor</span><Dinheiro className={`${inputCls} !w-32`} inputMode="decimal" value={editPagar.valor} onChange={(e) => setEditPagar({ ...editPagar, valor: e.target.value })} /></label>
                      <label className="block"><span className={lbl}>Vencimento</span><input type="date" className={`${inputCls} !w-40`} value={editPagar.vencimento} onChange={(e) => setEditPagar({ ...editPagar, vencimento: e.target.value })} /></label>
                      <button className={btnCls} onClick={() => { const r = run((s) => alterarContaPagar(s, c.id, { valorCents: parseBrl(editPagar.valor), vencimento: editPagar.vencimento, usuarioId: u.id })); out(r, c.recorrenciaId ? "Só esta conta foi alterada (a série continua igual)." : "Conta alterada."); if (r.ok) setEditPagar(null); }}>Salvar</button>
                      {c.recorrenciaId && <p className="w-full text-[11px] text-slate-500">Muda só esta ocorrência. Para mudar as próximas, use “Alterar série” em Despesas recorrentes.</p>}
                    </div>
                  )}
                  {pagarId === c.id && (
                    <div className="mt-2 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <div className="flex flex-wrap items-center gap-1.5"><Chips small label="Valor" value={parseBrl(pagarValor) === abertoPagar(c) ? "t" : null} onChange={() => setPagarValor(toInput(abertoPagar(c)))} options={[{ id: "t", label: `Total ${brl(abertoPagar(c))}` }]} /><Dinheiro className={`${inputCls} !w-28`} aria-label="Valor a pagar" placeholder="R$ parcial" value={pagarValor} onChange={(e) => setPagarValor(e.target.value)} /></div>
                      <p className="text-xs text-slate-500">Pagar com qual conta? (saldo)</p>
                      <Chips small label="Conta" value={pagarConta_} onChange={setPagarConta} options={contasPagamento.map((x) => ({ id: x.id, label: `${x.nome.replace("Banco — ", "")} · ${brl(saldoConta(state, x.id))}` }))} />
                      <div className="flex gap-2"><button className={btnCls} onClick={() => { const r = run((s) => pagarConta(s, { contaPagarId: c.id, valorCents: parseBrl(pagarValor), contaId: pagarConta_, hoje: HOJE, usuarioId: u.id })); out(r, "Pagamento registrado."); if (r.ok) setPagarId(null); }}>Confirmar pagamento</button>{c.pagoCents === 0 && <button className={btn2Cls} onClick={() => out(run((s) => cancelarContaPagar(s, c.id, u.id)), "Conta cancelada.")}>Cancelar conta</button>}</div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      </>)}

      {aba === "folha" && <FolhaView />}

      {aba === "repasses" && (
        <Card title="Taxas estaduais a repassar (valores de terceiros)">
          <p className="mb-2 text-xs text-slate-500">Pagar a taxa baixa a obrigação — não é despesa da autoescola. Só é possível pagar o que o aluno já pagou (confirmado).</p>
          <Chips small label="Pagar com" value={repasseConta} onChange={setRepasseConta} options={contasPagamento.map((x) => ({ id: x.id, label: x.nome.replace("Banco — ", "") }))} />
          <div className="mt-3"><CampoBusca b={bRepasse} placeholder="Nome, CPF ou ID do aluno" /></div>
          <ul className="mt-3 divide-y divide-slate-100">
            {bRepasse.visiveis.map((p) => {
              const v = state.vendas.find((x) => x.id === p.vendaId)!;
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div><p className="text-sm font-medium">{nomeAluno(state, v.alunoId)} <span className="text-xs font-normal text-slate-500">venda {p.vendaId}</span></p>{p.pago && <p className="text-xs text-slate-500">pago com {nomeConta(state, p.contaPagamentoId)}</p>}</div>
                  <div className="flex items-center gap-2"><strong>{brl(p.valorCents)}</strong>{p.pago ? <Badge tom="ok">pago</Badge> : !u.pode("pagar_contas") ? <Badge tom="media">pendente</Badge> : <button className={btnCls} onClick={() => out(run((s) => pagarRepasse(s, { repasseId: p.id, contaId: repasseConta, hoje: HOJE, usuarioId: u.id })), "Taxa repassada ao Detran; obrigação baixada.")}>Pagar taxa</button>}</div>
                </li>
              );
            })}
          </ul>
          <MaisResultados b={bRepasse} />
        </Card>
      )}

      {aba === "contas" && (<>
        <Card title="Contas financeiras">
          <ul className="divide-y divide-slate-100">
            {state.fin.contas.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span><strong className={c.ativa === false ? "text-slate-400" : ""}>{c.nome}</strong> <span className="text-xs text-slate-500">{NOME_TIPO_CONTA[c.tipo]}{c.unidade ? ` · ${c.unidade.replace("Unidade ", "")}` : ""}{c.donoId ? ` · ${state.funcionarios.find((f) => f.id === c.donoId)?.nome.split(" ")[0] ?? ""}` : ""}</span></span>
                <span className="flex items-center gap-2"><strong className="tabular-nums">{brl(saldoConta(state, c.id))}</strong>{c.ativa === false && <Badge tom="baixa">inativa</Badge>}{u.gerencia && <button className={`${btn2Cls} !py-1`} onClick={() => out(run((s) => alterarConta(s, c.id, { ativa: c.ativa === false, usuarioId: u.id })), c.ativa === false ? "Conta reativada." : "Conta desativada (o histórico continua).")}>{c.ativa === false ? "Reativar" : "Desativar"}</button>}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm">Total consolidado: <strong>{brl(saldoConsolidado(state))}</strong> <span className="text-xs text-slate-500">(transferências não mudam este total; o saldo vem só das movimentações)</span></p>
        </Card>
        {u.gerencia && (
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
        )}
        {u.pode("pagar_contas") && (        <Card title="Transferir entre contas">
          <div className="space-y-4">
            <Secao titulo="De"><Chips small label="Origem" value={tr.origem} onChange={(v) => setTr({ ...tr, origem: v })} options={contasAtivas.map((c) => ({ id: c.id, label: c.nome.replace("Banco — ", "").replace("Caixa — ", "Cx ") }))} /></Secao>
            <Secao titulo="Para"><Chips small label="Destino" value={tr.destino} onChange={(v) => setTr({ ...tr, destino: v })} options={contasAtivas.map((c) => ({ id: c.id, label: c.nome.replace("Banco — ", "").replace("Caixa — ", "Cx ") }))} /></Secao>
            <div className="flex flex-wrap items-center gap-2"><Dinheiro className={`${inputCls} !w-32`} aria-label="Valor da transferência" placeholder="R$" value={tr.valor} onChange={(e) => setTr({ ...tr, valor: e.target.value })} /><button className={btnCls} onClick={() => { const r = run((s) => transferir(s, { origemId: tr.origem, destinoId: tr.destino, valorCents: parseBrl(tr.valor), hoje: HOJE, usuarioId: u.id })); out(r, "Transferência registrada (não é receita nem despesa)."); if (r.ok) setTr({ ...tr, valor: "" }); }}>Transferir</button></div>
          </div>
        </Card>)}
      </>)}

      {aba === "extrato" && (
        <Card title="Extrato" action={<Chips small label="Tipo" value={extFiltro} onChange={setExtFiltro} options={[{ id: "todos", label: "Tudo" }, { id: "entrada", label: "Entradas" }, { id: "saida", label: "Saídas" }, { id: "transferencia", label: "Transferências" }, { id: "estorno", label: "Estornos" }]} />}>
          <ul className="divide-y divide-slate-100">
            {[...state.fin.movimentos].reverse().filter((m) => extFiltro === "todos" || m.tipo === extFiltro).slice(0, 40).map((m) => {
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
          <div className="mt-2"><Mais resumo="Sobre o extrato"><p className="text-xs">Mostra só lançamentos efetivos e pendentes de conferência. Contas a pagar e parcelas a receber ficam nas outras seções.</p></Mais></div>
        </Card>
      )}
    </div>
  );
}
