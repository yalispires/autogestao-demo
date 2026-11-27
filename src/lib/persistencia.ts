// Salvamento automático no navegador (localStorage). Os dados ficam NESTE computador/navegador.
import { regrasPadrao } from "../domain/padroes";
import { PADRAO_INICIAL } from "../domain/meiosPagamento";
import { garantirCaixas } from "../domain/cadastro";
import type { State } from "../domain/types";

export const CHAVE_SALVO = "autogestao:dados:v1";

/** Confere o formato mínimo antes de aceitar dados salvos/importados (evita quebrar a tela com arquivo errado). */
export function estadoValido(d: unknown): d is State {
  if (!d || typeof d !== "object") return false;
  const s = d as Partial<State>;
  return Array.isArray(s.funcionarios) && Array.isArray(s.alunos) && Array.isArray(s.catalogo) && !!s.cadastro && Array.isArray(s.cadastro.cidades)
    && !!s.agenda && !!s.frota && !!s.fin && !!s.config && typeof s.seq === "number";
}

/** Dados salvos antes de uma configuração existir ganham o padrão dela (o que já estava salvo continua valendo). */
const NOMES_REAIS: Record<string, [string, string]> = { F1: ["Gestor", "Agnaldo Galvao"], F2: ["Gerente", "Yalis Petherson"] };
const comNomesReais = (d: State): State => ({ ...d, funcionarios: d.funcionarios.map((f) => { const n = NOMES_REAIS[f.id]; return n && f.nome === n[0] ? { ...f, nome: n[1] } : f; }) });
const STATUS_CONHECIDOS = ["rascunho", "enviado", "negociacao", "aprovado", "convertido", "recusado", "cancelado", "indefinido"];
const comSituacao = (d: State): State => ({ ...d, orcamentos: (d.orcamentos ?? []).map((o) => (STATUS_CONHECIDOS.includes(o.status) ? o : { ...o, status: o.vendaId ? "convertido" as const : "indefinido" as const })) });
export const MIGRACAO_AULAS_MANUAIS = "aulas-antigas-manuais";
/** Pedido do dono (27/11/2026): as aulas já criadas para teste, sem câmbio, passam a ser manuais. Roda uma vez só. */
function comAulasAntigasManuais(d: State): State {
  if (d.config.migracoes?.includes(MIGRACAO_AULAS_MANUAIS)) return d;
  const manual = <T extends { servico: string; categoria?: string; cambio?: string }>(c: T): T =>
    c.servico === "aula_pratica" && c.categoria && c.categoria !== "SIMULADOR" && !c.cambio ? { ...c, cambio: "manual" } : c;
  return {
    ...d,
    config: { ...d.config, migracoes: [...(d.config.migracoes ?? []), MIGRACAO_AULAS_MANUAIS] },
    fin: { ...d.fin, creditos: (d.fin.creditos ?? []).map(manual), ...(d.fin.creditosRemovidos ? { creditosRemovidos: d.fin.creditosRemovidos.map(manual) } : {}) },
  };
}
export const comPadroes = (d: State): State => comAulasAntigasManuais(garantirCaixas(comNomesReais(comSituacao({ ...d, config: { ...regrasPadrao, meiosPagamento: PADRAO_INICIAL, ...d.config } }))));

/** Converte o texto salvo em dados; null quando o texto não é uma base legível. */
export function interpretar(txt: string): State | null {
  try {
    const d = JSON.parse(txt);
    return estadoValido(d) ? comPadroes(d) : null;
  } catch { return null; }
}
export function lerSalvo(): State | null {
  try {
    const txt = localStorage.getItem(CHAVE_SALVO);
    return txt ? interpretar(txt) : null;
  } catch { return null; }
}
