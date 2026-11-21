// Nomes das categorias de habilitação, para mostrar "Carro (B)", "Moto (A)" etc.
export const NOME_CATEGORIA: Record<string, string> = {
  A: "Moto (A)", B: "Carro (B)", C: "Caminhão (C)", D: "Ônibus (D)", E: "Carreta (E)", ACC: "ACC", SIMULADOR: "Simulador",
};
export const ICONE_CATEGORIA: Record<string, string> = { A: "🏍️", B: "🚗", C: "🚚", D: "🚌", E: "🚛", ACC: "🛵", SIMULADOR: "🎮" };
export const rotuloCategoria = (c?: string) => (c ? NOME_CATEGORIA[c] ?? c : "Qualquer categoria");

export const NOME_CAMBIO = { manual: "manual", automatico: "automático" } as const;
export const rotuloCambio = (c?: "manual" | "automatico") => (c ? NOME_CAMBIO[c] : "");
/** "Carro (B) · automático" — categoria mais o câmbio, quando há. */
export const rotuloModalidade = (categoria?: string, cambio?: "manual" | "automatico") => `${rotuloCategoria(categoria)}${cambio ? ` · ${NOME_CAMBIO[cambio]}` : ""}`;
