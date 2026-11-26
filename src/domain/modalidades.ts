// Tipos de aula: categoria + câmbio, com identificador estável (nunca comparado por nome). Vêm dos atributos dos veículos,
// sem cadastro paralelo da frota. O crédito de aula só serve ao MESMO tipo: manual não vale em automático, nem o contrário.
import type { Cambio, Credito, State, Veiculo } from "./types";

/** "B-manual", "A-automatico", "SIMULADOR". */
export type ModalidadeId = string;
export const SIMULADOR = "SIMULADOR";

const NOME_VEICULO: Record<string, string> = { A: "Moto", B: "Carro", C: "Caminhão", D: "Ônibus", E: "Carreta", ACC: "Ciclomotor (ACC)", SIMULADOR: "Simulador" };
const NOME_CAMBIO: Record<Cambio, [masc: string, fem: string]> = { manual: ["manual", "manual"], automatico: ["automático", "automática"] };
const FEMININAS = new Set(["A", "E"]);
/** Categorias que podem ser vendidas no montador. Novas modalidades entram aqui. */
export const CATEGORIAS_AULA = ["B", "A", "C", "D", "E", "ACC", SIMULADOR] as const;
export const temCambio = (categoria: string) => categoria !== SIMULADOR;

export const idModalidade = (categoria: string, cambio?: Cambio): ModalidadeId => (temCambio(categoria) ? `${categoria}-${cambio ?? "indefinido"}` : SIMULADOR);
export const lerModalidade = (id: ModalidadeId): { categoria: string; cambio?: Cambio } => {
  if (id === SIMULADOR) return { categoria: SIMULADOR };
  const [categoria, cambio] = id.split("-");
  return { categoria, ...(cambio === "manual" || cambio === "automatico" ? { cambio } : {}) };
};
export function nomeModalidade(categoria: string, cambio?: Cambio): string {
  const base = NOME_VEICULO[categoria] ?? `Categoria ${categoria}`;
  if (!temCambio(categoria)) return base;
  return cambio ? `${base} ${NOME_CAMBIO[cambio][FEMININAS.has(categoria) ? 1 : 0]}` : `${base} (câmbio a conferir)`;
}
export const nomeCategoriaVeiculo = (categoria: string) => NOME_VEICULO[categoria] ?? categoria;

export const modalidadeDoVeiculo = (v: Pick<Veiculo, "categoria" | "automatico">): ModalidadeId => idModalidade(v.categoria, v.automatico ? "automatico" : "manual");

/** Crédito de aula antigo, sem categoria ou sem câmbio: não dá direito a nada até alguém da gerência conferir. */
export const precisaConferir = (c: Pick<Credito, "servico" | "categoria" | "cambio">) => c.servico === "aula_pratica" && (!c.categoria || (temCambio(c.categoria) && !c.cambio));

/** Modalidades que têm ao menos um veículo ativo na frota. */
export const modalidadesDaFrota = (s: State): ModalidadeId[] => [...new Set(s.frota.veiculos.filter((v) => v.ativo).map(modalidadeDoVeiculo))].sort();
