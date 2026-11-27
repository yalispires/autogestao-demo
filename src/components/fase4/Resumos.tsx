"use client";
import { IconeVeiculo } from "@/components/IconeVeiculo";
import Link from "next/link";
import { Check } from "lucide-react";
import { IconeEtapa } from "@/components/ficha/IconeEtapa";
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

// cada etapa tem o seu desenho; a situação vem da cor, do selo no canto e do texto (nunca só da cor)
const SITUACAO: Record<EstadoEtapa, { nome: string; quadro: string; texto: string }> = {
  feito: { nome: "Concluída", quadro: "bg-emerald-100 text-emerald-800 [--furo:#d1fae5]", texto: "text-emerald-800" },
  atual: { nome: "Próximo passo", quadro: "bg-orange-700 text-white ring-4 ring-orange-200 [--furo:var(--marca-700)]", texto: "font-bold text-orange-800" },
  pendente: { nome: "Pendente", quadro: "border border-slate-300 bg-white text-slate-500", texto: "text-slate-500" },
  nao_aplica: { nome: "Não se aplica", quadro: "border border-dashed border-slate-300 bg-slate-50 text-slate-400 [--furo:#f6f8fa]", texto: "text-slate-500" },
};

/** Etapas do processo do aluno, calculadas do que de fato aconteceu: uma trilha em linha na tela larga, em coluna no celular. */
export function EtapasAluno({ alunoId, titulo = "Etapa do meu processo", compacto }: { alunoId: string; titulo?: string; compacto?: boolean }) {
  const { state } = useStore();
  const etapas = etapasDoAluno(state, alunoId);
  if (etapas.length === 0) return compacto ? null : <Card title={titulo}><p className="text-sm text-slate-500">Sem matrícula completa.</p></Card>;
  const feitas = etapas.filter((e) => e.estado === "feito" || e.estado === "nao_aplica").length;
  const trilha = (
    <ol aria-label="Andamento do processo, etapa por etapa" className={compacto ? "flex flex-col lg:grid lg:grid-cols-8" : "flex flex-col"}>
      {etapas.map((e, k) => {
        const s = SITUACAO[e.estado];
        const ligacao = e.estado === "feito" || e.estado === "nao_aplica" ? "bg-emerald-300" : "bg-slate-200";
        return (
          <li key={e.id} aria-current={e.estado === "atual" ? "step" : undefined} className={`relative flex gap-3 pb-4 last:pb-0 ${compacto ? "lg:flex-col lg:items-center lg:gap-1.5 lg:px-1 lg:pb-0 lg:text-center" : ""}`}>
            {k < etapas.length - 1 && <span aria-hidden className={`absolute left-6 top-12 bottom-0 w-0.5 ${ligacao} ${compacto ? "lg:bottom-auto lg:left-[calc(50%+1.75rem)] lg:top-6 lg:h-0.5 lg:w-[calc(100%-3.5rem)]" : ""}`} />}
            <span className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-xl ${s.quadro}`}>
              <IconeEtapa id={e.id} />
              {e.estado === "feito" && <span aria-hidden className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-emerald-700 text-white ring-2 ring-white"><Check className="h-3 w-3" strokeWidth={3.5} /></span>}
            </span>
            <span className="min-w-0">
              <span className={`block text-pretty leading-snug ${compacto ? "text-sm lg:text-xs" : "text-sm"} ${e.estado === "atual" ? "font-bold text-slate-900" : e.estado === "nao_aplica" ? "text-slate-500" : "font-semibold text-slate-700"}`}>{e.nome}</span>
              <span className={`block text-xs ${s.texto}`}>{s.nome}</span>
              {e.detalhe && e.estado !== "nao_aplica" && <span className={`block text-xs text-slate-500 ${compacto ? "lg:hidden" : ""}`}>{e.detalhe}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
  if (compacto) {
    const atual = etapas.find((e) => e.estado === "atual");
    return (
      <section aria-label="Andamento do processo" className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
        <p className="flex flex-wrap items-baseline justify-between gap-2"><strong className="text-base font-semibold text-apoio-800">Andamento do processo</strong><span className="text-sm text-slate-600">{feitas} de {etapas.length} etapas</span></p>
        {trilha}
        {atual && <p className="rounded-lg bg-orange-100 px-3 py-2 text-sm text-orange-900"><strong>Próximo passo:</strong> {atual.nome}{atual.detalhe ? `. ${atual.detalhe}` : ""}</p>}
      </section>
    );
  }
  return <Card title={titulo}>{trilha}</Card>;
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

