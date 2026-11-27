// Aulas que os alunos ainda têm para marcar, comparadas com os horários livres da frota, por tipo de aula.
import { addDays } from "../lib/money";
import { diaSemana } from "../lib/tempo";
import { estadoSlot, horariosDaGrade } from "./agenda";
import { nomeUnidade } from "./cadastro";
import { creditosPorModalidade } from "./creditos";
import { modalidadeDoVeiculo, nomeModalidade, lerModalidade, type ModalidadeId } from "./modalidades";
import { diasAbertos } from "./painel";
import type { State } from "./types";

export const DIAS_DE_CAPACIDADE = 14;
export interface DemandaModalidade {
  id: ModalidadeId; nome: string; contratadas: number; liberadas: number; reservadas: number; utilizadas: number; disponiveis: number; convertidas: number;
  veiculos: number; /** horários livres nos próximos 14 dias */ vagas: number; /** há mais aulas liberadas para marcar do que horários livres */ falta: boolean;
}

export function demandaPorModalidade(s: State, o: { hoje: string; unidade?: string }): DemandaModalidade[] {
  const mapa = new Map<ModalidadeId, DemandaModalidade>();
  const de = (id: ModalidadeId) => {
    let x = mapa.get(id);
    if (!x) { const m = lerModalidade(id); x = { id, nome: nomeModalidade(m.categoria, m.cambio), contratadas: 0, liberadas: 0, reservadas: 0, utilizadas: 0, disponiveis: 0, convertidas: 0, veiculos: 0, vagas: 0, falta: false }; mapa.set(id, x); }
    return x;
  };
  const alunos = new Set(s.fin.creditos.filter((c) => c.servico === "aula_pratica").map((c) => c.alunoId));
  for (const a of s.alunos) {
    if (!alunos.has(a.id) || (o.unidade && a.unidade !== o.unidade)) continue;
    for (const c of creditosPorModalidade(s, a.id)) {
      if (c.aConferir) continue;
      const x = de(c.id);
      x.contratadas += c.contratadas; x.liberadas += c.liberadas; x.reservadas += c.reservadas; x.utilizadas += c.utilizadas; x.disponiveis += c.disponiveis; x.convertidas += c.convertidas;
    }
  }
  const abertos = new Set(diasAbertos(s));
  const dias = Array.from({ length: DIAS_DE_CAPACIDADE }, (_, i) => addDays(o.hoje, i + 1)).filter((d) => abertos.has(diaSemana(d)));
  for (const v of s.frota.veiculos) {
    if (!v.ativo || (o.unidade && nomeUnidade(v.cidadeBase) !== o.unidade)) continue;
    const x = de(modalidadeDoVeiculo(v));
    x.veiculos++;
    const horas = horariosDaGrade(s, v.id, "padrao");
    for (const d of dias) for (const h of horas) if (estadoSlot(s, v.id, d, h).tipo === "livre") x.vagas++;
  }
  return [...mapa.values()].map((x) => ({ ...x, falta: x.disponiveis > x.vagas })).sort((a, b) => a.id.localeCompare(b.id));
}
