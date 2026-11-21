"use client";
import { useState } from "react";
import { Card, Chips, Simulado, PageHeader } from "@/components/ui";
import { COMISSAO_PCT_SIMULADA, relatorioComercial } from "@/domain/engine";
import { brl } from "@/lib/money";
import { unidadesLista } from "@/domain/cadastro";
import { nomeFunc, useStore } from "./store";

export function ComissoesView() {
  const { state } = useStore();
  const [unidade, setUnidade] = useState("");
  const [ativos, setAtivos] = useState<"todos" | "ativos" | "inativos">("todos");
  const linhas = relatorioComercial(state, { unidade: unidade || undefined, ativos });
  const total = linhas.reduce((a, l) => a + l.valorAtribuidoCents, 0);

  return (
    <div className="space-y-4">
      <PageHeader titulo="Comissões e produção comercial (simulado)" />
      <Simulado>
        A política de comissão está PENDENTE de definição. Os percentuais (atendente {COMISSAO_PCT_SIMULADA.atendente}%, instrutor {COMISSAO_PCT_SIMULADA.instrutor}%) são ilustrativos,
        calculados sobre vendas atribuídas — não sobre o caixa. Só existe a situação &quot;prevista&quot;; liberada e paga entram com o financeiro.
      </Simulado>
      <div className="space-y-2">
        <Chips small label="Unidade" value={unidade} onChange={setUnidade} options={[{ id: "", label: "Todas as unidades" }, ...unidadesLista(state)]} />
        <Chips small label="Situação do funcionário" value={ativos} onChange={setAtivos} options={[{ id: "todos", label: "Ativos e inativos" }, { id: "ativos", label: "Só ativos" }, { id: "inativos", label: "Só inativos" }]} />
      </div>
      <Card title="Por funcionário">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase text-slate-500"><tr><th>Funcionário</th><th>Vendas atribuídas</th><th>Valor atribuído</th><th>Matrículas realizadas</th><th>Recebimentos processados</th><th>Participações</th><th>Comissão prevista</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {linhas.map((l) => (
                <tr key={l.funcionarioId}>
                  <td className="py-2">{nomeFunc(state, l.funcionarioId)}</td><td>{l.vendasAtribuidas}</td><td>{brl(l.valorAtribuidoCents)}</td>
                  <td>{l.matriculasRealizadas}</td><td>{brl(l.recebimentosProcessadosCents)}</td><td>{l.participacoes}</td><td>{brl(l.comissaoPrevistaCents)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="font-semibold"><td className="py-2">Total atribuído</td><td /><td>{brl(total)}</td><td colSpan={4} /></tr></tfoot>
          </table>
        </div>
      </Card>
    </div>
  );
}
