"use client";
import { useState } from "react";
import { Dinheiro } from "@/components/Dinheiro";
import { Badge, Card, Chips, Mais } from "@/components/ui";
import { btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { Baixa, FolhaView } from "@/components/fase6/FolhaView";
import { nomeDoMes } from "@/components/dash/QuadroMeta";
import { unidadesLista } from "@/domain/cadastro";
import { gruposDespesa, nomeDaCategoria } from "@/domain/despesas";
import {
  abertoPagar, alterarContaPagar, alterarRecorrencia, cancelarContaPagar, criarContaPagar, criarRecorrencia,
  pagarConta, pagarRepasse, saldoConta, statusPagar, vencimentosRecorrencia,
} from "@/domain/finance";
import { folhaDoMes, type LinhaFolha } from "@/domain/folha";
import { HOJE } from "@/domain/relogio";
import type { ContaPagar, FormaPagamento, State } from "@/domain/types";
import { FORMAS } from "@/domain/wizard";
import { addDays, brl, parseBrl, toInput } from "@/lib/money";
import { data, nomeAluno, nomeConta, useUsuarioAtual } from "./shared";

export type TipoPagar = "tudo" | "contas" | "salarios" | "taxas";
const FREQ = { semanal: "toda semana", mensal: "todo mês", anual: "todo ano" } as const;
const lbl = "mb-1 block text-xs font-medium text-slate-600";
const STATUS_TOM = { previsto: "info", vencido: "alta", parcial: "media", pago: "ok", cancelado: "baixa" } as const;
const mesAnterior = (mes: string) => new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);

/** Salários ainda não pagos do mês passado e deste mês (o sistema não tem dia de pagamento cadastrado, então não inventa vencimento). */
export function salariosEmAberto(s: State, unidade?: string): (LinhaFolha & { mes: string })[] {
  const atual = HOJE.slice(0, 7);
  return [mesAnterior(atual), atual].flatMap((mes) => folhaDoMes(s, { mes, unidade }).filter((l) => !l.pago && l.totalCents > 0).map((l) => ({ ...l, mes })));
}

type Item =
  | { tipo: "contas"; chave: string; ordem: string; valor: number; conta: ContaPagar }
  | { tipo: "salarios"; chave: string; ordem: string; valor: number; linha: LinhaFolha & { mes: string } }
  | { tipo: "taxas"; chave: string; ordem: string; valor: number; repasseId: string; vendaId: string };

/** Tudo o que a empresa tem para pagar numa lista só: contas, despesas fixas, salários e taxas do Detran. */
export function APagar({ unidade, filtroInicial = "tudo", onMsg }: { unidade?: string; filtroInicial?: TipoPagar; onMsg: (t: string, ok: boolean) => void }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const out = (r: { ok: boolean; erro?: string }, t: string) => onMsg(r.ok ? t : (r as { erro: string }).erro, r.ok);
  const contasAtivas = state.fin.contas.filter((c) => c.ativa !== false);
  const contasPagamento = contasAtivas.filter((c) => c.tipo !== "cofre");
  const primeiraBanco = contasAtivas.find((c) => c.tipo === "banco")?.id ?? contasPagamento[0]?.id ?? "";
  const [filtro, setFiltro] = useState<TipoPagar>(filtroInicial);
  const [quantos, setQuantos] = useState(8);
  const [aberto, setAberto] = useState<string | null>(null);
  const [pagarValor, setPagarValor] = useState("");
  const [contaPg, setContaPg] = useState("");
  const contaEscolhida = contasPagamento.find((c) => c.id === contaPg)?.id ?? primeiraBanco;
  const [editPagar, setEditPagar] = useState<{ id: string; valor: string; vencimento: string } | null>(null);
  const [editRec, setEditRec] = useState<{ id: string; valor: string; aPartirDe: string } | null>(null);
  const [novaConta, setNovaConta] = useState(false);
  const unidades = unidadesLista(state);
  const [nc, setNc] = useState({ fornecedor: "", categoria: "aluguel", unidade: unidades[0]?.id ?? "", descricao: "", vencimento: addDays(HOJE, 7), competencia: "", valor: "", forma: "" as FormaPagamento | "", contaPrevista: "", repetir: "" as "" | "semanal" | "mensal" | "anual", ate: "" });

  const contas = state.fin.contasPagar.filter((c) => !c.cancelada && (!unidade || c.unidade === unidade));
  const recorrencias = (state.fin.recorrencias ?? []).filter((x) => !unidade || x.unidade === unidade);
  const alunoDaVenda = (vendaId: string) => state.vendas.find((v) => v.id === vendaId)?.alunoId ?? "";
  const repasses = state.fin.repasses.filter((p) => !unidade || p.unidade === unidade);

  const itens: Item[] = [
    ...contas.filter((c) => statusPagar(c, HOJE) !== "pago").map((c): Item => ({ tipo: "contas", chave: c.id, ordem: c.vencimento, valor: abertoPagar(c), conta: c })),
    ...(u.pode("folha") ? salariosEmAberto(state, unidade).map((l): Item => ({ tipo: "salarios", chave: `sal-${l.funcionarioId}-${l.mes}`, ordem: `${l.mes}-31`, valor: l.totalCents, linha: l })) : []),
    ...repasses.filter((p) => !p.pago).map((p): Item => ({ tipo: "taxas", chave: p.id, ordem: "9999-99-99", valor: p.valorCents, repasseId: p.id, vendaId: p.vendaId })),
  ].sort((a, b) => a.ordem.localeCompare(b.ordem));
  const TIPOS: { id: TipoPagar; label: string }[] = [{ id: "tudo", label: "Tudo" }, { id: "contas", label: "Contas" }, ...(u.pode("folha") ? [{ id: "salarios" as const, label: "Salários" }] : []), { id: "taxas", label: "Taxas Detran" }];
  const doFiltro = itens.filter((i) => filtro === "tudo" || i.tipo === filtro);
  const visiveis = doFiltro.slice(0, quantos);
  const total = doFiltro.reduce((a, i) => a + i.valor, 0);
  const vencidas = doFiltro.filter((i) => i.tipo === "contas" && i.conta.vencimento < HOJE).length;
  const pagas = contas.filter((c) => statusPagar(c, HOJE) === "pago");
  const taxasPagas = repasses.filter((p) => p.pago);

  const cadastrarConta = () => {
    const comum = { fornecedor: nc.fornecedor, categoria: nc.categoria, unidade: nc.unidade, descricao: nc.descricao, valorCents: parseBrl(nc.valor), ...(nc.forma ? { formaPrevista: nc.forma } : {}), ...(nc.contaPrevista ? { contaPrevistaId: nc.contaPrevista } : {}) };
    const r = nc.repetir
      ? run((s) => criarRecorrencia(s, { ...comum, frequencia: nc.repetir as "semanal" | "mensal" | "anual", inicio: nc.vencimento, ...(nc.ate ? { fim: nc.ate } : {}), responsavelId: u.id, usuarioId: u.id, hoje: HOJE }))
      : run((s) => criarContaPagar(s, { ...comum, vencimento: nc.vencimento, competencia: nc.competencia || undefined, recorrente: false, responsavelId: u.id, lancadoPorId: u.id }));
    out(r, nc.repetir ? `Despesa recorrente criada: as contas ${FREQ[nc.repetir]} já foram geradas para os próximos 60 dias.` : "Conta cadastrada.");
    if (r.ok) { setNovaConta(false); setNc({ ...nc, fornecedor: "", descricao: "", valor: "", competencia: "", repetir: "", ate: "" }); }
  };

  const seletorConta = (
    <label className="block"><span className={lbl}>Sai de qual conta?</span><select className={`${inputCls} !w-64`} value={contaEscolhida} onChange={(e) => setContaPg(e.target.value)}>{contasPagamento.map((x) => <option key={x.id} value={x.id}>{x.nome} ({brl(saldoConta(state, x.id))})</option>)}</select></label>
  );

  const linha = (i: Item) => {
    const expandido = aberto === i.chave;
    if (i.tipo === "contas") {
      const c = i.conta, st = statusPagar(c, HOJE);
      return (
        <li key={i.chave} className="py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0"><p className="text-sm font-medium">{c.fornecedor} <span className="text-xs font-normal text-slate-500">{c.descricao} · {c.unidade.replace("Unidade ", "")}</span></p><p className="text-xs text-slate-500">vence {data(c.vencimento)} · {nomeDaCategoria(state, c.categoria)} · competência {c.competencia.split("-").reverse().join("/")}{c.recorrenciaId || c.recorrente ? " · recorrente" : ""}{c.formaPrevista ? ` · previsto: ${FORMAS.find((x) => x.id === c.formaPrevista)?.nome ?? c.formaPrevista}${c.contaPrevistaId ? ` (${nomeConta(state, c.contaPrevistaId)})` : ""}` : ""}{c.pagoCents > 0 && c.pagoCents < c.valorCents ? ` · pago ${brl(c.pagoCents)} de ${brl(c.valorCents)}` : ""}</p></div>
            <div className="flex items-center gap-2"><Badge tom={STATUS_TOM[st]}>{st}</Badge><strong className="tabular-nums">{brl(i.valor)}</strong>{u.pode("pagar_contas") && <button type="button" className={btnCls} aria-expanded={expandido} onClick={() => { setAberto(expandido ? null : i.chave); setPagarValor(toInput(abertoPagar(c))); setContaPg(c.contaPrevistaId ?? contaPg); }}>Pagar</button>}{u.gerencia && <button type="button" className={btn2Cls} onClick={() => setEditPagar(editPagar?.id === c.id ? null : { id: c.id, valor: toInput(c.valorCents), vencimento: c.vencimento })}>Alterar</button>}</div>
          </div>
          {editPagar?.id === c.id && (
            <div className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <label className="block"><span className={lbl}>Valor</span><Dinheiro className={`${inputCls} !w-32`} value={editPagar.valor} onChange={(e) => setEditPagar({ ...editPagar, valor: e.target.value })} /></label>
              <label className="block"><span className={lbl}>Vencimento</span><input type="date" className={`${inputCls} !w-40`} min={u.pode("retroativo") ? undefined : HOJE} value={editPagar.vencimento} onChange={(e) => setEditPagar({ ...editPagar, vencimento: e.target.value })} /></label>
              <button type="button" className={btnCls} onClick={() => { const r = run((s) => alterarContaPagar(s, c.id, { valorCents: parseBrl(editPagar.valor), vencimento: editPagar.vencimento, usuarioId: u.id })); out(r, c.recorrenciaId ? "Só esta conta foi alterada (a série continua igual)." : "Conta alterada."); if (r.ok) setEditPagar(null); }}>Salvar</button>
              {c.recorrenciaId && <p className="w-full text-[11px] text-slate-500">Muda só esta ocorrência. Para mudar as próximas, use “Alterar série” em Despesas recorrentes.</p>}
            </div>
          )}
          {expandido && (
            <div className="mt-2 space-y-3 rounded-lg border border-orange-200 bg-orange-50/50 p-3">
              <div className="flex flex-wrap items-end gap-3">
                <label className="block"><span className={lbl}>Quanto vai pagar?</span><Dinheiro className={`${inputCls} !w-32`} aria-label="Valor a pagar" value={pagarValor} onChange={(e) => setPagarValor(e.target.value)} /></label>
                {seletorConta}
              </div>
              <div className="flex flex-wrap gap-2"><button type="button" className={btnCls} onClick={() => { const r = run((s) => pagarConta(s, { contaPagarId: c.id, valorCents: parseBrl(pagarValor), contaId: contaEscolhida, hoje: HOJE, usuarioId: u.id })); out(r, "Pagamento registrado."); if (r.ok) setAberto(null); }}>Confirmar pagamento</button>{c.pagoCents === 0 && <button type="button" className={btn2Cls} onClick={() => out(run((s) => cancelarContaPagar(s, c.id, u.id)), "Conta cancelada.")}>Cancelar conta</button>}</div>
            </div>
          )}
        </li>
      );
    }
    if (i.tipo === "salarios") {
      const l = i.linha;
      return (
        <li key={i.chave} className="py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0"><p className="text-sm font-medium">{l.nome} <span className="text-xs font-normal text-slate-500">pagamento de {nomeDoMes(l.mes)} · {l.unidade.replace("Unidade ", "")}</span></p><p className="text-xs text-slate-500">salário {brl(l.baseCents)} · comissão {brl(l.comissaoCents)} · prêmio {brl(l.premioCents)}</p></div>
            <div className="flex items-center gap-2"><Badge tom="info">salário</Badge><strong className="tabular-nums">{brl(i.valor)}</strong><button type="button" className={btnCls} aria-expanded={expandido} onClick={() => setAberto(expandido ? null : i.chave)}>Dar baixa</button></div>
          </div>
          {expandido && <div className="mt-2"><Baixa l={l} mes={l.mes} contaPadrao={contaPg} onContaPadrao={setContaPg} onFeito={(t, ok) => { onMsg(t, ok); if (ok) setAberto(null); }} /></div>}
        </li>
      );
    }
    return (
      <li key={i.chave} className="py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0"><p className="text-sm font-medium">{nomeAluno(state, alunoDaVenda(i.vendaId))} <span className="text-xs font-normal text-slate-500">taxa do Detran · venda {i.vendaId}</span></p><p className="text-xs text-slate-500">dinheiro de terceiro, sem vencimento cadastrado</p></div>
          <div className="flex items-center gap-2"><Badge tom="media">repasse</Badge><strong className="tabular-nums">{brl(i.valor)}</strong>{u.pode("pagar_contas") && <button type="button" className={btnCls} aria-expanded={expandido} onClick={() => setAberto(expandido ? null : i.chave)}>Pagar taxa</button>}</div>
        </div>
        {expandido && (
          <div className="mt-2 flex flex-wrap items-end gap-3 rounded-lg border border-orange-200 bg-orange-50/50 p-3">
            {seletorConta}
            <button type="button" className={btnCls} onClick={() => { const r = run((s) => pagarRepasse(s, { repasseId: i.repasseId, contaId: contaEscolhida, hoje: HOJE, usuarioId: u.id })); out(r, "Taxa repassada ao Detran; obrigação baixada."); if (r.ok) setAberto(null); }}>Confirmar repasse</button>
            <p className="w-full text-xs text-slate-500">Só é possível pagar o que o aluno já pagou (confirmado). Não é despesa da autoescola.</p>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Chips small label="Mostrar" value={filtro} onChange={(v) => { setFiltro(v); setQuantos(8); setAberto(null); }} options={TIPOS} />
        <button type="button" className={btnCls} aria-expanded={novaConta} onClick={() => setNovaConta(!novaConta)}>{novaConta ? "Fechar" : "+ Nova conta a pagar"}</button>
      </div>

      {novaConta && (
        <Card title="Nova conta a pagar">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block"><span className={lbl}>Fornecedor *</span><input className={inputCls} maxLength={60} value={nc.fornecedor} onChange={(e) => setNc({ ...nc, fornecedor: e.target.value })} /></label>
              <label className="block"><span className={lbl}>Descrição *</span><input className={inputCls} maxLength={80} value={nc.descricao} onChange={(e) => setNc({ ...nc, descricao: e.target.value })} /></label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block"><span className={lbl}>Categoria *</span><select className={inputCls} value={nc.categoria} onChange={(e) => setNc({ ...nc, categoria: e.target.value })}>{gruposDespesa(state).map((g) => <optgroup key={g.id} label={g.nome}>{g.categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</optgroup>)}</select></label>
              <label className="block"><span className={lbl}>Unidade / centro de custo *</span><select className={inputCls} value={nc.unidade} onChange={(e) => setNc({ ...nc, unidade: e.target.value })}>{unidades.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}<option value="Empresa">Empresa (geral)</option></select></label>
              <label className="block"><span className={lbl}>Valor (R$) *</span><Dinheiro className={inputCls} value={nc.valor} onChange={(e) => setNc({ ...nc, valor: e.target.value })} /></label>
              <label className="block"><span className={lbl}>{nc.repetir ? "Primeiro vencimento *" : "Vencimento *"}</span><input type="date" className={inputCls} min={u.pode("retroativo") ? undefined : HOJE} value={nc.vencimento} onChange={(e) => setNc({ ...nc, vencimento: e.target.value })} /></label>
            </div>
            <label className="block max-w-xs"><span className={lbl}>Repetir</span><select className={inputCls} value={nc.repetir} onChange={(e) => setNc({ ...nc, repetir: e.target.value as typeof nc.repetir })}><option value="">Não repetir</option><option value="mensal">Todo mês</option><option value="semanal">Toda semana</option><option value="anual">Todo ano</option></select></label>
            <Mais resumo="Mais detalhes (competência, forma e conta previstas)">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {!nc.repetir && <label className="block"><span className={lbl}>Competência (mês da despesa)</span><input type="month" className={inputCls} value={nc.competencia || nc.vencimento.slice(0, 7)} onChange={(e) => setNc({ ...nc, competencia: e.target.value })} /></label>}
                <label className="block"><span className={lbl}>Forma prevista</span><select className={inputCls} value={nc.forma} onChange={(e) => setNc({ ...nc, forma: e.target.value as FormaPagamento | "" })}><option value="">—</option>{FORMAS.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
                <label className="block"><span className={lbl}>Conta prevista</span><select className={inputCls} value={nc.contaPrevista} onChange={(e) => setNc({ ...nc, contaPrevista: e.target.value })}><option value="">—</option>{contasPagamento.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
                {nc.repetir && <label className="block"><span className={lbl}>Repetir até (opcional)</span><input type="date" className={inputCls} value={nc.ate} min={nc.vencimento} onChange={(e) => setNc({ ...nc, ate: e.target.value })} /></label>}
              </div>
            </Mais>
            {nc.repetir && <p className="text-xs text-slate-500">O sistema gera as contas {FREQ[nc.repetir]} com 60 dias de antecedência, sem duplicar. Próximas: {vencimentosRecorrencia({ id: "", descricao: "", fornecedor: "", categoria: "", unidade: "", valorCents: 0, frequencia: nc.repetir, inicio: nc.vencimento, ...(nc.ate ? { fim: nc.ate } : {}), ativa: true, responsavelId: "" }, addDays(nc.vencimento, nc.repetir === "anual" ? 800 : nc.repetir === "mensal" ? 100 : 25)).slice(0, 4).map(data).join(", ")}…</p>}
            <button type="button" className={btnCls} onClick={cadastrarConta}>{nc.repetir ? "Criar despesa recorrente" : "Cadastrar"}</button>
          </div>
        </Card>
      )}

      <Card title={`Para pagar (${doFiltro.length})`} action={<span className="text-sm text-slate-600"><strong className="tabular-nums text-slate-900">{brl(total)}</strong>{vencidas > 0 && <span className="ml-2 font-semibold text-red-700">{vencidas} vencida(s)</span>}</span>}>
        {doFiltro.length === 0 ? <p className="text-sm text-slate-500">Nada para pagar aqui.</p> : <ul className="divide-y divide-slate-100">{visiveis.map(linha)}</ul>}
        {(doFiltro.length > quantos || quantos > 8) && (
          <div className="mt-2 flex justify-center gap-4 text-sm">
            {doFiltro.length > quantos && <button type="button" className="rounded px-2 py-1 text-slate-500 underline-offset-4 hover:text-orange-700 hover:underline focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => setQuantos(quantos + 10)}>Ver mais {Math.min(10, doFiltro.length - quantos)} (faltam {doFiltro.length - quantos})</button>}
            {quantos > 8 && <button type="button" className="rounded px-2 py-1 text-slate-400 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-orange-600" onClick={() => setQuantos(8)}>Mostrar menos</button>}
          </div>
        )}
        <p className="mt-2 text-xs text-slate-500">Em ordem de vencimento; as taxas do Detran ficam por último.{u.pode("folha") ? " Salários entram no fim do mês a que se referem (o sistema não tem dia de pagamento cadastrado)." : ""}</p>
      </Card>

      {recorrencias.length > 0 && (
        <Mais resumo={`Despesas recorrentes (${recorrencias.filter((x) => x.ativa).length} ativas)`}>
          <ul className="divide-y divide-slate-100">
            {recorrencias.map((x) => {
              const prox = state.fin.contasPagar.filter((c) => c.recorrenciaId === x.id && !c.cancelada && c.pagoCents < c.valorCents).sort((a, b) => a.vencimento.localeCompare(b.vencimento))[0];
              return (
                <li key={x.id} className="space-y-2 py-2.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span><strong>{x.descricao}</strong> <span className="text-xs text-slate-500">{x.fornecedor} · {nomeDaCategoria(state, x.categoria)} · {FREQ[x.frequencia]}{x.fim ? ` até ${data(x.fim)}` : ""}{prox ? ` · próxima ${data(prox.vencimento)}` : ""}</span></span>
                    <span className="flex items-center gap-2"><strong>{brl(x.valorCents)}</strong>{x.ativa ? <Badge tom="ok">ativa</Badge> : <Badge tom="baixa">encerrada</Badge>}{x.ativa && u.gerencia && <button type="button" className={`${btn2Cls} !py-1`} onClick={() => setEditRec(editRec?.id === x.id ? null : { id: x.id, valor: toInput(x.valorCents), aPartirDe: HOJE })}>Alterar série</button>}</span>
                  </div>
                  {editRec?.id === x.id && (
                    <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-3">
                      <label className="block"><span className={lbl}>Novo valor</span><Dinheiro className={`${inputCls} !w-32`} value={editRec.valor} onChange={(e) => setEditRec({ ...editRec, valor: e.target.value })} /></label>
                      <label className="block"><span className={lbl}>A partir de</span><input type="date" className={`${inputCls} !w-40`} min={u.pode("retroativo") ? undefined : HOJE} value={editRec.aPartirDe} onChange={(e) => setEditRec({ ...editRec, aPartirDe: e.target.value })} /></label>
                      <button type="button" className={btnCls} onClick={() => { const r = run((s) => alterarRecorrencia(s, x.id, { valorCents: parseBrl(editRec.valor), aPartirDe: editRec.aPartirDe, usuarioId: u.id, hoje: HOJE })); out(r, "Série alterada: as próximas contas em aberto já mudaram."); if (r.ok) setEditRec(null); }}>Aplicar às próximas</button>
                      <button type="button" className={btn2Cls} onClick={() => { const r = run((s) => alterarRecorrencia(s, x.id, { ativa: false, aPartirDe: editRec.aPartirDe, usuarioId: u.id, hoje: HOJE })); out(r, "Série encerrada: as próximas contas em aberto foram canceladas."); if (r.ok) setEditRec(null); }}>Encerrar a série</button>
                      <p className="w-full text-[11px] text-slate-500">Contas já pagas e as de antes da data não mudam. Para mudar só uma conta, use “Alterar” nela.</p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Mais>
      )}

      {u.pode("folha") && (
        <details className="rounded-2xl border border-slate-200/80 bg-slate-50/60 px-4 py-2.5" open={filtroInicial === "salarios"}>
          <summary className="cursor-pointer text-xs font-semibold text-orange-700 hover:text-orange-900">Salários: pagamento mês a mês e salários base</summary>
          <div className="mt-3"><FolhaView /></div>
        </details>
      )}

      {(pagas.length > 0 || taxasPagas.length > 0) && (
        <Mais resumo={`Já pagos (${pagas.length} conta(s), ${taxasPagas.length} taxa(s))`}>
          <ul className="divide-y divide-slate-100">
            {pagas.slice(-15).reverse().map((c) => <li key={c.id} className="flex justify-between gap-3 py-1.5"><span>{c.fornecedor} <span className="text-xs text-slate-500">{c.descricao} · vencia {data(c.vencimento)}</span></span><strong className="tabular-nums">{brl(c.valorCents)}</strong></li>)}
            {taxasPagas.slice(-15).reverse().map((p) => <li key={p.id} className="flex justify-between gap-3 py-1.5"><span>{nomeAluno(state, alunoDaVenda(p.vendaId))} <span className="text-xs text-slate-500">taxa do Detran · paga com {nomeConta(state, p.contaPagamentoId)}</span></span><strong className="tabular-nums">{brl(p.valorCents)}</strong></li>)}
          </ul>
        </Mais>
      )}
    </div>
  );
}
