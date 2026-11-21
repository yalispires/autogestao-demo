"use client";
import { useState } from "react";
import { Card } from "@/components/ui";
import { anotarAluno } from "@/domain/cadastro";
import { HOJE } from "@/domain/relogio";
import type { Aluno } from "@/domain/types";
import { Aviso, btnCls, inputCls, nomeFunc, useStore } from "@/components/fase2/store";
import { data, useUsuarioAtual } from "@/components/fase3/shared";

const th = "px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500";

/** Histórico com o aluno: anotações internas com data e quem anotou. */
export function Anotacoes({ aluno, titulo = "Anotações" }: { aluno: Aluno; titulo?: string }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const [nota, setNota] = useState("");
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const lista = [...(aluno.anotacoes ?? [])].reverse();
  return (
    <Card title={titulo}>
      <div className="space-y-2">
        <textarea className={`${inputCls} h-24 resize-none`} maxLength={500} placeholder="Escreva uma observação sobre o aluno…" value={nota} onChange={(e) => setNota(e.target.value)} aria-label="Anotação" />
        <div className="flex flex-wrap items-center gap-3">
          <button className={btnCls} disabled={nota.trim().length < 3} onClick={() => { const r = run((s) => anotarAluno(s, aluno.id, nota, u.id, HOJE)); setMsg({ t: r.ok ? "Anotação cadastrada." : r.erro, ok: r.ok }); if (r.ok) setNota(""); }}>Cadastrar observação</button>
          <Aviso msg={msg.t} ok={msg.ok} />
        </div>
      </div>
      <div className="mt-3 overflow-x-auto rounded-2xl ring-1 ring-slate-900/[0.06]">
        <table className="w-full text-sm">
          <thead className="bg-slate-50"><tr><th className={th}>Data</th><th className={th}>Anotação</th><th className={th}>Anotado por</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {lista.length === 0 && <tr><td colSpan={3} className="px-2 py-3 text-center text-slate-400">Nenhuma anotação.</td></tr>}
            {lista.map((n, i) => <tr key={i}><td className="whitespace-nowrap px-2 py-2">{data(n.em)}</td><td className="px-2 py-2">{n.texto}</td><td className="px-2 py-2">{nomeFunc(state, n.porId)}</td></tr>)}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
