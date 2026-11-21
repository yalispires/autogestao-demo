// Regras de pesquisa das listas (ex.: ~500+ alunos): não lista nada até o usuário pesquisar.
export const MIN_BUSCA = 3;

/** Minúsculas, sem acentos e sem espaços nas pontas: "Bruná " casa com "bruna". */
export const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const digitos = (s: string) => s.replace(/\D/g, "");

export type ModoBusca = "curto" | "todos" | "busca";
export interface BuscaParsed { modo: ModoBusca; termo: string }

/** "*" lista tudo; 3+ caracteres pesquisa; menos que isso não mostra nada. */
export function parseBusca(q: string): BuscaParsed {
  const t = q.trim();
  if (t === "*") return { modo: "todos", termo: "" };
  if (norm(t).length >= MIN_BUSCA) return { modo: "busca", termo: norm(t) };
  return { modo: "curto", termo: "" };
}

/** Procura o termo em qualquer campo (texto sem acento; para números, compara só os dígitos: CPF, telefone, código). */
export function casa(termo: string, campos: (string | undefined)[]): boolean {
  const d = digitos(termo);
  return campos.some((c) => {
    if (!c) return false;
    if (norm(c).includes(termo)) return true;
    return d.length >= MIN_BUSCA && digitos(c).includes(d);
  });
}

export function filtrarPorBusca<T>(itens: T[], q: string, campos: (t: T) => (string | undefined)[]): { modo: ModoBusca; resultados: T[] } {
  const p = parseBusca(q);
  if (p.modo === "curto") return { modo: "curto", resultados: [] };
  if (p.modo === "todos") return { modo: "todos", resultados: itens };
  return { modo: "busca", resultados: itens.filter((i) => casa(p.termo, campos(i))) };
}
