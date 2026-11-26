"use client";
import { itemDaLinha } from "@/domain/linhas";
import { Dinheiro } from "@/components/Dinheiro";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Abas, Badge, Chips, Secao, Stepper } from "@/components/ui";
import { itensAtivos, resumoInclui } from "@/domain/catalogo";
import { calcularOrcamento, registrarVenda } from "@/domain/engine";
import { carteira, contratoVencido, enviarParaAssinatura, registrarAssinatura } from "@/domain/finance";
import { devolverCredito, registrarEntrega, removerCredito } from "@/domain/contratados";
import { HOJE, agoraTexto } from "@/domain/relogio";
import type { Aluno, GrupoCatalogo, LinhaItem, ServicoCredito, Venda } from "@/domain/types";
import { rotuloCambio, rotuloCategoria, rotuloModalidade } from "@/lib/categorias";
import { brl, parseBrl } from "@/lib/money";
import { definirNegociacao, previaNegociacao, type LinhaNegociacao } from "@/domain/negociacao";
import { errosDoPagamento, estadoVazio, linhasDoPagamento, type EstadoPagamento } from "@/domain/pagamentoEtapas";
import { PagamentoEmEtapas } from "@/components/fase3/PagamentoEmEtapas";
import { meiosDe, regraDeParcelamento } from "@/domain/meiosPagamento";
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
const NOME_SUB: Record<GrupoCatalogo, string> = { pacote: "Adicionar pacote de serviço", avulso: "Adicionar item de serviço", taxa: "Adicionar taxa" };
const PROCESSOS = ["Primeira habilitação", "Adição de categoria", "Mudança de categoria"];
const SUBABAS: { id: GrupoCatalogo; label: string; icone: string }[] = [
  { id: "pacote", label: "Pacotes de serviço", icone: "ticket" }, { id: "avulso", label: "Itens avulsos", icone: "shopping-bag" }, { id: "taxa", label: "Taxas estaduais", icone: "landmark" },
];

/** Compra de serviços: escolhe pacotes, itens avulsos e/ou taxas; ao cadastrar, segue para o Caixa do aluno (onde se define como será pago). */
export function TabComprar({ aluno, onComprado }: { aluno: Aluno; onComprado?: () => void }) {
  const { state, run, avisar } = useStore();
  const u = useUsuarioAtual();
  const [sub, setSub] = useState<GrupoCatalogo>("pacote");
  const [cat, setCat] = useState("");
  const [escolhido, setEscolhido] = useState("");
  const [itens, setItens] = useState<LinhaItem[]>([]);
  const vendedores = state.funcionarios.filter((f) => f.ativo && f.cargo !== "instrutor");
  const [por, setPor] = useState(""); // obrigatório e sem escolha prévia
  const [processo, setProcesso] = useState(PROCESSOS[0]);
  const [catMat, setCatMat] = useState("");
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });

  const todos = itensAtivos(state, sub);
  const categorias = [...new Set(todos.map((c) => c.categoria).filter(Boolean))] as string[];
  const lista = todos.filter((c) => !cat || !c.categoria || c.categoria === cat);
  const qtdDe = (id: string) => itens.find((i) => i.itemId === id)?.qtd ?? 0;
  const setQtd = (itemId: string, qtd: number) => setItens((cur) => qtd <= 0 ? cur.filter((x) => x.itemId !== itemId) : cur.some((x) => x.itemId === itemId) ? cur.map((x) => x.itemId === itemId ? { ...x, qtd } : x) : [...cur, { itemId, qtd }]);
  const item = (id: string) => state.catalogo.find((c) => c.id === id);
  const pacote = itens.map((l) => item(l.itemId)).find((c) => c?.grupo === "pacote");
  const categoriaMat = pacote?.categoria || catMat;
  const cargo = state.funcionarios.find((f) => f.id === por)?.cargo ?? "atendente";
  const total = calcularOrcamento(state, itens, 0, 0, 1, cargo).total;

  const cadastrar = () => {
    const r = run((s) => registrarVenda(s, {
      tipo: pacote ? "matricula_completa" : "venda_rapida", aluno: { nome: aluno.nome, cpf: aluno.cpf, telefone: aluno.telefone, unidade: aluno.unidade }, itens, descontoCents: 0,
      negociadorId: por, participantesIds: [], operadorId: u.id, caixaId: u.id, hoje: HOJE, unidade: aluno.unidade,
      categoria: pacote ? categoriaMat : undefined, tipoProcesso: pacote ? processo : undefined, aguardarPagamento: true,
    }));
    if (!r.ok) { setMsg({ t: r.erro, ok: false }); return; }
    setMsg({ t: "", ok: true }); setItens([]);
    avisar("Compra cadastrada. Agora defina como será paga.");
    onComprado?.();
  };

  return (
    <div className="space-y-4">
      <Abas label="O que o aluno vai comprar" value={sub} onChange={(s) => { setSub(s); setCat(""); setEscolhido(""); }} options={SUBABAS} />
      <div className="grid gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
        <label className="block text-xs font-medium text-slate-500">Categoria
          <select className={`${inputCls} mt-1`} value={cat} onChange={(e) => { setCat(e.target.value); setEscolhido(""); }}>
            <option value="">Todas</option>
            {categorias.map((c) => <option key={c} value={c}>{rotuloCategoria(c)}</option>)}
          </select>
        </label>
        <label className="block text-xs font-medium text-slate-500">{NOME_SUB[sub]}
          <select className={`${inputCls} mt-1`} value={escolhido} onChange={(e) => setEscolhido(e.target.value)} disabled={lista.length === 0}>
            <option value="">{lista.length === 0 ? "Nenhum item cadastrado" : "<selecione>"}</option>
            {lista.map((c) => <option key={c.id} value={c.id}>{c.nome.toUpperCase()}{c.categoria ? ` / Categoria: ${c.categoria}` : ""}</option>)}
          </select>
        </label>
        <button className={btnCls} disabled={!escolhido} onClick={() => { setQtd(escolhido, qtdDe(escolhido) + 1); setEscolhido(""); }}>Adicionar</button>
      </div>
      {lista.length === 0 && <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-500">Gestor/gerente cadastram em menu Serviços e preços.</p>}
      {escolhido && (() => { const c = item(escolhido); return c ? (
        <div className="rounded-2xl bg-orange-50 px-4 py-3 text-sm ring-1 ring-orange-200/70">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong>{c.nome}</strong><span className="font-bold tabular-nums">{brl(c.precoCents)}</span></div>
          {c.creditos && c.creditos.length > 0 && <p className="mt-1 text-xs text-orange-900">Inclui: {resumoInclui(c)}</p>}
          {c.grupo === "taxa" && <p className="mt-1 text-xs text-orange-900">Valor repassado ao órgão.</p>}
        </div>) : null; })()}

      <div className="space-y-3 rounded-2xl bg-slate-50/80 p-4 ring-1 ring-slate-900/[0.05]">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">Resumo da compra</p>
        {itens.length === 0
          ? <p className="text-sm text-slate-500">Escolha um item na lista e clique em Adicionar.</p>
          : <ul className="divide-y divide-slate-200/70 text-sm">{itens.map((l) => { const c = item(l.itemId); return <li key={l.itemId} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0 flex-1"><span className="font-medium">{c?.nome}</span>{c?.creditos?.length ? <span className="block text-[11px] text-slate-500">Inclui: {resumoInclui(c)}</span> : null}</span><Stepper nome={c?.nome ?? "item"} value={l.qtd} onChange={(q) => setQtd(l.itemId, q)} /><span className="w-24 text-right font-medium tabular-nums">{brl((c?.precoCents ?? 0) * l.qtd)}</span><button type="button" className="text-xs text-red-600 hover:underline" onClick={() => setQtd(l.itemId, 0)}>Remover</button></li>; })}</ul>}
        {pacote && (
          <div className="space-y-2">
            <Secao titulo="Tipo de processo"><Chips small label="Tipo de processo" value={processo} onChange={setProcesso} options={PROCESSOS.map((x) => ({ id: x, label: x }))} /></Secao>
            {!pacote.categoria && <Secao titulo="Categoria da matrícula"><Chips small label="Categoria" value={catMat} onChange={setCatMat} options={["A", "B", "AB", "C", "D", "E"].map((x) => ({ id: x, label: x }))} /></Secao>}
          </div>
        )}
        <Secao titulo="Contratado por *"><Chips small label="Contratado por" value={por || null} onChange={setPor} options={vendedores.map((f) => ({ id: f.id, label: f.nome }))} /></Secao>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3">
          <div><p className="text-2xl font-bold tabular-nums">{brl(total)}</p><p className="text-xs text-slate-500">A forma de pagamento você define no próximo passo (Caixa do aluno).</p></div>
          {!por && itens.length > 0 && <span className="self-center text-xs text-slate-600">Selecione quem vendeu para cadastrar.</span>}
          <button className={btnCls} disabled={itens.length === 0 || !por || (!!pacote && !categoriaMat)} onClick={cadastrar}>Cadastrar</button>
        </div>
        {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
      </div>
    </div>
  );
}

/**
 * Caixa do aluno — negociação: acréscimo/desconto e VÁRIAS linhas de recebimento (pagamento misto: dinheiro, cartão, Pix e/ou promissória).
 * A soma das linhas precisa fechar o total. Linhas à vista podem ser baixadas no caixa na hora.
 */
const th = "px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500";
const Faixa = ({ children }: { children: React.ReactNode }) => <p className="rounded-lg bg-slate-200/70 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">{children}</p>;

export function DefinirPagamento({ venda }: { venda: Venda }) {
  const { state, run, avisar } = useStore();
  const u = useUsuarioAtual();
  const [ajustar, setAjustar] = useState(false);
  const [acrIt, setAcrIt] = useState<Record<number, string>>({});
  const [descIt, setDescIt] = useState<Record<number, string>>({});
  const [pag, setPag] = useState<EstadoPagamento>(estadoVazio());
  const [previa, setPrevia] = useState(false);
  const [msg, setMsg] = useState("");

  const itensDaCompra = venda.itens.map((l, i) => { const c = itemDaLinha(state, l); return { i, nome: c?.nome ?? l.itemId, taxa: c?.grupo === "taxa", qtd: l.qtd, valor: (c?.precoCents ?? 0) * l.qtd }; });
  const acrescimo = itensDaCompra.reduce((s, x) => s + (x.taxa ? 0 : parseBrl(acrIt[x.i] ?? "")), 0);
  const desconto = itensDaCompra.reduce((s, x) => s + (x.taxa ? 0 : parseBrl(descIt[x.i] ?? "")), 0);
  const comercial = venda.comercialCents + acrescimo - desconto;
  const total = comercial + venda.taxasCents;
  const regras = { regra: regraDeParcelamento(state, state.matriculas.find((m) => m.vendaId === venda.id)?.tipoProcesso), minVenc: u.pode("retroativo") ? undefined : HOJE };
  const erros = errosDoPagamento(total, pag, regras);
  // A entrada é recebida agora no caixa; as demais partes viram cobranças futuras.
  const linhas: LinhaNegociacao[] = linhasDoPagamento(pag, HOJE).map((l) => ({ valorCents: l.valorCents, forma: l.forma, vencimento: l.vencimento, parcelas: l.parcelas > 1 ? l.parcelas : undefined, baixar: !!l.entrada }));
  const confirmar = () => {
    const r = run((s) => definirNegociacao(s, venda.id, { acrescimoCents: acrescimo, descontoCents: desconto, linhas, usuarioId: u.id, hoje: HOJE }));
    setMsg(r.ok ? "" : r.erro);
    if (r.ok) avisar("Pagamento combinado. As cobranças estão na aba Financeiro.");
  };
  const temBaixa = linhas.some((l) => l.baixar);
  const regraPix = meiosDe(state).baixa.pix;
  const pixNaHora = regraPix.modo === "automatica" && regraPix.dias === 0;
  const aguarda = linhas.some((l) => l.baixar && (l.forma === "cartao" || (l.forma === "pix" && !pixNaHora)));

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-900/[0.04] sm:p-5">
      <Faixa>Caixa do aluno — como será pago</Faixa>
      <ul className="divide-y divide-slate-100 rounded-2xl bg-slate-50/80 px-4 text-sm ring-1 ring-slate-900/[0.05]">
        {itensDaCompra.map((x) => (
          <li key={x.i} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>({x.qtd} unidade{x.qtd > 1 ? "s" : ""}) — <strong className="font-medium">{x.nome.toUpperCase()}</strong>{x.taxa && <span className="ml-1 text-[11px] text-slate-500">taxa: repasse ao órgão</span>}</span>
            <span className="font-medium tabular-nums">{brl(x.valor)}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="text-xs font-medium text-orange-700 underline" onClick={() => setAjustar(!ajustar)}>{ajustar ? "Ocultar ajustes" : "Ajustar valores (acréscimo ou desconto)"}{acrescimo || desconto ? ` — ${acrescimo ? `+${brl(acrescimo)}` : ""}${desconto ? ` −${brl(desconto)}` : ""}` : ""}</button>
      {ajustar && (
        <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-900/[0.08]">
          <table className="w-full min-w-[32rem] text-sm">
            <thead className="bg-slate-100"><tr><th className={th}>Item</th><th className={`${th} text-right`}>Valor</th><th className={th}>Acréscimo (R$)</th><th className={th}>Desconto (R$)</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {itensDaCompra.map((x) => (
                <tr key={x.i}>
                  <td className="px-2 py-2 font-medium">{x.nome.toUpperCase()}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{brl(x.valor)}</td>
                  <td className="px-2 py-2"><Dinheiro className={`${inputCls} !w-28 !py-1.5`} inputMode="decimal" disabled={x.taxa} aria-label={`Acréscimo: ${x.nome}`} value={acrIt[x.i] ?? ""} onChange={(e) => setAcrIt({ ...acrIt, [x.i]: e.target.value.replace(/[^\d,]/g, "").slice(0, 10) })} /></td>
                  <td className="px-2 py-2"><Dinheiro className={`${inputCls} !w-28 !py-1.5`} inputMode="decimal" disabled={x.taxa} aria-label={`Desconto: ${x.nome}`} value={descIt[x.i] ?? ""} onChange={(e) => setDescIt({ ...descIt, [x.i]: e.target.value.replace(/[^\d,]/g, "").slice(0, 10) })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-3 py-2 text-[11px] text-slate-500">Taxas estaduais são repasse e não aceitam acréscimo nem desconto.</p>
        </div>
      )}

      <PagamentoEmEtapas total={total} value={pag} onChange={(p) => setPag({ ...pag, ...p })} hoje={HOJE} regras={regras} />

      {erros.length === 0 && (
        <div className="space-y-2">
          <button type="button" className={btn2Cls} onClick={() => setPrevia(!previa)}>{previa ? "Ocultar parcelas" : "Visualizar as cobranças desta negociação"}</button>
          {previa && (
            <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-900/[0.08]">
              <table className="w-full text-sm">
                <thead className="bg-slate-100"><tr><th className={th}>Cobrança</th><th className={th}>Vencimento</th><th className={`${th} text-right`}>Valor</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {previaNegociacao(linhas).map((x, k) => <tr key={k}><td className="px-2 py-2">{x.descricao}</td><td className="px-2 py-2">{data(x.vencimento)}</td><td className="px-2 py-2 text-right tabular-nums">{brl(x.valorCents)}</td></tr>)}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {temBaixa && erros.length === 0 && <p className="text-xs text-slate-600">A entrada é baixada no caixa ao confirmar. {aguarda ? <span className="text-amber-800">{pixNaHora ? "O cartão segue" : "Pix e cartão seguem"} a regra de baixa dos Meios de pagamento e podem ficar <strong>aguardando baixa</strong>.</span> : null}</p>}
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
        <Aviso msg={msg} />
        {erros.length === 0
          ? <button className={btnCls} onClick={confirmar}>{temBaixa ? "Confirmar e dar baixa" : "Confirmar negociação"}</button>
          : <p className="max-w-sm text-right text-xs text-slate-500">Para confirmar: {erros[0]}</p>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Caixa do aluno
export function TabFinanceiro({ aluno, aQuitar, onSairDaQuitacao, onIr }: { aluno: Aluno; aQuitar: string[]; onSairDaQuitacao: () => void; onIr: (aba: "lancamentos") => void }) {
  const { state } = useStore();
  const pendentes = state.vendas.filter((v) => v.alunoId === aluno.id && v.pagamentoPendente);
  return (
    <div className="space-y-4">
      {aQuitar.length > 0 && <QuitarParcelas ids={aQuitar} onFechar={onSairDaQuitacao} onVer={() => { onSairDaQuitacao(); onIr("lancamentos"); }} />}
      {pendentes.map((v) => <DefinirPagamento key={v.id} venda={v} />)}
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
