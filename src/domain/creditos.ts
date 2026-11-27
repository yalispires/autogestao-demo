// Visão dos créditos de aula por tipo (categoria + câmbio). Tudo é calculado da carteira e da agenda: não há saldo guardado à parte.
import { carteira, type LinhaCarteira } from "./finance";
import { idModalidade, modalidadeDoVeiculo, nomeModalidade, precisaConferir, type ModalidadeId } from "./modalidades";
import type { Cambio, State } from "./types";

export interface SaldoModalidade {
  id: ModalidadeId; categoria: string; cambio?: Cambio; nome: string; aConferir: boolean;
  contratadas: number; liberadas: number; naoLiberadas: number;
  /** marcadas e ainda não dadas */ reservadas: number;
  /** já dadas (ou falta) */ utilizadas: number;
  disponiveis: number; convertidas: number;
  linhas: LinhaCarteira[];
}

export function creditosPorModalidade(s: State, alunoId: string): SaldoModalidade[] {
  const linhas = carteira(s, alunoId).filter((l) => l.servico === "aula_pratica");
  const reservas = new Map<ModalidadeId, number>();
  for (const a of s.agenda.aulas) {
    if (a.alunoId !== alunoId || a.status !== "agendada") continue;
    const v = s.frota.veiculos.find((x) => x.id === a.veiculoId);
    if (v) reservas.set(modalidadeDoVeiculo(v), (reservas.get(modalidadeDoVeiculo(v)) ?? 0) + 1);
  }
  const grupos = new Map<string, LinhaCarteira[]>();
  for (const l of linhas) {
    const chave = precisaConferir(l) ? `conferir-${l.categoria ?? ""}` : idModalidade(l.categoria!, l.cambio);
    grupos.set(chave, [...(grupos.get(chave) ?? []), l]);
  }
  return [...grupos.entries()].map(([id, ls]) => {
    const soma = (k: "contratado" | "liberado" | "utilizado" | "disponivel" | "bloqueado" | "convertido") => ls.reduce((a, x) => a + x[k], 0);
    const aConferir = id.startsWith("conferir-");
    const reservadas = aConferir ? 0 : Math.min(reservas.get(id) ?? 0, soma("utilizado"));
    return {
      id, categoria: ls[0].categoria ?? "", cambio: aConferir ? undefined : ls[0].cambio, nome: nomeModalidade(ls[0].categoria ?? "?", aConferir ? undefined : ls[0].cambio), aConferir,
      contratadas: soma("contratado"), liberadas: soma("liberado"), naoLiberadas: soma("bloqueado"), reservadas, utilizadas: soma("utilizado") - reservadas,
      disponiveis: aConferir ? 0 : soma("disponivel"), convertidas: soma("convertido"), linhas: ls,
    };
  }).filter((x) => x.contratadas > 0 || x.convertidas > 0 || x.utilizadas > 0).sort((a, b) => a.id.localeCompare(b.id));
}
