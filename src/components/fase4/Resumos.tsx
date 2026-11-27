"use client";
import { IconeVeiculo } from "@/components/IconeVeiculo";
import Link from "next/link";
import { Circle, CircleCheck, CircleDot, CircleMinus } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { todasPendencias } from "@/domain/pendencias";
import { etapasDoAluno, type EstadoEtapa } from "@/domain/processo";
import { HOJE } from "@/domain/relogio";
import { addDays } from "@/lib/money";
import { useStore } from "@/components/fase2/store";
import { data, useUsuarioAtual } from "@/components/fase3/shared";
import { diaLabel, nomeCurto, nomeInstrutor } from "./shared";

/** Painel: as pendências mais urgentes do usuário (ou da empresa, para gerência), com atalho para a lista completa. */
export function PendenciasResumo({ max = 6 }: { max?: number }) {
  const { state } = useStore();
  const u = useUsuarioAtual();
  const todas = todasPendencias(state, HOJE);
  const minhas = u.gerencia ? todas : todas.filter((p) => p.responsavelId === u.id);
  return (
    <Card title={u.gerencia ? "Pendências da empresa" : "Minhas pendências"} action={<Link href={`/${u.perfil}/pendencias`} className="text-xs font-medium text-orange-700 underline">Ver todas ({minhas.length})</Link>}>
      {minhas.length === 0 && <p className="text-sm text-slate-500">Nada pendente.</p>}
      <ul className="divide-y divide-slate-100">
        {minhas.slice(0, max).map((p) => {
          const a = state.alunos.find((x) => x.id === p.alunoId);
          return (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div><p className="font-medium">{p.titulo}</p><p className="text-xs text-slate-500">{a ? `${a.nome} · ` : ""}{p.unidade.replace("Unidade ", "")} · prazo {data(p.prazo)}</p></div>
              <div className="flex gap-1.5"><Badge tom={p.prioridade}>{p.prioridade}</Badge>{p.prazo < HOJE && <Badge tom="alta">vencida</Badge>}</div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

const ICON: Record<EstadoEtapa, { I: typeof Circle; cls: string; nome: string }> = {
  feito: { I: CircleCheck, cls: "text-emerald-700", nome: "concluída" }, atual: { I: CircleDot, cls: "text-orange-700", nome: "próximo passo" },
  pendente: { I: Circle, cls: "text-slate-400", nome: "pendente" }, nao_aplica: { I: CircleMinus, cls: "text-slate-400", nome: "não se aplica" },
};
/** Etapas do processo do aluno, calculadas do que de fato aconteceu. */
export function EtapasAluno({ alunoId, titulo = "Etapa do meu processo", compacto }: { alunoId: string; titulo?: string; compacto?: boolean }) {
  const { state } = useStore();
  const etapas = etapasDoAluno(state, alunoId);
  if (etapas.length === 0) return compacto ? null : <Card title={titulo}><p className="text-sm text-slate-500">Sem matrícula completa.</p></Card>;
  const feitas = etapas.filter((e) => e.estado === "feito" || e.estado === "nao_aplica").length;
  const lista = (
    <ol className={compacto ? "flex flex-wrap gap-x-4 gap-y-1 text-xs" : "space-y-2 text-sm"}>
      {etapas.map((e) => (
        <li key={e.id} className="flex items-center gap-1.5" title={e.detalhe}>
          {(() => { const { I, cls, nome } = ICON[e.estado]; return <><I className={`${compacto ? "h-3.5 w-3.5" : "h-[18px] w-[18px]"} shrink-0 ${cls}`} aria-hidden /><span className="sr-only">{nome}: </span></>; })()}
          <span className={e.estado === "feito" || e.estado === "nao_aplica" ? "text-slate-500" : "font-medium"}>{e.nome}{e.detalhe && e.estado !== "nao_aplica" && !compacto ? <span className="text-xs font-normal text-slate-500"> — {e.detalhe}</span> : null}</span>
          {e.estado === "atual" && <Badge tom="marca">Próximo passo</Badge>}
        </li>
      ))}
    </ol>
  );
  if (compacto) return <div className="space-y-1"><p className="text-xs font-medium text-slate-600">Andamento do processo · {feitas} de {etapas.length}</p>{lista}</div>;
  return <Card title={titulo}>{lista}</Card>;
}

/** Aulas de um instrutor nos próximos dias (a visão completa do portal do instrutor é a Fase 5). */
export function AulasInstrutor({ instrutorId }: { instrutorId: string }) {
  const { state } = useStore();
  const ate = addDays(HOJE, 7);
  const aulas = state.agenda.aulas.filter((a) => a.instrutorId === instrutorId && a.status === "agendada" && a.data >= HOJE && a.data <= ate).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  const viagens = state.frota.viagens.filter((v) => v.status === "planejada" && v.motoristaIdaId === instrutorId && v.saida.slice(0, 10) >= HOJE && v.saida.slice(0, 10) <= ate);
  return (
    <Card title="Minha agenda (próximos 7 dias)">
      {aulas.length === 0 && viagens.length === 0 && <p className="text-sm text-slate-500">Sem aulas ou viagens agendadas.</p>}
      <ul className="divide-y divide-slate-100 text-sm">
        {viagens.map((v) => <li key={v.id} className="py-2"><IconeVeiculo tipo={state.frota.veiculos.find((x) => x.id === v.veiculoId)?.tipo} categoria={state.frota.veiculos.find((x) => x.id === v.veiculoId)?.categoria} className="mr-1.5 inline-block h-5 w-8 align-text-bottom text-orange-700" /><strong>{diaLabel(v.saida.slice(0, 10))} {v.saida.slice(11, 16)}</strong> · levar {nomeCurto(state.frota.veiculos.find((x) => x.id === v.veiculoId)!)} de {v.origem} para {v.destino} <span className="text-xs text-slate-500">(retorno: {v.meioRetorno.replace("_", " ")})</span></li>)}
        {aulas.map((a) => <li key={a.id} className="py-2"><strong>{diaLabel(a.data)} {a.hora}</strong> · {state.alunos.find((x) => x.id === a.alunoId)?.nome}<p className="text-xs text-slate-500">{nomeCurto(state.frota.veiculos.find((v) => v.id === a.veiculoId)!)} · {a.cidade}</p></li>)}
      </ul>
      <p className="mt-2 text-xs text-slate-500">Instrutor: {nomeInstrutor(state, instrutorId)}</p>
    </Card>
  );
}

