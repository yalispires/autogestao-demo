"use client";
// O que se precisa saber do aluno antes de abrir qualquer aba: dinheiro, aulas, próximos compromissos e o próximo passo.
import { CalendarClock, ClipboardCheck, Flag, Ticket, Wallet } from "lucide-react";
import { useStore } from "@/components/fase2/store";
import { data } from "@/components/fase3/shared";
import { abertoRecebivel, carteira } from "@/domain/finance";
import { etapasDoAluno } from "@/domain/processo";
import { HOJE } from "@/domain/relogio";
import type { Aluno } from "@/domain/types";
import { brl } from "@/lib/money";

export type AbaDestino = "financeiro" | "lancamentos" | "contratado" | "pratica" | "exames";

export function ResumoDaFicha({ aluno, onIr }: { aluno: Aluno; onIr: (aba: AbaDestino) => void }) {
  const { state } = useStore();
  const abertas = state.fin.recebiveis.filter((r) => r.alunoId === aluno.id && !r.substituidoPor && !r.cancelado && abertoRecebivel(r) > 0);
  const vencido = abertas.filter((r) => r.vencimento < HOJE).reduce((a, r) => a + abertoRecebivel(r), 0);
  const aberto = abertas.reduce((a, r) => a + abertoRecebivel(r), 0);
  const semPagamento = state.vendas.some((v) => v.alunoId === aluno.id && v.pagamentoPendente);
  const aulas = carteira(state, aluno.id).filter((l) => l.servico === "aula_pratica");
  const disponiveis = aulas.reduce((a, l) => a + l.disponivel, 0), aguardando = aulas.reduce((a, l) => a + l.bloqueado, 0);
  const aula = state.agenda.aulas.filter((a) => a.alunoId === aluno.id && a.status === "agendada" && a.data >= HOJE).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora))[0];
  const exame = state.agenda.exames.filter((e) => e.alunoId === aluno.id && e.status === "marcado" && e.data >= HOJE).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora))[0];
  const passo = etapasDoAluno(state, aluno.id).find((e) => e.estado === "atual");

  const itens: { id: string; rotulo: string; valor: string; nota: string; icone: typeof Wallet; aba: AbaDestino; tom?: "alerta" | "atencao" }[] = [
    semPagamento ? { id: "fin", rotulo: "Financeiro", valor: "Definir pagamento", nota: "há compra no Caixa do aluno", icone: Wallet, aba: "financeiro", tom: "atencao" }
      : vencido > 0 ? { id: "fin", rotulo: "Em atraso", valor: brl(vencido), nota: `de ${brl(aberto)} em aberto`, icone: Wallet, aba: "lancamentos", tom: "alerta" }
        : { id: "fin", rotulo: "A receber", valor: brl(aberto), nota: aberto ? "nada vencido" : "nada em aberto", icone: Wallet, aba: "lancamentos" },
    { id: "cred", rotulo: "Aulas disponíveis", valor: String(disponiveis), nota: aguardando ? `${aguardando} aguardando pagamento` : "liberadas para marcar", icone: Ticket, aba: "contratado" },
    { id: "aula", rotulo: "Próxima aula", valor: aula ? `${data(aula.data).slice(0, 5)} às ${aula.hora}` : "Nenhuma", nota: aula ? aula.cidade : "sem aula marcada", icone: CalendarClock, aba: "pratica" },
    { id: "exame", rotulo: "Próximo exame", valor: exame ? `${data(exame.data).slice(0, 5)} às ${exame.hora}` : "Nenhum", nota: exame ? (exame.tipo === "teorico" ? "teórico" : exame.tipo === "pratico" ? "prático" : exame.tipo) : "sem exame marcado", icone: ClipboardCheck, aba: "exames" },
  ];
  const tons = { alerta: "text-red-700", atencao: "text-amber-800" } as const;

  return (
    <div role="group" aria-label="Situação do aluno" className="space-y-2">
      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 lg:grid-cols-4">
        {itens.map((i) => (
          <li key={i.id} className="bg-white">
            <button type="button" onClick={() => onIr(i.aba)} className="flex h-full w-full flex-col px-3 py-2.5 text-left transition-colors hover:bg-orange-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-600">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600"><i.icone className={`h-4 w-4 ${i.tom ? tons[i.tom] : "text-orange-700"}`} aria-hidden /> {i.rotulo}</span>
              <span className={`mt-0.5 text-lg font-bold leading-snug tabular-nums ${i.tom ? tons[i.tom] : "text-slate-900"}`}>{i.valor}</span>
              <span className="text-xs text-slate-500">{i.nota}</span>
            </button>
          </li>
        ))}
      </ul>
      {passo && <p className="flex flex-wrap items-center gap-2 rounded-xl bg-orange-100 px-3 py-2 text-sm text-orange-900"><Flag className="h-4 w-4 shrink-0" aria-hidden /> <span><strong>Próximo passo do processo:</strong> {passo.nome}{passo.detalhe ? `. ${passo.detalhe}` : ""}</span></p>}
    </div>
  );
}
