"use client";
import { matriculaEmAberto } from "@/domain/types";
import { Badge, Card, PageHeader } from "@/components/ui";
import { CampoBusca, MaisResultados, useBusca } from "@/components/Busca";
import { FichaAluno } from "@/components/ficha/FichaAluno";
import { formatCpf } from "@/lib/money";
import { useStore } from "./store";

export function AlunosView() {
  const { state, fichaAlunoId: sel, setFichaAlunoId: setSel } = useStore(); // a ficha também abre pela pesquisa global
  const b = useBusca(state.alunos, (a) => [a.nome, a.nomeSocial, a.cpf, a.codigo, a.telefone]);
  const busca = { ...b, setQ: (v: string) => { b.setQ(v); setSel(null); } }; // nova pesquisa fecha a ficha aberta
  const aluno = state.alunos.find((a) => a.id === sel);

  return (
    <div className="space-y-4">
      <PageHeader titulo="Alunos e matrículas" />
      <CampoBusca b={busca} placeholder="Nome, CPF ou ID do aluno" />
      {aluno ? (
        <FichaAluno key={aluno.id} aluno={aluno} onFechar={() => setSel(null)} />
      ) : b.modo !== "curto" && (
        <Card title={`Alunos (${b.achados})`}>
          {b.achados === 0 && <p className="text-sm text-slate-500">Ninguém encontrado.</p>}
          <ul className="divide-y divide-slate-100 text-sm">
            {b.visiveis.map((a) => {
              const m = state.matriculas.find((x) => x.alunoId === a.id && matriculaEmAberto(x));
              return (
                <li key={a.id}>
                  <button className="flex w-full flex-wrap items-center justify-between gap-2 py-2.5 text-left hover:bg-slate-50" onClick={() => setSel(a.id)}>
                    <span><strong>{a.nome}</strong> <span className="font-mono text-xs text-slate-500">{a.codigo}</span><span className="block text-xs text-slate-500">{formatCpf(a.cpf)} · {a.unidade}</span></span>
                    {m ? <Badge tom="ok">Cat. {m.categoria} · ativa</Badge> : <Badge tom="baixa">sem matrícula</Badge>}
                  </button>
                </li>
              );
            })}
          </ul>
          <MaisResultados b={b} />
          <p className="mt-2 text-xs text-slate-500">Toque em um nome para abrir a ficha completa.</p>
        </Card>
      )}
    </div>
  );
}
