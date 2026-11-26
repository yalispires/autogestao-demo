// Câmbio (manual/automático) do veículo e a regra de qual crédito serve para qual veículo.
import type { Cambio, Veiculo } from "./types";

/** Câmbio do veículo; o simulador não tem câmbio. */
export const cambioDo = (v: Pick<Veiculo, "automatico" | "categoria">): Cambio | undefined => (v.categoria === "SIMULADOR" ? undefined : v.automatico ? "automatico" : "manual");

/**
 * Um crédito de AULA serve para este veículo? Precisa ser a mesma categoria e o mesmo câmbio.
 * Crédito antigo sem categoria ou sem câmbio não serve até a gerência conferir (o simulador não tem câmbio).
 */
export const creditoServe = (c: { servico?: string; categoria?: string; cambio?: Cambio }, v: Pick<Veiculo, "automatico" | "categoria">) => {
  const cb = cambioDo(v);
  // exame: crédito geral (sem categoria ou sem câmbio) continua valendo
  if (c.servico && c.servico !== "aula_pratica") return (c.categoria === undefined || c.categoria === v.categoria) && (c.cambio === undefined || cb === undefined || c.cambio === cb);
  return c.categoria === v.categoria && (cb === undefined || c.cambio === cb);
};
