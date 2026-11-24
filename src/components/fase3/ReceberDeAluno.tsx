"use client";
import { useState } from "react";
import { Badge, Card, Chips } from "@/components/ui";
import { CampoBusca, MaisResultados, useBusca } from "@/components/Busca";
import { abertoRecebivel, pendenteDe } from "@/domain/finance";
import { HOJE } from "@/domain/relogio";
import { brl } from "@/lib/money";
import { btnCls, useStore } from "@/components/fase2/store";
import { ReceberPanel, data, nomeAluno } from "./shared";

const FILTROS = [{ id: "venc", label: "Vencidos" }, { id: "hoje", label: "Hoje" }, { id: "prox", label: "A vencer" }, { id: "todos", label: "Todos" }] as const;

/** Receber o pagamento de um aluno. Só aparece quando a pessoa vem do atalho "Receber pagamento" (no dia a dia o recebimento também sai da ficha do aluno). */
export function ReceberDeAluno() {
  const { state } = useStore();
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["id"]>("todos");
  const [abrir, setAbrir] = useState<string | null>(null);
  const abertos = state.fin.recebiveis.filter((r) => abertoRecebivel(r) - pendenteDe(state, r.id) > 0).filter((r) =>
    filtro === "todos" ? true : filtro === "venc" ? r.vencimento < HOJE : filtro === "hoje" ? r.vencimento === HOJE : r.vencimento > HOJE,
  ).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const busca = useBusca(abertos, (r) => { const a = state.alunos.find((x) => x.id === r.alunoId); return [a?.nome, a?.cpf, a?.codigo]; });
  return (
    <div className="space-y-3">
      <CampoBusca b={busca} placeholder="Nome, CPF ou ID do aluno" />
      <Card title="Receber de um aluno" action={<Chips small label="Filtro" value={filtro} onChange={setFiltro} options={FILTROS.map((f) => ({ id: f.id, label: f.label }))} />}>
        {busca.modo !== "curto" && busca.achados === 0 && <p className="text-sm text-slate-500">Nada neste filtro ou pesquisa.</p>}
        <ul className="divide-y divide-slate-100">
          {busca.visiveis.map((r) => (
            <li key={r.id} className="py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{nomeAluno(state, r.alunoId)} <span className="text-xs font-normal text-slate-500">{r.descricao}</span></p>
                  <p className="text-xs text-slate-500">vence {data(r.vencimento)} {r.vencimento < HOJE && <Badge tom="alta">vencida</Badge>}</p>
                </div>
                <div className="flex items-center gap-2"><strong>{brl(abertoRecebivel(r) - pendenteDe(state, r.id))}</strong><button className={btnCls} onClick={() => setAbrir(abrir === r.id ? null : r.id)}>Receber</button></div>
              </div>
              {abrir === r.id && <ReceberPanel r={r} onDone={() => setAbrir(null)} />}
            </li>
          ))}
        </ul>
        <MaisResultados b={busca} />
      </Card>
    </div>
  );
}
