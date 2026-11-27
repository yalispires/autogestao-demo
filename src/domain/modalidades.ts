// Tipos de aula: categoria + câmbio, com identificador estável (nunca comparado por nome). Vêm dos atributos dos veículos,
// sem cadastro paralelo da frota. O crédito de aula só serve ao MESMO tipo: manual não vale em automático, nem o contrário.
import type { Cambio, Credito, ModalidadeComercial, Resultado, State, Veiculo } from "./types";

/** "B-manual", "A-automatico", "SIMULADOR". */
export type ModalidadeId = string;
export const SIMULADOR = "SIMULADOR";

const NOME_VEICULO: Record<string, string> = { A: "Moto", B: "Carro", C: "Caminhão", D: "Ônibus", E: "Carreta", ACC: "Ciclomotor (ACC)", SIMULADOR: "Simulador" };
const NOME_CAMBIO: Record<Cambio, [masc: string, fem: string]> = { manual: ["manual", "manual"], automatico: ["automático", "automática"] };
const FEMININAS = new Set(["A", "E"]);
/** Categorias que podem ser vendidas no montador. Novas modalidades entram aqui. */
export const CATEGORIAS_AULA = ["B", "A", "C", "D", "E", "ACC", SIMULADOR] as const;
/** Categorias que a empresa não trabalha hoje: ficam guardadas (standby) e o gestor liga quando quiser. */
export const STANDBY_PADRAO: string[] = ["C", "ACC", SIMULADOR];
export const emStandby = (s: State, categoria: string) => (s.config.categoriasEmStandby ?? STANDBY_PADRAO).includes(categoria);

/** As categorias de cada tipo de contratação. Primeira habilitação e adição: moto ou carro. Mudança: as profissionais. */
export function categoriasDaModalidade(comercial: ModalidadeComercial | ""): string[] {
  if (comercial === "mudanca") return ["D", "E", "C"];
  if (comercial === "pacote_inicial" || comercial === "pacote_simultaneo" || comercial === "adicao") return ["A", "B"];
  return ["A", "B", "D", "E", "C", "ACC", SIMULADOR];
}
/** As que aparecem para vender: as da contratação, sem as que estão em standby. */
export const categoriasDaContratacao = (s: State, comercial: ModalidadeComercial | "") => categoriasDaModalidade(comercial).filter((c) => !emStandby(s, c));

export function definirStandby(s: State, d: { categoria: string; standby: boolean; usuarioId: string; hoje: string }): Resultado {
  if (s.funcionarios.find((f) => f.id === d.usuarioId && f.ativo)?.cargo !== "gestor") return { ok: false, erro: "Só o gestor liga ou desliga categorias." };
  const atual = s.config.categoriasEmStandby ?? STANDBY_PADRAO;
  const nova = d.standby ? [...new Set([...atual, d.categoria])] : atual.filter((c) => c !== d.categoria);
  return { ok: true, state: { ...s, config: { ...s.config, categoriasEmStandby: nova, alteracoes: [...s.config.alteracoes, { em: d.hoje, porId: d.usuarioId, texto: `${nomeModalidade(d.categoria, "manual").replace(/ manual$/, "")} (${d.categoria}) ${d.standby ? "colocada em standby" : "liberada para venda"}` }] } } };
}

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
