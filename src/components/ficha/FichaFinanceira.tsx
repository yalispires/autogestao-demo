"use client";
import { useRef, useState } from "react";
import { Icone } from "@/components/Icone";
import { Abas, Badge, Chips, Secao, Stepper } from "@/components/ui";
import { itensAtivos, resumoInclui } from "@/domain/catalogo";
import { calcularOrcamento, registrarVenda } from "@/domain/engine";
import { carteira, contratoVencido, enviarParaAssinatura, registrarAssinatura } from "@/domain/finance";
import { devolverCredito, registrarEntrega, removerCredito } from "@/domain/contratados";
import { HOJE, agoraTexto } from "@/domain/relogio";
import type { Aluno, FormaPagamento, GrupoCatalogo, LinhaItem, ServicoCredito, Venda } from "@/domain/types";
import { rotuloCambio, rotuloCategoria, rotuloModalidade } from "@/lib/categorias";
import { addDays, brl, parseBrl, toInput } from "@/lib/money";
import { definirNegociacao, previaNegociacao, totalLinhas, type LinhaNegociacao } from "@/domain/negociacao";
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
  const taxasDoAluno = vendas.flatMap((v) => v.itens.map((l) => ({ v, l, it: cat(l.itemId) })).filter((x) => x.it?.grupo === "taxa").map(({ v, l, it }) => ({ data: v.criadaEm, nome: `${l.qtd}x ${it!.nome}`, valor: it!.precoCents * l.qtd, repasse: state.fin.repasses.find((r) => r.vendaId === v.id)?.pago ? "pago" : "a repassar" })));
  const itensSemCredito = vendas.flatMap((v) => v.itens.map((l) => ({ v, l, it: cat(l.itemId) })).filter((x) => x.it && x.it.grupo !== "taxa" && x.it.grupo !== "pacote" && !(x.it.creditos?.length)).map(({ v, l, it }) => ({ data: v.criadaEm, nome: it!.nome, categoria: it!.categoria, qtd: l.qtd, material: !!it!.material })));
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
            <ul className="mt-1 list-disc pl-5 text-xs text-slate-600">{v.itens.map((l) => <li key={l.itemId}>{l.qtd}x {state.catalogo.find((c) => c.id === l.itemId)?.nome}</li>)}</ul>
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
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [sub, setSub] = useState<GrupoCatalogo>("pacote");
  const [cat, setCat] = useState("");
  const [escolhido, setEscolhido] = useState("");
  const [itens, setItens] = useState<LinhaItem[]>([]);
  const vendedores = state.funcionarios.filter((f) => f.ativo && f.cargo !== "instrutor");
  const [por, setPor] = useState(vendedores.some((f) => f.id === u.id) ? u.id : vendedores[0]?.id ?? "");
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
        <Secao titulo="Contratado por"><Chips small label="Contratado por" value={por} onChange={setPor} options={vendedores.map((f) => ({ id: f.id, label: f.nome }))} /></Secao>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3">
          <div><p className="text-2xl font-bold tabular-nums">{brl(total)}</p><p className="text-xs text-slate-500">A forma de pagamento você define no próximo passo (Caixa do aluno).</p></div>
          <button className={btnCls} disabled={itens.length === 0 || (!!pacote && !categoriaMat)} onClick={cadastrar}>Cadastrar</button>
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
type Linha = { id: number; valor: string; forma: FormaPagamento; venc: string; parcelas: string; baixar: boolean };
const FORMAS_LINHA: { id: FormaPagamento; label: string }[] = [{ id: "dinheiro", label: "Dinheiro" }, { id: "cartao", label: "Cartão" }, { id: "pix", label: "Pix" }, { id: "promissoria", label: "Promissória" }];
const th = "px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500";
const Faixa = ({ children }: { children: React.ReactNode }) => <p className="rounded-lg bg-slate-200/70 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-slate-700">{children}</p>;

export function DefinirPagamento({ venda }: { venda: Venda }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const proximo = useRef(2);
  const [acrIt, setAcrIt] = useState<Record<number, string>>({});
  const [descIt, setDescIt] = useState<Record<number, string>>({});
  const [linhas, setLinhas] = useState<Linha[]>([{ id: 1, valor: toInput(venda.comercialCents + venda.taxasCents), forma: "dinheiro", venc: HOJE, parcelas: "1", baixar: true }]);
  const [previa, setPrevia] = useState(false);
  const [msg, setMsg] = useState("");

  const itensDaCompra = venda.itens.map((l, i) => { const c = state.catalogo.find((x) => x.id === l.itemId); return { i, nome: c?.nome ?? l.itemId, taxa: c?.grupo === "taxa", qtd: l.qtd, valor: (c?.precoCents ?? 0) * l.qtd }; });
  const acrescimo = itensDaCompra.reduce((s, x) => s + (x.taxa ? 0 : parseBrl(acrIt[x.i] ?? "")), 0);
  const desconto = itensDaCompra.reduce((s, x) => s + (x.taxa ? 0 : parseBrl(descIt[x.i] ?? "")), 0);
  const comercial = venda.comercialCents + acrescimo - desconto;
  const total = comercial + venda.taxasCents;
  const doForm = linhas.map((l): LinhaNegociacao => ({ valorCents: parseBrl(l.valor), forma: l.forma, vencimento: l.venc, parcelas: l.forma === "promissoria" ? Number(l.parcelas) : undefined, baixar: l.forma !== "promissoria" && l.baixar }));
  const entrada = doForm.filter((l) => l.forma !== "promissoria" && l.baixar && l.vencimento <= HOJE).reduce((s, l) => s + l.valorCents, 0);
  const faltam = total - totalLinhas(doForm);
  const setL = (id: number, patch: Partial<Linha>) => setLinhas((cur) => cur.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const adicionar = () => setLinhas((cur) => [...cur, { id: proximo.current++, valor: faltam > 0 ? toInput(faltam) : "", forma: "cartao", venc: HOJE, parcelas: "3", baixar: true }]);
  const modelo = (m: "avista" | "prom" | "entrada") => {
    if (m === "avista") setLinhas([{ id: proximo.current++, valor: toInput(total), forma: "dinheiro", venc: HOJE, parcelas: "1", baixar: true }]);
    if (m === "prom") setLinhas([{ id: proximo.current++, valor: toInput(total), forma: "promissoria", venc: addDays(HOJE, 30), parcelas: "3", baixar: false }]);
    if (m === "entrada") setLinhas([{ id: proximo.current++, valor: toInput(Math.round(total * 0.3)), forma: "dinheiro", venc: HOJE, parcelas: "1", baixar: true }, { id: proximo.current++, valor: toInput(total - Math.round(total * 0.3)), forma: "promissoria", venc: addDays(HOJE, 30), parcelas: "3", baixar: false }]);
  };
  const confirmar = () => {
    const r = run((s) => definirNegociacao(s, venda.id, { acrescimoCents: acrescimo, descontoCents: desconto, linhas: doForm, usuarioId: u.id, hoje: HOJE }));
    setMsg(r.ok ? "" : r.erro);
  };
  const temBaixa = doForm.some((l) => l.baixar && l.vencimento <= HOJE);
  const pixCartao = doForm.some((l) => l.baixar && l.vencimento <= HOJE && (l.forma === "pix" || l.forma === "cartao"));
  const fechado = faltam === 0 && total > 0;
  const restante = total - entrada;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-900/[0.04] sm:p-5">
      <Faixa>Caixa do aluno</Faixa>
      <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-900/[0.08]">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="bg-slate-100"><tr><th className={th}>Serviço / item de serviço</th><th className={th}>Dt contratação</th><th className={`${th} text-right`}>Valor total</th><th className={th}>Acréscimo (R$)</th><th className={th}>Desconto (R$)</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {itensDaCompra.map((x) => (
              <tr key={x.i}>
                <td className="px-2 py-2"><span className="font-medium">({x.qtd} unidade{x.qtd > 1 ? "s" : ""}) — {x.nome.toUpperCase()}</span>{x.taxa && <span className="block text-[11px] text-slate-500">Taxa: repasse ao órgão, sem acréscimo ou desconto</span>}</td>
                <td className="whitespace-nowrap px-2 py-2">{data(venda.criadaEm)}</td>
                <td className="px-2 py-2 text-right font-semibold tabular-nums">{brl(x.valor)}</td>
                <td className="px-2 py-2"><input className={`${inputCls} !w-28 !py-1.5`} inputMode="decimal" disabled={x.taxa} aria-label={`Acréscimo: ${x.nome}`} value={acrIt[x.i] ?? ""} onChange={(e) => setAcrIt({ ...acrIt, [x.i]: e.target.value.replace(/[^\d,]/g, "").slice(0, 10) })} /></td>
                <td className="px-2 py-2"><input className={`${inputCls} !w-28 !py-1.5`} inputMode="decimal" disabled={x.taxa} aria-label={`Desconto: ${x.nome}`} value={descIt[x.i] ?? ""} onChange={(e) => setDescIt({ ...descIt, [x.i]: e.target.value.replace(/[^\d,]/g, "").slice(0, 10) })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="flex flex-wrap items-baseline gap-x-3 text-sm">
        <span>Total da compra <strong className="tabular-nums">{brl(total)}</strong></span>
        <span className="text-xs text-slate-500">(total + acréscimo − desconto − entrada) a receber depois:</span>
        <span className={`text-2xl font-extrabold tabular-nums ${restante === 0 ? "text-emerald-600" : "text-red-600"}`}>{brl(restante)}</span>
      </p>

      <div className="space-y-3 rounded-2xl border border-slate-200 p-3 sm:p-4">
        <Faixa>Simulação de pagamento</Faixa>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
          <span>Acréscimo(s): <strong className="tabular-nums">{brl(acrescimo)}</strong></span>
          <span>Desconto(s): <strong className="tabular-nums">{brl(desconto)}</strong></span>
          <span className="flex flex-wrap items-center gap-2 text-xs"><span className="font-semibold text-slate-600">Modelo rápido:</span>
            <button type="button" className={`${btn2Cls} !py-1 !text-xs`} onClick={() => modelo("avista")}>À vista</button>
            <button type="button" className={`${btn2Cls} !py-1 !text-xs`} onClick={() => modelo("entrada")}>Promissória com entrada</button>
            <button type="button" className={`${btn2Cls} !py-1 !text-xs`} onClick={() => modelo("prom")}>Promissória</button>
          </span>
        </div>

        <Faixa>Negociação a ser recebida</Faixa>
        <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-900/[0.08]">
          <table className="w-full min-w-[44rem] text-sm">
            <thead className="bg-slate-100"><tr><th className={th}>Entrada</th><th className={th}>Valor (R$)</th><th className={th}>Forma</th><th className={th}>Plano de pagamento</th><th className={th}>Primeiro venc.</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {linhas.map((l) => (
                <tr key={l.id}>
                  <td className="px-2 py-2"><input type="checkbox" className="h-4 w-4 accent-orange-600" title="Receber agora (dar baixa no caixa)" aria-label="Receber agora" checked={l.forma !== "promissoria" && l.baixar && l.venc <= HOJE} disabled={l.forma === "promissoria" || l.venc > HOJE} onChange={(e) => setL(l.id, { baixar: e.target.checked })} /></td>
                  <td className="px-2 py-2"><input className={`${inputCls} !w-28 !py-1.5`} inputMode="decimal" aria-label="Valor" value={l.valor} onChange={(e) => setL(l.id, { valor: e.target.value.replace(/[^\d,]/g, "").slice(0, 10) })} /></td>
                  <td className="px-2 py-2"><select className={`${inputCls} !w-36 !py-1.5`} aria-label="Forma" value={l.forma} onChange={(e) => { const forma = e.target.value as FormaPagamento; setL(l.id, { forma, baixar: forma !== "promissoria" && l.venc <= HOJE, venc: forma === "promissoria" && l.venc <= HOJE ? addDays(HOJE, 30) : l.venc }); }}>{FORMAS_LINHA.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></td>
                  <td className="px-2 py-2">
                    {l.forma === "promissoria"
                      ? <select className={`${inputCls} !w-28 !py-1.5`} aria-label="Parcelas" value={l.parcelas} onChange={(e) => setL(l.id, { parcelas: e.target.value })}>{["1", "2", "3", "4", "5", "6", "8", "10", "12"].map((x) => <option key={x} value={x}>{x}x</option>)}</select>
                      : <span className="text-slate-400">---</span>}
                  </td>
                  <td className="px-2 py-2"><input className={`${inputCls} !w-40 !py-1.5`} type="date" aria-label="Primeiro vencimento" value={l.venc} onChange={(e) => setL(l.id, { venc: e.target.value, baixar: l.forma !== "promissoria" && e.target.value <= HOJE ? l.baixar : false })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn2Cls} onClick={adicionar}>Adicionar mais</button>
            <button type="button" className={btn2Cls} disabled={linhas.length < 2} onClick={() => setLinhas((cur) => cur.slice(0, -1))}>Remover</button>
            <button type="button" className={btn2Cls} onClick={() => setPrevia(!previa)}>{previa ? "Ocultar parcelas" : "Visualizar parcela(s) desta negociação"}</button>
          </div>
          <p className={`rounded-xl px-3 py-1.5 text-sm font-semibold tabular-nums ${fechado ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>{fechado ? "Tudo distribuído" : faltam > 0 ? `Falta distribuir ${brl(faltam)}` : `Passou ${brl(-faltam)}`}</p>
        </div>
        {previa && (
          <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-900/[0.08]">
            <table className="w-full text-sm">
              <thead className="bg-slate-100"><tr><th className={th}>Cobrança</th><th className={th}>Vencimento</th><th className={`${th} text-right`}>Valor</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {previaNegociacao(doForm.filter((l) => l.valorCents > 0 && l.vencimento)).map((x, k) => <tr key={k}><td className="px-2 py-2">{x.descricao}</td><td className="px-2 py-2">{data(x.vencimento)}</td><td className="px-2 py-2 text-right tabular-nums">{brl(x.valorCents)}</td></tr>)}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {temBaixa && <p className="text-xs text-slate-600">As linhas marcadas em “Entrada” são baixadas no caixa ao confirmar. {pixCartao ? <span className="text-amber-800">Pix e cartão ficam <strong>aguardando confirmação</strong> e só entram no saldo depois de conferidos.</span> : null}</p>}
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
        <Aviso msg={msg} />
        <button className={btnCls} disabled={!fechado} onClick={confirmar}>{temBaixa ? "Confirmar e dar baixa" : "Confirmar negociação"}</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Caixa do aluno
export function TabFinanceiro({ aluno, onIr }: { aluno: Aluno; onIr: (aba: "lancamentos") => void }) {
  const { state } = useStore();
  const pendentes = state.vendas.filter((v) => v.alunoId === aluno.id && v.pagamentoPendente);
  return (
    <div className="space-y-4">
      {pendentes.map((v) => <DefinirPagamento key={v.id} venda={v} />)}
      {pendentes.length === 0 && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-5 py-8 text-center">
          <p className="text-sm font-semibold text-slate-700">Nenhuma compra aguardando negociação.</p>
          <p className="text-xs text-slate-500">Para vender, use “Comprar serviços”. As parcelas e recebimentos ficam na aba Financeiro.</p>
          <button className={btn2Cls} onClick={() => onIr("lancamentos")}>Ver financeiro</button>
        </div>
      )}
      <p className="text-xs text-slate-500">Valores pendentes de confirmação não entram no caixa nem liberam créditos. Para renegociar dívidas vencidas, use Financeiro → A receber.</p>
    </div>
  );
}
