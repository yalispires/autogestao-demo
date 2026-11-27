"use client";
import { useIrPara, useStore } from "@/components/fase2/store";
import { usePodeAbrir } from "@/components/navegacao";
import { demandaPorModalidade } from "@/domain/demanda";
import { HOJE } from "@/domain/relogio";

/** Só aparece quando um tipo de aula tem mais créditos liberados para marcar do que horários livres em 14 dias. */
export function AlertaCapacidade({ unidade }: { unidade?: string }) {
  const { state } = useStore();
  const irPara = useIrPara();
  const pode = usePodeAbrir();
  const faltam = demandaPorModalidade(state, { hoje: HOJE, unidade }).filter((x) => x.falta);
  if (faltam.length === 0) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <p><strong>Frota apertada:</strong> {faltam.map((x) => `${x.nome}: ${x.disponiveis} aula(s) para marcar e ${x.vagas} vaga(s) em 14 dias`).join("; ")}.</p>
      {pode("relatorios") && <button type="button" className="font-semibold underline" onClick={() => irPara("relatorios", "relatorios:aulas_frota")}>Ver o relatório</button>}
    </div>
  );
}
