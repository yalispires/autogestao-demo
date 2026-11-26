"use client";
import { veUnidade } from "@/domain/permissoes";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Abas, Badge, Card, PageHeader } from "@/components/ui";
import { NOME_AREA } from "@/domain/auditoria";
import { PERIODOS, noPeriodo, periodo, type PeriodoId } from "@/domain/indicadores";
import { verificarInconsistencias, type Gravidade } from "@/domain/qualidade";
import { HOJE } from "@/domain/relogio";
import type { AreaAuditoria } from "@/domain/types";
import { brl } from "@/lib/money";
import { btn2Cls, inputCls, useAbrirFicha, useStore } from "@/components/fase2/store";

const dataHora = (x: string) => `${x.slice(8, 10)}/${x.slice(5, 7)} ${x.slice(11, 16)}`;
const TOM: Record<Gravidade, "alta" | "media" | "baixa"> = { alta: "alta", media: "media", baixa: "baixa" };
const lbl = "mb-1 block text-xs font-medium text-slate-600";

/** Auditoria (quem fez o quê, quando, antes e depois) e qualidade dos dados (incoerências que afetariam os relatórios). Só gestor e gerente. */
export function AuditoriaView() {
  const [aba, setAba] = useState<"auditoria" | "qualidade">("auditoria");
  const { state } = useStore();
  const n = verificarInconsistencias(state, HOJE).length;
  return (
    <div className="space-y-4">
      <PageHeader titulo="Auditoria e qualidade dos dados" subtitulo="O registro de cada operação financeira e os pontos que precisam de conferência antes dos relatórios." />
      <Abas label="Seção" value={aba} onChange={setAba} options={[{ id: "auditoria", label: "Registro de auditoria", icone: "file-signature" }, { id: "qualidade", label: `Qualidade dos dados${n ? ` (${n})` : ""}`, icone: "check-circle" }]} />
      {aba === "auditoria" ? <Registro /> : <Qualidade />}
    </div>
  );
}

function Registro() {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const abrirFicha = useAbrirFicha();
  const [f, setF] = useState({ periodo: "7d" as PeriodoId, de: HOJE, ate: HOJE, area: "" as AreaAuditoria | "", porId: "", busca: "" });
  const p = periodo(f.periodo, HOJE, { de: f.de, ate: f.ate });
  const nome = (id: string) => state.funcionarios.find((x) => x.id === id)?.nome.split(" ").slice(0, 2).join(" ") ?? state.alunos.find((a) => a.id === id)?.nome ?? id;
  const aluno = (id?: string) => (id ? state.alunos.find((a) => a.id === id) : undefined);
  const termo = f.busca.trim().toLowerCase();
  const regs = [...(state.auditoria ?? [])].reverse().filter((r) => noPeriodo(r.em, p) && veUnidade(state, u.id, r.unidade) && (!f.area || r.area === f.area) && (!f.porId || r.porId === f.porId)
    && (!termo || `${r.acao} ${r.resumo} ${r.refId} ${aluno(r.alunoId)?.nome ?? ""}`.toLowerCase().includes(termo)));
  const pessoas = [...new Set((state.auditoria ?? []).map((r) => r.porId))];
  const [limite, setLimite] = useState(100);
  return (
    <div className="space-y-4">
      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block"><span className={lbl}>Período</span><select className={inputCls} value={f.periodo} onChange={(e) => setF({ ...f, periodo: e.target.value as PeriodoId })}>{PERIODOS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
          {f.periodo === "personalizado" && <div className="grid grid-cols-2 gap-2"><label className="block"><span className={lbl}>De</span><input type="date" className={inputCls} value={f.de} onChange={(e) => setF({ ...f, de: e.target.value })} /></label><label className="block"><span className={lbl}>Até</span><input type="date" className={inputCls} value={f.ate} onChange={(e) => setF({ ...f, ate: e.target.value })} /></label></div>}
          <label className="block"><span className={lbl}>Área</span><select className={inputCls} value={f.area} onChange={(e) => setF({ ...f, area: e.target.value as AreaAuditoria | "" })}><option value="">Todas</option>{(Object.keys(NOME_AREA) as AreaAuditoria[]).map((a) => <option key={a} value={a}>{NOME_AREA[a]}</option>)}</select></label>
          <label className="block"><span className={lbl}>Quem fez</span><select className={inputCls} value={f.porId} onChange={(e) => setF({ ...f, porId: e.target.value })}><option value="">Todos</option>{pessoas.map((id) => <option key={id} value={id}>{nome(id)}</option>)}</select></label>
          <label className="block"><span className={lbl}>Buscar</span><input className={inputCls} placeholder="Aluno, ação, código…" value={f.busca} onChange={(e) => setF({ ...f, busca: e.target.value })} /></label>
        </div>
        <p className="mt-3 text-xs text-slate-500">{p.rotulo} · {regs.length} registro(s). O registro só cresce: ninguém edita nem apaga.</p>
      </Card>
      {regs.length === 0 ? (
        <Card><p className="text-sm text-slate-500">{(state.auditoria ?? []).length === 0 ? "Ainda não há operações registradas. A partir de agora, cada recebimento, pagamento, transferência, venda, renegociação e fechamento de caixa fica anotado aqui." : "Nenhum registro com esses filtros."}</p></Card>
      ) : (
        <Card>
          <ol className="divide-y divide-slate-100">
            {regs.slice(0, limite).map((r) => {
              const al = aluno(r.alunoId);
              return (
                <li key={r.id} className="grid gap-1 py-3 text-sm sm:grid-cols-[7.5rem_minmax(0,1fr)_auto] sm:gap-4">
                  <span className="tabular-nums text-slate-500">{dataHora(r.em)}<span className="block text-xs">{nome(r.porId)}</span></span>
                  <span className="min-w-0">
                    <span className="font-semibold text-slate-900">{r.acao}</span> <Badge tom="info">{NOME_AREA[r.area]}</Badge>
                    <span className="block text-slate-600">{r.resumo}</span>
                    {(r.antes || r.depois) && <span className="block text-xs text-slate-500">{r.antes ?? "—"} → <strong className="text-slate-700">{r.depois ?? "—"}</strong></span>}
                    <span className="block text-xs text-slate-400">{r.refId}{r.unidade ? ` · ${r.unidade}` : ""}{al ? <> · <button type="button" className="font-medium text-orange-700 underline" onClick={() => abrirFicha(al.id)}>{al.nome}</button></> : null}</span>
                  </span>
                  {r.valorCents !== undefined && <span className="font-semibold tabular-nums text-slate-900 sm:text-right">{brl(r.valorCents)}</span>}
                </li>
              );
            })}
          </ol>
          {regs.length > limite && <button type="button" className={`${btn2Cls} mt-3`} onClick={() => setLimite(limite + 100)}>Mostrar mais ({regs.length - limite})</button>}
        </Card>
      )}
    </div>
  );
}

function Qualidade() {
  const { state } = useStore();
  const abrirFicha = useAbrirFicha();
  const lista = verificarInconsistencias(state, HOJE);
  const [grav, setGrav] = useState<Gravidade | "">("");
  const vis = lista.filter((x) => !grav || x.gravidade === grav);
  const cont = (g: Gravidade) => lista.filter((x) => x.gravidade === g).length;
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          {([["", `Todas (${lista.length})`], ["alta", `Graves (${cont("alta")})`], ["media", `Atenção (${cont("media")})`], ["baixa", `Leves (${cont("baixa")})`]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={grav === id} onClick={() => setGrav(id)} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${grav === id ? "border-orange-500 bg-orange-500 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>{label}</button>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">Conferência automática dos registros. Nada é corrigido sozinho: cada item diz o que fazer. Enquanto houver itens graves, os relatórios podem mostrar números errados.</p>
      </Card>
      {vis.length === 0 ? (
        <Card><p className="flex items-center gap-2 text-sm text-emerald-700"><Icone nome="check-circle" className="h-5 w-5" /> {lista.length === 0 ? "Nenhuma inconsistência encontrada nos dados." : "Nada nesta gravidade."}</p></Card>
      ) : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {vis.map((x) => {
              const al = x.alunoId ? state.alunos.find((a) => a.id === x.alunoId) : undefined;
              return (
                <li key={x.id} className="space-y-1 py-3 text-sm">
                  <p className="flex flex-wrap items-center gap-2"><Badge tom={TOM[x.gravidade]}>{x.gravidade === "alta" ? "grave" : x.gravidade === "media" ? "atenção" : "leve"}</Badge><strong className="text-slate-900">{x.tipo}</strong>{x.unidade && <span className="text-xs text-slate-500">{x.unidade}</span>}</p>
                  <p className="text-slate-700">{x.descricao}</p>
                  <p className="text-xs text-slate-500">O que fazer: {x.sugestao}{al ? <> · <button type="button" className="font-medium text-orange-700 underline" onClick={() => abrirFicha(al.id)}>abrir ficha de {al.nome.split(" ")[0]}</button></> : null}</p>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
