// Câmbio (manual/automático) do veículo e a regra de qual crédito serve para qual veículo.
import type { Cambio, Veiculo } from "./types";

/** Câmbio do veículo; o simulador não tem câmbio. */
export const cambioDo = (v: Pick<Veiculo, "automatico" | "categoria">): Cambio | undefined => (v.categoria === "SIMULADOR" ? undefined : v.automatico ? "automatico" : "manual");

/** Um crédito (categoria + câmbio) serve para este veículo? Crédito sem categoria/câmbio serve para qualquer um. */
export const creditoServe = (c: { categoria?: string; cambio?: Cambio }, v: Pick<Veiculo, "automatico" | "categoria">) => {
  const cb = cambioDo(v);
  return (c.categoria === undefined || c.categoria === v.categoria) && (c.cambio === undefined || cb === undefined || c.cambio === cb);
};
