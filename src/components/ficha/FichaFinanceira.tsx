"use client";
import { Montador, ResumoDaCompra } from "@/components/vendas/Montador";
import { useChaveDeEnvio } from "@/components/vendas/concluir";
import { composicaoVazia, resolverComposicao, type Composicao } from "@/domain/composicao";
import { itemDaLinha } from "@/domain/linhas";
import { Dinheiro } from "@/components/Dinheiro";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Badge, Secao } from "@/components/ui";
import { ALCADA_DESCONTO_PCT, calcularOrcamento, registrarVenda } from "@/domain/engine";
import { carteira, contratoVencido, enviarParaAssinatura, registrarAssinatura } from "@/domain/finance";
import { devolverCredito, registrarEntrega, removerCredito, removerItemDaCompra } from "@/domain/contratados";
import { HOJE, agoraTexto } from "@/domain/relogio";
import type { Aluno, Cambio, ModalidadeComercial, ServicoCredito, Venda } from "@/domain/types";
import { rotuloCambio, rotuloModalidade } from "@/lib/categorias";
import { brl, parseBrl } from "@/lib/money";
import { definirNegociacao, type LinhaNegociacao } from "@/domain/negociacao";
import { CarrinhoPagamento } from "@/components/vendas/CarrinhoPagamento";
import { QuitarParcelas } from "./QuitarParcelas";
import { Aviso, btn2Cls, btnCls, inputCls, nomeFunc, useStore } from "@/components/fase2/store";
import { data, useUsuarioAtual } from "@/components/fase3/shared";

const SERVICO: Record<ServicoCredito, string> = { aula_pratica: "Aulas práticas", exame_teorico: "Exame teórico (marcação)", exame_pratico: "Exame prático (marcação)" };
const TOM = { rascunho: "baixa", enviado: "media", assinado: "ok" } as const;

function Tabela({ cab, children }: { cab: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-900/[0.06]">
      <table className="w-full min-w-[40rem] text-sm">
        <thead className="bg-slate-50"><tr>{cab.map((h, i) => <th key={i} className="px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------- Itens contratados
export function TabContratado({ aluno }: { aluno: Aluno }) {
  const { state, run } = useStore();
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const contratos = state.fin.contratos.filter((c) => c.alunoId === aluno.id);
  const vendas = state.vendas.filter((v) => v.alunoId === aluno.id);
  const linhas = carteira(state, aluno.id);
  const out = (r: { ok: boolean; erro?: string }, t: string) => setMsg(r.ok ? { t, ok: true } : { t: (r as { erro: string }).erro, ok: false });
  const u = useUsuarioAtual();
  const gerente = u.gerencia;
  const [rem, setRem] = useState<Record<string, { qtd: string; motivo: string }>>({});
  const cat = (id: string) => state.catalogo.find((c) => c.id === id);
  const taxasDoAluno = vendas.flatMap((v) => v.itens.map((l) => ({ v, l, it: itemDaLinha(state, l) })).filter((x) => x.it?.grupo === "taxa").map(({ v, l, it }) => ({ data: v.criadaEm, nome: `${l.qtd}x ${it!.nome}`, valor: it!.precoCents * l.qtd, repasse: state.fin.repasses.find((r) => r.vendaId === v.id)?.pago ? "pago" : "a repassar" })));
  const itensSemCredito = vendas.flatMap((v) => v.itens.map((l) => ({ v, l, it: itemDaLinha(state, l) })).filter((x) => x.it && x.it.grupo !== "taxa" && x.it.grupo !== "pacote" && !(x.it.creditos?.length)).map(({ v, l, it }) => ({ data: v.criadaEm, nome: it!.nome, categoria: it!.categoria, qtd: l.qtd, material: !!it!.material })));
  const materiais = vendas.flatMap((v) => v.itens.filter((l) => cat(l.itemId)?.material).map((l) => ({ v, itemId: l.itemId, nome: cat(l.itemId)!.nome })));
  const removidos = (state.fin.creditosRemovidos ?? []).filter((x) => x.alunoId === aluno.id);

  return (
    <div className="space-y-4">
      <Secao titulo="Contrato">
        {contratos.length === 0 && <p className="text-sm text-slate-500">Sem contrato (venda rápida não gera contrato).</p>}
        {contratos.map((c) => (
          <div key={c.id} className="rounded-lg border border-slate-200 p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">{c.pacote} <span className="text-xs font-normal text-slate-500">{c.id} · {brl(c.valorCents)}</span></p>
              <div className="flex gap-1.5"><Badge tom={TOM[c.assinatura]}>{c.assinatura}</Badge>{contratoVencido(c, HOJE) && <Badge tom="alta">vencido</Badge>}</div>
            </div>
            <p className="text-xs text-slate-600">Vigência {data(c.inicio)} a {data(c.fim)}{c.prorrogacoes.length ? ` · ${c.prorrogacoes.length} prorrogação(ões)` : ""}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {c.assinatura === "rascunho" && <button className={btnCls} onClick={() => out(run((s) => enviarParaAssinatura(s, c.id)), "Enviado para assinatura (simulado).")}><Icone nome="send" className="h-4 w-4 shrink-0" /> Enviar para assinatura</button>}
              {c.assinatura === "enviado" && <button className={btnCls} onClick={() => out(run((s) => registrarAssinatura(s, c.id)), "Assinatura registrada (simulado).")}><Icone nome="pen" className="h-4 w-4 shrink-0" /> Registrar assinatura</button>}
            </div>
          </div>
        ))}
      </Secao>

      {taxasDoAluno.length > 0 && (
        <Secao titulo="Taxas">
          <Tabela cab={["Contratação", "Taxa", "Valor", "Repasse ao órgão"]}>
            {taxasDoAluno.map((x, i) => <tr key={i}><td className="px-2 py-2">{data(x.data)}</td><td className="px-2 py-2">{x.nome}</td><td className="px-2 py-2 tabular-nums">{brl(x.valor)}</td><td className="px-2 py-2"><Badge tom={x.repasse === "pago" ? "ok" : "media"}>{x.repasse}</Badge></td></tr>)}
          </Tabela>
        </Secao>
      )}

      <Secao titulo="Itens contratados">
        <Tabela cab={["Contratação", "Item", "Categoria", "Tipo", "Disp./Total", gerente ? "Remover" : ""]}>
          {linhas.length === 0 && itensSemCredito.length === 0 && <tr><td colSpan={6} className="px-2 py-4 text-center text-slate-400">Nenhum item contratado.</td></tr>}
          {linhas.map((l) => {
            const k = `${l.vendaId}-${l.servico}-${l.categoria ?? ""}-${l.cambio ?? ""}`;
            const v = vendas.find((x) => x.id === l.vendaId);
            const livre = l.contratado - l.utilizado;
            return (
              <tr key={k}>
                <td className="px-2 py-2 whitespace-nowrap">{v ? data(v.criadaEm) : "—"}</td>
                <td className="px-2 py-2 font-medium">{SERVICO[l.servico]}{l.categoria ? ` — ${rotuloModalidade(l.categoria, l.cambio)}` : l.cambio ? ` — ${rotuloCambio(l.cambio)}` : ""}</td>
                <td className="px-2 py-2">{l.categoria ?? "—"}{l.cambio ? <span className="block text-[11px] text-slate-500">{rotuloCambio(l.cambio)}</span> : null}</td>
                <td className="px-2 py-2 text-xs uppercase text-slate-500">{l.servico === "aula_pratica" ? "Aula prática" : l.servico === "exame_teorico" ? "Exame teórico" : "Exame prático"}</td>
                <td className="px-2 py-2"><strong className="tabular-nums">{l.disponivel}/{l.contratado}</strong><span className="block text-[11px] text-slate-500">usado {l.utilizado}{l.bloqueado ? ` · bloqueado ${l.bloqueado}` : ""}</span></td>
                <td className="px-2 py-2">{gerente && livre > 0 && (
                  <span className="flex items-center gap-1">
                    <input className={`${inputCls} !w-14 !px-2 !py-1`} inputMode="numeric" aria-label="Quantidade a remover" value={rem[k]?.qtd ?? ""} onChange={(e) => setRem({ ...rem, [k]: { qtd: e.target.value.replace(/\D/g, "").slice(0, 3), motivo: rem[k]?.motivo ?? "" } })} />
                    <input className={`${inputCls} !w-36 !px-2 !py-1`} placeholder="Motivo" aria-label="Motivo da remoção" value={rem[k]?.motivo ?? ""} onChange={(e) => setRem({ ...rem, [k]: { qtd: rem[k]?.qtd ?? "", motivo: e.target.value } })} />
                    <button className={`${btn2Cls} !px-2 !py-1 !text-xs`} disabled={!rem[k]?.qtd} onClick={() => out(run((s) => removerCredito(s, { vendaId: l.vendaId, servico: l.servico, categoria: l.categoria, cambio: l.cambio, qtd: Number(rem[k]?.qtd), motivo: rem[k]?.motivo ?? "", usuarioId: u.id, hoje: HOJE })), "Crédito removido (veja em Créditos removidos).")}>Remover</button>
                  </span>
                )}</td>
              </tr>
            );
          })}
          {itensSemCredito.map((x, i) => <tr key={`s${i}`}><td className="px-2 py-2 whitespace-nowrap">{data(x.data)}</td><td className="px-2 py-2 font-medium">{x.nome}</td><td className="px-2 py-2">{x.categoria ?? "—"}</td><td className="px-2 py-2 text-xs uppercase text-slate-500">{x.material ? "Material didático" : "Serviço"}</td><td className="px-2 py-2 tabular-nums"><strong>{x.qtd}/{x.qtd}</strong></td><td /></tr>)}
        </Tabela>
        <p className="text-[11px] text-slate-500">Disp./Total = créditos liberados e livres / contratados. Remover só mexe na quantidade; acerto de valor se faz no Caixa do aluno.</p>
        <Aviso msg={msg.t} ok={msg.ok} />
      </Secao>

      {materiais.length > 0 && (
        <Secao titulo="Protocolo de entrega de material didático">
          <Tabela cab={["Contratação", "Item", "Entregue", "Funcionário", "Data/hora da entrega", "Obs."]}>
            {materiais.map(({ v, itemId, nome }) => {
              const e = v.entregas?.[itemId];
              const k = `${v.id}-${itemId}`;
              const salvar = (entregue: boolean, obs?: string) => out(run((s) => registrarEntrega(s, { vendaId: v.id, itemId, entregue, usuarioId: u.id, hoje: HOJE, hora: agoraTexto().slice(11), obs })), entregue ? "Entrega registrada." : "Entrega desmarcada.");
              return (
                <tr key={k}>
                  <td className="px-2 py-2 whitespace-nowrap">{data(v.criadaEm)}</td><td className="px-2 py-2 font-medium">{nome}</td>
                  <td className="px-2 py-2"><input type="checkbox" className="h-4 w-4 accent-orange-600" aria-label={`Entregue: ${nome}`} checked={!!e?.entregue} onChange={(ev) => salvar(ev.target.checked)} /></td>
                  <td className="px-2 py-2">{e?.porId ? nomeFunc(state, e.porId) : "—"}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{e?.em ? `${data(e.em.slice(0, 10))} ${e.em.slice(11)}` : "—"}</td>
                  <td className="px-2 py-2"><input key={e?.obs ?? ""} className={`${inputCls} !px-2 !py-1`} placeholder="Observação" aria-label="Observação da entrega" defaultValue={e?.obs ?? ""} onBlur={(ev) => { if (ev.target.value !== (e?.obs ?? "")) salvar(!!e?.entregue, ev.target.value); }} /></td>
                </tr>
              );
            })}
          </Tabela>
        </Secao>
      )}

      {removidos.length > 0 && (
        <Secao titulo="Créditos removidos">
          <Tabela cab={["Removido em", "Item", "Categoria", "Quantidade", "Motivo", "Devolver"]}>
            {removidos.map((x) => (
              <tr key={x.id} className={x.devolvido ? "text-slate-400" : ""}>
                <td className="px-2 py-2 whitespace-nowrap">{data(x.em)}</td><td className="px-2 py-2">{SERVICO[x.servico]}</td><td className="px-2 py-2">{x.categoria ?? "—"}{x.cambio ? ` · ${rotuloCambio(x.cambio)}` : ""}</td><td className="px-2 py-2 tabular-nums">{x.qtd}</td><td className="px-2 py-2 text-xs">{x.motivo} <span className="text-slate-400">· {nomeFunc(state, x.porId)}</span></td>
                <td className="px-2 py-2">{x.devolvido ? <Badge tom="baixa">devolvido</Badge> : gerente ? <button className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => out(run((s) => devolverCredito(s, x.id, u.id)), "Crédito devolvido ao aluno.")}>Devolver</button> : "—"}</td>
              </tr>
            ))}
          </Tabela>
        </Secao>
      )}

      <Secao titulo="Compras e vendas">
        {vendas.map((v) => (
          <div key={v.id} className="rounded-lg border border-slate-200 p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{v.id} · {data(v.criadaEm)} <Badge tom={v.tipo === "matricula_completa" ? "info" : "baixa"}>{v.tipo === "matricula_completa" ? "Matrícula" : "Venda rápida"}</Badge></p><strong>{brl(v.comercialCents + v.taxasCents)}</strong></div>
            <ul className="mt-1 list-disc pl-5 text-xs text-slate-600">{v.itens.map((l) => <li key={l.itemId}>{l.qtd}x {itemDaLinha(state, l)?.nome}</li>)}</ul>
            <p className="mt-1 text-xs text-slate-500">Comercial {brl(v.comercialCents)} · taxas {brl(v.taxasCents)} · vendeu {nomeFunc(state, v.negociadorId)}{v.pagamento ? ` · entrada ${brl(v.pagamento.entradaCents)} (${v.pagamento.entradaForma}) + ${v.pagamento.parcelas}x` : ""}</p>
          </div>
        ))}
      </Secao>
    </div>
  );
}

// ---------------------------------------------------------------- Comprar serviços
const PROCESSOS = ["Primeira habilitação", "Adição de categoria", "Mudança de categoria"];
const processoDe = (c: ModalidadeComercial | "") => (c === "adicao" ? PROCESSOS[1] : c === "mudanca" ? PROCESSOS[2] : c === "pacote_inicial" || c === "pacote_simultaneo" ? PROCESSOS[0] : "");

/** Compra de aulas, serviços e taxas: escolhe o que é, confere os valores e quem vendeu. O pagamento é definido no Caixa do aluno. */
export function TabComprar({ aluno, blocoInicial, onConcluida }: { aluno: Aluno; /** atalho "Comprar aulas extras": já abre como aula avulsa do mesmo tipo */ blocoInicial?: { categoria: string; cambio?: Cambio }; onConcluida: () => void }) {
  const { state, run, avisar } = useStore();
  const u = useUsuarioAtual();
  const [comp, setComp] = useState<Composicao>(() => (blocoInicial ? { ...composicaoVazia("avulsa"), blocos: [{ id: 1, quantidade: 0, ...blocoInicial }] } : composicaoVazia("")));
  const vendedores = state.funcionarios.filter((f) => f.ativo && f.cargo !== "instrutor");
  const [por, setPor] = useState(""); // obrigatório e sem escolha prévia
  const [processo, setProcesso] = useState("");
  const [msg, setMsg] = useState("");
  const chaveDeEnvio = useChaveDeEnvio();

  const resolvida = resolverComposicao(state, comp, { unidade: aluno.unidade, hoje: HOJE, usuarioId: u.id });
  const cargo = state.funcionarios.find((f) => f.id === por)?.cargo ?? "atendente";
  const calc = calcularOrcamento(state, resolvida.itens, 0, 0, 1, cargo);
  // pacote abre processo de habilitação (matrícula); aula avulsa, serviço e taxa não
  const pacotes = resolvida.itens.filter((l) => itemDaLinha(state, l)?.grupo === "pacote");
  const abreMatricula = pacotes.length > 0;
  const categorias = [...new Set(pacotes.flatMap((l) => (l.aula ? [l.aula.categoria] : [...(itemDaLinha(state, l)?.categoria ?? "")])))].filter((c) => c === "A" || c === "B");
  const categoria = categorias.length === 2 ? "AB" : categorias[0] ?? pacotes[0]?.aula?.categoria ?? "";
  // o processo vem de como está contratando; só é perguntado para pacote cadastrado sem essa escolha
  const tipoProcesso = processoDe(comp.comercial) || processo;
  const bloqueio = resolvida.pendencias[0] ?? (!por ? "Selecione quem foi o responsável pela contratação." : abreMatricula && !categoria ? "O pacote precisa ter categoria." : abreMatricula && !tipoProcesso ? "Selecione o tipo de processo." : "");

  const concluir = () => {
    if (bloqueio) { setMsg(bloqueio); return; }
    const r = run((s) => registrarVenda(s, {
      tipo: abreMatricula ? "matricula_completa" : "venda_rapida", aluno: { nome: aluno.nome, cpf: aluno.cpf, telefone: aluno.telefone, unidade: aluno.unidade }, itens: resolvida.itens, descontoCents: 0,
      negociadorId: por, participantesIds: [], operadorId: u.id, caixaId: u.id, hoje: HOJE, unidade: aluno.unidade,
      categoria: abreMatricula ? categoria : undefined, tipoProcesso: abreMatricula ? tipoProcesso : undefined, aguardarPagamento: true, chaveEnvio: chaveDeEnvio(),
    }));
    if (!r.ok) { setMsg(r.erro); return; }
    avisar("Compra registrada. Agora defina como será paga.");
    onConcluida();
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
        <Montador value={comp} onChange={(c) => { setComp(c); setMsg(""); }} resolvida={resolvida} unidade={aluno.unidade} atalhos={false} />
        <ResumoDaCompra resolvida={resolvida} comercialCents={calc.comercial} descontoCents={0} taxasCents={calc.taxas} totalCents={calc.total}>
          <label className="block pt-1"><span className="mb-1 block text-xs font-medium text-slate-600">Contratado por *</span><select className={inputCls} value={por} onChange={(e) => { setPor(e.target.value); setMsg(""); }}><option value="">Selecione…</option>{vendedores.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</select></label>
          {abreMatricula && !processoDe(comp.comercial) && <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Tipo de processo *</span><select className={inputCls} value={processo} onChange={(e) => setProcesso(e.target.value)}><option value="">Selecione…</option>{PROCESSOS.map((x) => <option key={x}>{x}</option>)}</select></label>}
          <button type="button" className={`${btnCls} w-full !py-3`} disabled={resolvida.itens.length === 0} onClick={concluir}>Concluir compra</button>
          <p className="text-xs text-slate-600">{bloqueio || "A forma de pagamento você define no próximo passo, no Caixa do aluno."}</p>
        </ResumoDaCompra>
      </div>
      <Aviso msg={msg} />
    </div>
  );
}

/**
 * Caixa do aluno — negociação: acréscimo/desconto e VÁRIAS linhas de recebimento (pagamento misto: dinheiro, cartão, Pix e/ou promissória).
 * A soma das linhas precisa fechar o total. Linhas à vista podem ser baixadas no caixa na hora.
 */
const colunas = "md:grid-cols-[minmax(0,1fr)_6.5rem_7.5rem_7.5rem_6.5rem_5rem]";
const Faixa = ({ children }: { children: React.ReactNode }) => <p className="rounded-lg bg-slate-200/70 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">{children}</p>;

export function DefinirPagamento({ venda, onPago }: { venda: Venda; onPago?: (vendaId: string) => void }) {
  const { state, run, avisar } = useStore();
  const u = useUsuarioAtual();
  const [acrIt, setAcrIt] = useState<Record<number, string>>({});
  const [descIt, setDescIt] = useState<Record<number, string>>({});
  const [removendo, setRemovendo] = useState<number | null>(null);
  const [msg, setMsg] = useState("");

  const itensDaCompra = venda.itens.map((l, i) => { const c = itemDaLinha(state, l); return { i, nome: c?.nome ?? l.itemId, taxa: c?.grupo === "taxa", qtd: l.qtd, valor: (c?.precoCents ?? 0) * l.qtd }; });
  const acrescimo = itensDaCompra.reduce((s, x) => s + (x.taxa ? 0 : parseBrl(acrIt[x.i] ?? "")), 0);
  const desconto = itensDaCompra.reduce((s, x) => s + (x.taxa ? 0 : parseBrl(descIt[x.i] ?? "")), 0);
  const comercial = venda.comercialCents + acrescimo - desconto;
  const total = comercial + venda.taxasCents;
  const tipoProcesso = state.matriculas.find((m) => m.vendaId === venda.id)?.tipoProcesso;
  const cargo = state.funcionarios.find((f) => f.id === u.id)?.cargo ?? "atendente";
  // mesma conta da regra: o desconto já dado na venda mais o de agora, sobre o valor sem desconto
  const podeDescontar = Math.max(0, Math.floor(((venda.comercialCents + venda.descontoCents) * ALCADA_DESCONTO_PCT[cargo]) / 100) - venda.descontoCents);
  const itemEstourado = itensDaCompra.find((x) => !x.taxa && parseBrl(descIt[x.i] ?? "") > x.valor + parseBrl(acrIt[x.i] ?? ""));
  const bloqueio = itemEstourado ? `O desconto em ${itemEstourado.nome} é maior que o valor do item.` : desconto > podeDescontar ? `Seu limite de desconto nesta compra é ${brl(podeDescontar)} (${ALCADA_DESCONTO_PCT[cargo]}%). Acima disso, quem define o pagamento é um gerente ou o gestor.` : undefined;
  const confirmar = (linhas: LinhaNegociacao[]) => {
    const r = run((s) => definirNegociacao(s, venda.id, { acrescimoCents: acrescimo, descontoCents: desconto, linhas, usuarioId: u.id, hoje: HOJE }));
    if (!r.ok) return r.erro;
    const aguarda = r.state.matriculas.some((m) => m.vendaId === venda.id && m.status === "aguardando_pagamento");
    avisar(aguarda ? "Pagamento registrado. A matrícula fica ativa quando a entrada tiver baixa." : "Pagamento concluído. Confira abaixo os detalhes financeiros.");
    onPago?.(venda.id);
    return null;
  };
  const remover = (indice: number) => {
    const ultimo = venda.itens.length === 1;
    const r = run((s) => removerItemDaCompra(s, { vendaId: venda.id, indice, usuarioId: u.id, hoje: HOJE }));
    setMsg(r.ok ? "" : r.erro);
    setRemovendo(null);
    if (r.ok) { setAcrIt({}); setDescIt({}); avisar(ultimo ? "Compra cancelada: não sobrou nenhum item." : "Item removido e valores atualizados."); }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-900/[0.04] sm:p-5">
      <Faixa>Caixa do aluno — como será pago</Faixa>
      <div className="rounded-2xl bg-slate-50/80 px-4 text-sm ring-1 ring-slate-900/[0.05]">
        <div aria-hidden className={`hidden gap-x-3 border-b border-slate-200 py-2 text-xs font-semibold text-slate-600 md:grid ${colunas}`}>
          <span>Item</span><span className="text-right">Valor</span><span>Desconto (R$)</span><span>Acréscimo (R$)</span><span className="text-right">Fica por</span><span />
        </div>
        <ul className="divide-y divide-slate-200">
          {itensDaCompra.map((x) => {
            const fica = x.taxa ? x.valor : x.valor + parseBrl(acrIt[x.i] ?? "") - parseBrl(descIt[x.i] ?? "");
            const campo = (rotulo: string, valores: Record<number, string>, mudar: (v: Record<number, string>) => void) => (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600 md:sr-only">{rotulo} (R$)</span>
                {x.taxa ? <span className="block py-2 text-xs text-slate-500">não se aplica</span>
                  : <Dinheiro className={`${inputCls} !w-full !py-2`} inputMode="decimal" placeholder="0,00" aria-label={`${rotulo}: ${x.nome}`} value={valores[x.i] ?? ""} onChange={(e) => { setMsg(""); mudar({ ...valores, [x.i]: e.target.value.replace(/[^\d,]/g, "").slice(0, 10) }); }} />}
              </label>
            );
            return (
              <li key={x.i} className={`grid grid-cols-2 items-center gap-x-3 gap-y-2 py-3 ${colunas}`}>
                <span className="col-span-2 md:col-span-1">({x.qtd} unidade{x.qtd > 1 ? "s" : ""}) <strong className="font-medium">{x.nome.toUpperCase()}</strong>{x.taxa && <span className="ml-1 text-[11px] text-slate-500">taxa: repasse ao órgão</span>}</span>
                <span className="col-span-2 tabular-nums md:col-span-1 md:text-right"><span className="text-xs text-slate-500 md:hidden">Valor: </span>{brl(x.valor)}</span>
                {campo("Desconto", descIt, setDescIt)}
                {campo("Acréscimo", acrIt, setAcrIt)}
                <strong className={`tabular-nums md:text-right ${fica < x.valor ? "text-emerald-800" : fica > x.valor ? "text-orange-800" : ""}`}><span className="text-xs font-normal text-slate-500 md:hidden">Fica por: </span>{brl(fica)}</strong>
                <span className="justify-self-end">
                  {removendo === x.i ? (
                    <span className="flex flex-wrap items-center justify-end gap-2">
                      <button type="button" className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-semibold text-white" onClick={() => remover(x.i)}>{venda.itens.length === 1 ? "Sim, cancelar a compra" : "Sim, remover"}</button>
                      <button type="button" className="text-xs underline" onClick={() => setRemovendo(null)}>Manter</button>
                    </span>
                  ) : <button type="button" className="py-2 text-xs font-semibold text-red-700 underline" aria-label={`Remover item: ${x.nome}`} onClick={() => { setRemovendo(x.i); setMsg(""); }}>Remover</button>}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="flex flex-wrap justify-end gap-x-4 gap-y-1 border-t border-slate-200 py-2">
          {(desconto > 0 || venda.descontoCents > 0) && <span>Desconto: <strong className="tabular-nums text-emerald-800">{brl(desconto + venda.descontoCents)}</strong></span>}
          {acrescimo > 0 && <span>Acréscimo: <strong className="tabular-nums text-orange-800">{brl(acrescimo)}</strong></span>}
          <span>Total: <strong className="tabular-nums">{brl(total)}</strong></span>
        </p>
      </div>

      <Aviso msg={msg} />
      <CarrinhoPagamento total={total} tipoProcesso={tipoProcesso} bloqueio={bloqueio} onConfirmar={confirmar} />
    </div>
  );
}

// ---------------------------------------------------------------- Caixa do aluno
export function TabFinanceiro({ aluno, aQuitar, onSairDaQuitacao, onIr, onPago }: { aluno: Aluno; aQuitar: string[]; onSairDaQuitacao: () => void; onIr: (aba: "lancamentos") => void; onPago: (vendaId: string) => void }) {
  const { state } = useStore();
  const pendentes = state.vendas.filter((v) => v.alunoId === aluno.id && v.pagamentoPendente);
  return (
    <div className="space-y-4">
      {aQuitar.length > 0 && <QuitarParcelas ids={aQuitar} onFechar={onSairDaQuitacao} onVer={() => { onSairDaQuitacao(); onIr("lancamentos"); }} />}
      {pendentes.map((v) => <DefinirPagamento key={v.id} venda={v} onPago={onPago} />)}
      {pendentes.length === 0 && aQuitar.length === 0 && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-5 py-8 text-center">
          <p className="text-sm font-semibold text-slate-700">Nenhuma compra aguardando negociação.</p>
          <p className="text-xs text-slate-500">Para vender, use “Comprar serviços”. As parcelas e recebimentos ficam na aba Financeiro.</p>
          <button className={btn2Cls} onClick={() => onIr("lancamentos")}>Ver financeiro</button>
        </div>
      )}
      <p className="text-xs text-slate-500">Valores pendentes de confirmação não entram no caixa nem liberam créditos. Para quitar várias parcelas ou renegociar, marque-as na aba Financeiro.</p>
    </div>
  );
}
