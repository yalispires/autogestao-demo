// Meios de pagamento: como cada um dá baixa, quem paga a taxa do cartão e os limites de boleto e promissória.
// O gestor ajusta na tela "Meios de pagamento". Sem configuração salva, vale o comportamento conservador (tudo espera conferência).
import { brl } from "../lib/money";
import type { MeioBaixa, MeiosPagamento, RegraParcelamento, State } from "./types";

export const NOME_MEIO_BAIXA: Record<MeioBaixa, string> = {
  pix: "Pix", debito: "Cartão de débito", credito_vista: "Crédito à vista", credito_parcelado: "Crédito parcelado",
};
/** Com o que se paga. Promissória e boleto são a própria dívida, não o pagamento dela. */
export const ehFormaDePagar = (forma: string) => forma === "dinheiro" || forma === "pix" || forma === "cartao";
export const MEIOS_CARTAO = ["debito", "credito_vista", "credito_parcelado"] as const;
export type MeioCartao = (typeof MEIOS_CARTAO)[number];
export const OUTRAS_COMPRAS = "Outras compras";
export const TIPOS_PARCELAMENTO = ["Primeira habilitação", "Adição de categoria", "Mudança de categoria", OUTRAS_COMPRAS];

const AGUARDA = { modo: "autorizacao" as const, dias: 0 };
const LIVRE: RegraParcelamento = { maxBoleto: 36, maxPromissoria: 36, promissoriaExigeEntrada: false };

/** Sem nada configurado: tudo aguarda conferência, a empresa absorve débito e crédito à vista, o parcelado vai para o aluno e não há limite próprio. */
export const SEM_CONFIGURACAO: MeiosPagamento = {
  baixa: { pix: AGUARDA, debito: AGUARDA, credito_vista: AGUARDA, credito_parcelado: AGUARDA },
  taxaDe: { debito: "empresa", credito_vista: "empresa", credito_parcelado: "aluno" },
  parcelamento: Object.fromEntries(TIPOS_PARCELAMENTO.map((t) => [t, LIVRE])),
};

/** Como o sistema começa a ser usado: Pix baixa na hora; adição e mudança de categoria aceitam promissória só como entrada + 1x. */
export const PADRAO_INICIAL: MeiosPagamento = {
  ...SEM_CONFIGURACAO,
  baixa: { ...SEM_CONFIGURACAO.baixa, pix: { modo: "automatica", dias: 0 }, debito: { modo: "autorizacao", dias: 1 }, credito_vista: { modo: "autorizacao", dias: 30 }, credito_parcelado: { modo: "autorizacao", dias: 30 } },
  parcelamento: {
    ...SEM_CONFIGURACAO.parcelamento,
    "Adição de categoria": { maxBoleto: 36, maxPromissoria: 1, promissoriaExigeEntrada: true },
    "Mudança de categoria": { maxBoleto: 36, maxPromissoria: 1, promissoriaExigeEntrada: true },
  },
};

export const meiosDe = (s: State): MeiosPagamento => {
  const m = s.config.meiosPagamento;
  return m ? { baixa: { ...SEM_CONFIGURACAO.baixa, ...m.baixa }, taxaDe: { ...SEM_CONFIGURACAO.taxaDe, ...m.taxaDe }, parcelamento: { ...SEM_CONFIGURACAO.parcelamento, ...m.parcelamento } } : SEM_CONFIGURACAO;
};

export const meioDoCartao = (c: { modo: "debito" | "credito"; parcelas: number }): MeioCartao => (c.modo === "debito" ? "debito" : c.parcelas > 1 ? "credito_parcelado" : "credito_vista");

/** A regra de parcelamento que vale para a compra, pelo tipo de processo da matrícula. */
export const regraDeParcelamento = (s: State, tipoProcesso?: string): RegraParcelamento & { nome: string } => {
  const nome = tipoProcesso && TIPOS_PARCELAMENTO.includes(tipoProcesso) ? tipoProcesso : OUTRAS_COMPRAS;
  return { ...(meiosDe(s).parcelamento[nome] ?? LIVRE), nome };
};

/** O que impede o parcelamento combinado. "entrada" = parte paga na hora, à vista. */
export function errosDeParcelamento(regra: RegraParcelamento & { nome: string }, linhas: { forma: string; parcelas?: number; entrada?: boolean }[]): string[] {
  const erros: string[] = [];
  const soma = (forma: string) => linhas.filter((l) => l.forma === forma && !l.entrada).reduce((a, l) => a + Math.max(1, l.parcelas ?? 1), 0);
  const prom = soma("promissoria"), boleto = soma("boleto");
  if (prom > regra.maxPromissoria) erros.push(`${regra.nome}: promissória em no máximo ${regra.maxPromissoria}x.`);
  if (boleto > regra.maxBoleto) erros.push(`${regra.nome}: boleto em no máximo ${regra.maxBoleto}x.`);
  if (prom > 0 && regra.promissoriaExigeEntrada && !linhas.some((l) => l.entrada)) erros.push(`${regra.nome}: promissória só com entrada.`);
  return erros;
}

/** Boleto e promissória só entram com algum pagamento agora (dinheiro, Pix ou cartão) e, se o gestor definir, com um percentual mínimo. */
export const entradaMinima = (regra: RegraParcelamento, totalCents: number) => Math.max(1, Math.ceil((totalCents * (regra.entradaMinimaPct ?? 0)) / 100));
export function errosDeEntrada(regra: RegraParcelamento & { nome: string }, d: { totalCents: number; agoraCents: number; aPrazo: boolean }): string[] {
  if (!d.aPrazo || d.agoraCents >= entradaMinima(regra, d.totalCents)) return [];
  const pct = regra.entradaMinimaPct ?? 0;
  return [pct > 0
    ? `${regra.nome}: para usar promissória ou boleto, o aluno paga agora pelo menos ${brl(entradaMinima(regra, d.totalCents))} (${pct}% do total).`
    : "Promissória e boleto só com algum pagamento agora, em dinheiro, Pix ou cartão."];
}

export function definirMeiosPagamento(s: State, meios: MeiosPagamento, o: { usuarioId: string; hoje: string }): { ok: true; state: State } | { ok: false; erro: string } {
  const u = s.funcionarios.find((f) => f.id === o.usuarioId && f.ativo);
  if (!u || u.cargo !== "gestor") return { ok: false, erro: "Só o gestor altera os meios de pagamento." };
  const inteiro = (x: number, min: number, max: number) => Number.isInteger(x) && x >= min && x <= max;
  for (const r of Object.values(meios.baixa)) if (!inteiro(r.dias, 0, 60)) return { ok: false, erro: "O prazo da baixa vai de 0 a 60 dias." };
  for (const r of Object.values(meios.parcelamento)) if (!inteiro(r.maxBoleto, 0, 36) || !inteiro(r.maxPromissoria, 0, 36)) return { ok: false, erro: "O limite de parcelas vai de 0 a 36." };
  for (const r of Object.values(meios.parcelamento)) if (!inteiro(r.entradaMinimaPct ?? 0, 0, 100)) return { ok: false, erro: "A entrada mínima vai de 0 a 100%." };
  return { ok: true, state: { ...s, config: { ...s.config, meiosPagamento: meios, alteracoes: [...s.config.alteracoes, { em: o.hoje, porId: o.usuarioId, texto: "Meios de pagamento alterados" }] } } };
}
