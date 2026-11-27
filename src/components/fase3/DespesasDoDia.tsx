"use client";
import { useState } from "react";
import { Dinheiro } from "@/components/Dinheiro";
import { Card, Mais } from "@/components/ui";
import { categoriasDespesa, definirGruposDespesa, despesasDoDia, gruposDespesa, lancarDespesaDoDia, nomeDaCategoria } from "@/domain/despesas";
import { HOJE } from "@/domain/relogio";
import type { GrupoDespesa } from "@/domain/types";
import { brl, parseBrl } from "@/lib/money";
import { Aviso, btn2Cls, btnCls, inputCls, nomeFunc, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "./shared";

const rotulo = "mb-1 block text-xs font-semibold text-slate-600";
let contador = 0;
const novoId = (prefixo: string) => `${prefixo}${Date.now().toString(36)}${(contador++).toString(36)}`;

/** Quanto dinheiro saiu do caixa hoje (lanche, café, compras pequenas), por tipo de despesa. */
export function DespesasDoDia({ caixaId, aberto, semLista }: { caixaId: string; aberto: boolean; semLista?: boolean }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [f, setF] = useState({ descricao: "", valor: "", categoriaId: "", recibo: true });
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const lista = despesasDoDia(state, caixaId, HOJE);
  const total = lista.reduce((a, m) => a + m.valorCents, 0);
  const grupos = gruposDespesa(state);

  const lancar = () => {
    const r = run((s) => lancarDespesaDoDia(s, { contaId: caixaId, categoriaId: f.categoriaId, descricao: f.descricao, valorCents: parseBrl(f.valor), hoje: HOJE, usuarioId: u.id, comprovante: f.recibo }));
    setMsg(r.ok ? { t: "Despesa lançada. Já saiu do caixa.", ok: true } : { t: r.erro, ok: false });
    if (r.ok) setF({ ...f, descricao: "", valor: "" });
  };

  return (
    <Card title={semLista ? "Lançar despesa" : "Despesas do dia"} action={total > 0 ? <span className="text-sm font-semibold tabular-nums">{brl(total)}</span> : undefined}>
      <div className="space-y-4">
        {semLista ? null : lista.length > 0 ? (
          <ul className="divide-y divide-slate-100 text-sm">
            {lista.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><span className="font-medium text-slate-800">{m.descricao}</span> <span className="text-xs text-slate-500">· {nomeDaCategoria(state, m.categoria)} · {nomeFunc(state, m.usuarioId)}</span></span>
                <strong className="tabular-nums text-red-700">− {brl(m.valorCents)}</strong>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-500">Nenhuma despesa hoje.</p>}
        {!aberto ? <p className="text-sm text-slate-500">Abra o caixa para lançar despesas.</p> : (
          <div className="flex flex-wrap items-end gap-2">
            <label className="block min-w-44 flex-1"><span className={rotulo}>O que foi?</span><input className={inputCls} maxLength={60} placeholder="Ex.: café e pão" value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></label>
            <label className="block"><span className={rotulo}>Valor</span><Dinheiro className={`${inputCls} !w-32`} aria-label="Valor da despesa" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></label>
            <label className="block"><span className={rotulo}>Tipo</span>
              <select className={`${inputCls} !w-52`} value={f.categoriaId} onChange={(e) => setF({ ...f, categoriaId: e.target.value })}>
                <option value="">Escolha…</option>
                {grupos.map((g) => <optgroup key={g.id} label={g.nome}>{g.categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</optgroup>)}
              </select>
            </label>
            <label className="flex items-center gap-2 pb-2 text-sm text-slate-700"><input type="checkbox" checked={f.recibo} onChange={(e) => setF({ ...f, recibo: e.target.checked })} /> Recibo no envelope</label>
            <button className={btnCls} disabled={!f.categoriaId || !f.descricao.trim() || parseBrl(f.valor) <= 0} onClick={lancar}>Lançar</button>
          </div>
        )}
        {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
        {u.gerencia && <EditorGrupos />}
      </div>
    </Card>
  );
}

/** Grupos e tipos de despesa da empresa: crie, renomeie ou apague. Tipo que já tem lançamento só pode ser renomeado. */
function EditorGrupos() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [grupos, setGrupos] = useState<GrupoDespesa[]>(() => gruposDespesa(state).map((g) => ({ ...g, categorias: g.categorias.map((c) => ({ ...c })) })));
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [novoGrupo, setNovoGrupo] = useState("");
  const alterarGrupo = (id: string, fn: (g: GrupoDespesa) => GrupoDespesa) => setGrupos(grupos.map((g) => (g.id === id ? fn(g) : g)));
  const salvar = () => {
    const r = run((s) => definirGruposDespesa(s, grupos, { usuarioId: u.id, hoje: HOJE }));
    setMsg(r.ok ? { t: "Grupos salvos.", ok: true } : { t: r.erro, ok: false });
  };
  const nTipos = categoriasDespesa(state).length;

  return (
    <Mais resumo={`Grupos e tipos de despesa (${grupos.length} grupos, ${nTipos} tipos)`}>
      <div className="space-y-4">
        <p className="text-xs text-slate-500">Monte do jeito da empresa. Os grupos aparecem juntos nos relatórios e no fluxo de caixa.</p>
        {grupos.map((g) => (
          <fieldset key={g.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-center gap-2">
              <input className={`${inputCls} !w-60 font-semibold`} aria-label="Nome do grupo" value={g.nome} onChange={(e) => alterarGrupo(g.id, (x) => ({ ...x, nome: e.target.value }))} />
              <button type="button" className={btn2Cls} onClick={() => setGrupos(grupos.filter((x) => x.id !== g.id))}>Apagar grupo</button>
            </div>
            <ul className="space-y-1.5 pl-1">
              {g.categorias.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-2">
                  <input className={`${inputCls} !w-52 !py-1.5`} aria-label={`Tipo em ${g.nome}`} value={c.nome} onChange={(e) => alterarGrupo(g.id, (x) => ({ ...x, categorias: x.categorias.map((y) => (y.id === c.id ? { ...y, nome: e.target.value } : y)) }))} />
                  <select className={`${inputCls} !w-44 !py-1.5`} aria-label={`Mover ${c.nome} para outro grupo`} value={g.id} onChange={(e) => setGrupos(grupos.map((x) => (x.id === g.id ? { ...x, categorias: x.categorias.filter((y) => y.id !== c.id) } : x.id === e.target.value ? { ...x, categorias: [...x.categorias, c] } : x)))}>
                    {grupos.map((x) => <option key={x.id} value={x.id}>{x.nome || "(sem nome)"}</option>)}
                  </select>
                  <button type="button" className="text-xs font-semibold text-red-700 hover:underline" onClick={() => alterarGrupo(g.id, (x) => ({ ...x, categorias: x.categorias.filter((y) => y.id !== c.id) }))}>Apagar</button>
                </li>
              ))}
            </ul>
            <button type="button" className={btn2Cls} onClick={() => alterarGrupo(g.id, (x) => ({ ...x, categorias: [...x.categorias, { id: novoId("c_"), nome: "" }] }))}>+ Novo tipo neste grupo</button>
          </fieldset>
        ))}
        <div className="flex flex-wrap items-end gap-2">
          <label className="block"><span className={rotulo}>Novo grupo</span><input className={`${inputCls} !w-60`} placeholder="Ex.: Gastos com eventos" value={novoGrupo} onChange={(e) => setNovoGrupo(e.target.value)} /></label>
          <button type="button" className={btn2Cls} disabled={!novoGrupo.trim()} onClick={() => { setGrupos([...grupos, { id: novoId("g_"), nome: novoGrupo.trim(), categorias: [] }]); setNovoGrupo(""); }}>Criar grupo</button>
        </div>
        <button type="button" className={btnCls} onClick={salvar}>Salvar grupos</button>
        {msg.t && <Aviso msg={msg.t} ok={msg.ok} />}
      </div>
    </Mais>
  );
}
