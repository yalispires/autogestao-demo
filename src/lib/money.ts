// Valores monetários SEMPRE em centavos inteiros (requisito 4.2).
export const brl = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const formatCpf = (cpf: string) =>
  cpf.replace(/\D/g, "").replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");

export const cpfSemPontuacao = (cpf: string) => cpf.replace(/\D/g, "");

/** "1.234,56" ou "1234.56" -> centavos inteiros. Vazio/inválido -> 0. */
export const parseBrl = (txt: string): number => {
  const t = txt.trim();
  if (!t) return 0;
  const norm = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  const n = Number(norm);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
};

/** centavos -> texto para campo de valor ("1234,50"); 0 -> "". */
export const toInput = (centavos: number) => (centavos ? (centavos / 100).toFixed(2).replace(".", ",") : "");

/** Soma dias a uma data ISO (AAAA-MM-DD). */
export const addDays = (iso: string, dias: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return d.toISOString().slice(0, 10);
};
export const fmtData = (iso: string) => iso.split("-").reverse().join("/");
export const primeiroNome = (nome: string) => nome.split(" ")[0];
