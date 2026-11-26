"use client";
import { Dinheiro } from "@/components/Dinheiro";
import { useState } from "react";
import { Card, Chips, PageHeader, Secao, Stepper } from "@/components/ui";
import { unidadesLista } from "@/domain/cadastro";
import { itensAtivos, resumoInclui } from "@/domain/catalogo";
import { ALCADA_DESCONTO_PCT, calcularOrcamento, registrarVenda } from "@/domain/engine";
import { HOJE } from "@/domain/relogio";
import type { GrupoCatalogo, LinhaItem } from "@/domain/types";
import { attrsCpf, attrsTelefone, maskCpf, maskTelefone } from "@/lib/mask";
import { brl, parseBrl, primeiroNome, toInput } from "@/lib/money";
import { SeletorAluno } from "@/components/fase4/shared";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { DefinirPagamento } from "@/components/ficha/FichaFinanceira";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "./store";

/**
 * Venda rápida: serviço avulso ou taxa, sem matrícula completa. A autoria detalhada fica só com gestor/gerente.
 * Abre só com a primeira pergunta; cada parte aparece quando a anterior está respondida.
 */
export function VendaRapidaView() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const vendedores = state.funcionarios.filter((x) => x.ativo && x.cargo !== "instrutor");
  const [quem, setQuem] = useState<"cadastrado" | "novo" | "">("");
  const [alunoId, setAlunoId] = useState("");
  const [novo, setNovo] = useState({ nome: "", cpf: "", telefone: "", unidade: "" });
  const [sub, setSub] = useState<GrupoCatalogo | "">("");
  const [escolhido, setEscolhido] = useState("");
  const [itens, setItens] = useState<LinhaItem[]>([]);
  const [por, setPor] = useState(""); // obrigatório e sem escolha prévia: quem vendeu é sempre informado
  const [descModo, setDescModo] = useState<"0" | "5" | "10" | "outro">("0");
  const [desconto, setDesconto] = useState("");
  const [aprovador, setAprovador] = useState("");
  const [msg, setMsg] = useState("");
  const [feita, setFeita] = useState<string | null>(null);

  const item = (id: string) => state.catalogo.find((c) => c.id === id);
  const lista = sub ? itensAtivos(state, sub).filter((c) => sub === "avulso" || c.tipoVenda === "venda_rapida") : [];
  const setQtd = (itemId: string, qtd: number) => setItens((cur) => qtd <= 0 ? cur.filter((x) => x.itemId !== itemId) : cur.some((x) => x.itemId === itemId) ? cur.map((x) => x.itemId === itemId ? { ...x, qtd } : x) : [...cur, { itemId, qtd }]);
  const cargo = state.funcionarios.find((x) => x.id === por)?.cargo ?? "atendente";
  const bruto = calcularOrcamento(state, itens, parseBrl(desconto), 0, 1, cargo);
  const meuCargo = state.funcionarios.find((x) => x.id === u.id)?.cargo ?? "atendente";
  const calc = { ...bruto, precisaAprovacao: bruto.precisaAprovacao || bruto.desconto > Math.floor((bruto.comercial * ALCADA_DESCONTO_PCT[meuCargo]) / 100) };
  const pct = (p: number) => toInput(Math.round((calc.comercial * p) / 100));
  const existente = state.alunos.find((a) => a.id === alunoId);
  const pessoa = quem === "cadastrado"
    ? (existente ? { nome: existente.nome, cpf: existente.cpf, telefone: existente.telefone, unidade: existente.unidade } : null)
    : quem === "novo" && novo.nome.trim().length >= 3 && novo.cpf.length >= 14 && novo.unidade ? { nome: novo.nome, cpf: novo.cpf, telefone: novo.telefone, unidade: novo.unidade } : null;
  const pronto = !!pessoa && itens.length > 0 && !!por;

  const escolherDesconto = (m: "0" | "5" | "10" | "outro") => { setDescModo(m); setDesconto(m === "0" ? "" : m === "outro" ? "" : pct(Number(m))); setAprovador(""); };
  const registrar = () => {
    if (!pessoa) return;
    const r = run((s) => registrarVenda(s, {
      tipo: "venda_rapida", aluno: pessoa, itens, descontoCents: parseBrl(desconto), negociadorId: por, participantesIds: [], operadorId: u.id, caixaId: u.id,
      hoje: HOJE, unidade: pessoa.unidade, aprovadorId: aprovador || undefined, aguardarPagamento: true,
    }));
    if (!r.ok) { setMsg(r.erro); return; }
    setMsg(""); setFeita(r.id ?? null);
  };
  const reiniciar = () => {
    setFeita(null); setPor(""); setItens([]); setDesconto(""); setDescModo("0"); setAprovador(""); setEscolhido(""); setSub(""); setQuem(""); setAlunoId(""); setNovo({ nome: "", cpf: "", telefone: "", unidade: "" }); setMsg("");
  };
  const vendaFeita = feita ? state.vendas.find((v) => v.id === feita) : null;

  if (vendaFeita) {
    return (
      <div className="space-y-4">
        <PageHeader titulo="Venda rápida" subtitulo="Compra registrada. Agora defina como será paga." />
        {vendaFeita.pagamentoPendente
          ? <DefinirPagamento venda={vendaFeita} />
          : <Card><p className="text-sm text-emerald-800">Pagamento definido: as cobranças foram geradas. O recebimento é confirmado no caixa.</p></Card>}
        <button className={btnCls} onClick={reiniciar}>Nova venda rápida</button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader titulo="Venda rápida" subtitulo="Serviço avulso ou taxa, sem matrícula completa. Para pacote use “Matrícula completa”." />
      <Card>
        <div className="space-y-5">
          {/* 1 — quem compra */}
          <Secao n={1} titulo="Quem está comprando?">
            <Chips label="Tipo de cliente" value={quem || null} onChange={(v) => { setQuem(v); setAlunoId(""); }} options={[{ id: "cadastrado", label: "Aluno já cadastrado" }, { id: "novo", label: "Pessoa nova" }]} />
            {quem === "cadastrado" && <SeletorAluno alunoId={alunoId} onChange={setAlunoId} />}
            {quem === "novo" && (<>
              <div className="grid gap-2 sm:grid-cols-3">
                <input className={inputCls} placeholder="Nome" aria-label="Nome" maxLength={80} value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
                <input className={inputCls} {...attrsCpf} aria-label="CPF" value={novo.cpf} onChange={(e) => setNovo({ ...novo, cpf: maskCpf(e.target.value) })} />
                <input className={inputCls} {...attrsTelefone} aria-label="Telefone" value={novo.telefone} onChange={(e) => setNovo({ ...novo, telefone: maskTelefone(e.target.value) })} />
              </div>
              <Chips label="Unidade" value={novo.unidade || null} onChange={(v) => setNovo({ ...novo, unidade: v })} options={unidadesLista(state)} />
            </>)}
          </Secao>

          {/* 2 — o que vende (só depois de saber quem compra) */}
          {pessoa && (
            <Secao n={2} titulo="O que está vendendo?">
              <Chips label="Tipo de item" value={sub || null} onChange={(s) => { setSub(s); setEscolhido(""); }} options={[{ id: "avulso" as GrupoCatalogo, label: "Item de serviço" }, { id: "taxa" as GrupoCatalogo, label: "Taxa estadual" }]} />
              {sub && (
                <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <label className="block text-xs font-medium text-slate-500">{sub === "avulso" ? "Item de serviço" : "Taxa"}
                    <select className={`${inputCls} mt-1`} value={escolhido} onChange={(e) => setEscolhido(e.target.value)} disabled={lista.length === 0}>
                      <option value="">{lista.length === 0 ? "Nenhum item cadastrado" : "Selecione…"}</option>
                      {lista.map((c) => <option key={c.id} value={c.id}>{c.nome.toUpperCase()}{c.categoria ? ` / Categoria: ${c.categoria}` : ""} — {brl(c.precoCents)}</option>)}
                    </select>
                  </label>
                  <button className={btnCls} disabled={!escolhido} onClick={() => { setQtd(escolhido, (itens.find((i) => i.itemId === escolhido)?.qtd ?? 0) + 1); setEscolhido(""); }}>Adicionar</button>
                </div>
              )}
              {itens.length > 0 && (
                <ul className="divide-y divide-slate-200/70 rounded-2xl bg-slate-50/80 px-4 text-sm ring-1 ring-slate-900/[0.05]">
                  {itens.map((l) => { const c = item(l.itemId); return (
                    <li key={l.itemId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span className="min-w-0 flex-1"><span className="font-medium">{c?.nome}</span>{c?.creditos?.length ? <span className="block text-[11px] text-slate-500">Inclui: {resumoInclui(c)}</span> : null}</span>
                      <Stepper nome={c?.nome ?? "item"} value={l.qtd} onChange={(q) => setQtd(l.itemId, q)} />
                      <span className="w-24 text-right font-medium tabular-nums">{brl((c?.precoCents ?? 0) * l.qtd)}</span>
                      <button type="button" className="text-xs text-red-600 hover:underline" onClick={() => setQtd(l.itemId, 0)}>Remover</button>
                    </li>); })}
                </ul>
              )}
            </Secao>
          )}

          {/* 3 e 4 — quem vendeu e desconto (só depois de ter itens) */}
          {pessoa && itens.length > 0 && (<>
            <Secao n={3} titulo="Contratado por *">
              <Chips label="Contratado por" value={por || null} onChange={setPor} options={vendedores.map((x) => ({ id: x.id, label: primeiroNome(x.nome) }))} />
            </Secao>
            <Secao n={4} titulo="Desconto (opcional)">
              <div className="flex flex-wrap items-end gap-3">
                <Chips label="Desconto" value={descModo} onChange={escolherDesconto} options={[{ id: "0", label: "Sem desconto" }, { id: "5", label: `5% (${brl(parseBrl(pct(5)))})` }, { id: "10", label: `10% (${brl(parseBrl(pct(10)))})` }, { id: "outro", label: "Outro valor" }]} />
                {descModo === "outro" && <Dinheiro className={`${inputCls} !w-32`} placeholder="R$" aria-label="Desconto em reais" inputMode="decimal" value={desconto} onChange={(e) => setDesconto(e.target.value.replace(/[^\d,]/g, "").slice(0, 10))} />}
              </div>
              {calc.precisaAprovacao && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3">
                  <p className="mb-2 text-sm text-amber-900">Desconto acima da sua alçada: quem aprova?</p>
                  <Chips label="Aprovador" value={aprovador || null} onChange={setAprovador} options={state.funcionarios.filter((x) => x.ativo && (x.cargo === "gerente" || x.cargo === "gestor")).map((x) => ({ id: x.id, label: primeiroNome(x.nome) }))} />
                </div>
              )}
            </Secao>
          </>)}
        </div>

        {pessoa && itens.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div><p className="text-2xl font-bold tabular-nums">{brl(calc.total)}</p><p className="text-xs text-slate-500">{calc.taxas ? `Serviços ${brl(calc.comercialLiquido)} + taxas ${brl(calc.taxas)} · ` : ""}A forma de pagamento é o próximo passo.</p></div>
            <div className="flex flex-wrap items-center gap-2">{!por && <span className="text-xs text-slate-600">Selecione quem vendeu para registrar.</span>}<button className={btn2Cls} onClick={reiniciar}>Limpar</button><button className={btnCls} disabled={!pronto || (calc.precisaAprovacao && !aprovador)} onClick={registrar}>Registrar venda</button></div>
          </div>
        )}
        <div className="mt-3"><Aviso msg={msg} /></div>
      </Card>
    </div>
  );
}
