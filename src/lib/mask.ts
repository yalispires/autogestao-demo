// Máscaras de digitação: só aceitam dígitos e cortam no tamanho máximo (vale também para texto colado).
const dig = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);

/** 000.000.000-00 (máx. 11 dígitos) */
export const maskCpf = (v: string) => {
  const d = dig(v, 11);
  return d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1-$2");
};

/** (00) 00000-0000 (máx. 11 dígitos: DDD + 9 dígitos; aceita fixo de 10) */
export const maskTelefone = (v: string) => {
  const d = dig(v, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

/** 00000-000 (máx. 8 dígitos) */
export const maskCep = (v: string) => {
  const d = dig(v, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

/** UF: 2 letras maiúsculas */
export const maskUf = (v: string) => v.replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase();

/** Atributos prontos para <input>: limite de caracteres e teclado numérico. */
export const attrsCpf = { maxLength: 14, inputMode: "numeric" as const, autoComplete: "off", placeholder: "000.000.000-00" };
export const attrsTelefone = { maxLength: 15, inputMode: "tel" as const, placeholder: "(00) 00000-0000" };
export const attrsCep = { maxLength: 9, inputMode: "numeric" as const, placeholder: "00000-000" };
