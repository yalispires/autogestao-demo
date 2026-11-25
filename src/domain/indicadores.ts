// Base dos indicadores gerenciais (Fase 6, bloco 1): período, filtros, comparação com o período anterior e o
// catálogo dos 12 indicadores do painel, cada um com origem, fórmula, sentido e filtros aceitos.
// Os cálculos de cada indicador entram no bloco 4 (painel), sempre usando estas peças.
import { addDays } from "../lib/money";

// ---------------- Período ----------------
export type PeriodoId = "hoje" | "ontem" | "7d" | "mes" | "mes_anterior" | "90d" | "ano" | "personalizado";
export interface Periodo { id: PeriodoId; de: string; ate: string; rotulo: string }

export const PERIODOS: { id: PeriodoId; label: string }[] = [
  { id: "hoje", label: "Hoje" }, { id: "ontem", label: "Ontem" }, { id: "7d", label: "Últimos 7 dias" }, { id: "mes", label: "Mês atual" },
  { id: "mes_anterior", label: "Mês anterior" }, { id: "90d", label: "Últimos 90 dias" }, { id: "ano", label: "Ano atual" }, { id: "personalizado", label: "Personalizado" },
];

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const dma = (d: string) => `${dm(d)}/${d.slice(0, 4)}`;
/** Último dia do mês de uma data ("2026-02-10" → "2026-02-28"). */
export const fimDoMes = (d: string) => { const [a, m] = d.split("-").map(Number); const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate(); return `${d.slice(0, 8)}${String(ultimo).padStart(2, "0")}`; };
/** Primeiro dia do mês anterior. */
const inicioMesAnterior = (d: string) => { const [a, m] = d.split("-").map(Number); const y = m === 1 ? a - 1 : a, mm = m === 1 ? 12 : m - 1; return `${y}-${String(mm).padStart(2, "0")}-01`; };
/** Dias entre duas datas, contando as duas pontas ("01" a "07" = 7). */
export const diasNoPeriodo = (de: string, ate: string) => Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86400000) + 1;

/** Converte a escolha do filtro em datas. "Personalizado" usa de/até informados (corrigidos se vierem trocados). */
export function periodo(id: PeriodoId, hoje: string, personalizado?: { de: string; ate: string }): Periodo {
  switch (id) {
    case "hoje": return { id, de: hoje, ate: hoje, rotulo: `Hoje (${dm(hoje)})` };
    case "ontem": { const d = addDays(hoje, -1); return { id, de: d, ate: d, rotulo: `Ontem (${dm(d)})` }; }
    case "7d": return { id, de: addDays(hoje, -6), ate: hoje, rotulo: `Últimos 7 dias (${dm(addDays(hoje, -6))} a ${dm(hoje)})` };
    case "mes": return { id, de: `${hoje.slice(0, 8)}01`, ate: hoje, rotulo: `${MESES[Number(hoje.slice(5, 7)) - 1]} até ${dm(hoje)}` };
    case "mes_anterior": { const de = inicioMesAnterior(hoje); return { id, de, ate: fimDoMes(de), rotulo: `${MESES[Number(de.slice(5, 7)) - 1]} de ${de.slice(0, 4)}` }; }
    case "90d": return { id, de: addDays(hoje, -89), ate: hoje, rotulo: `Últimos 90 dias (${dm(addDays(hoje, -89))} a ${dm(hoje)})` };
    case "ano": return { id, de: `${hoje.slice(0, 4)}-01-01`, ate: hoje, rotulo: `${hoje.slice(0, 4)} até ${dm(hoje)}` };
    case "personalizado": {
      const a = personalizado?.de || hoje, b = personalizado?.ate || a;
      const [de, ate] = a <= b ? [a, b] : [b, a];
      return { id, de, ate, rotulo: de === ate ? dma(de) : `${dma(de)} a ${dma(ate)}` };
    }
  }
}

/** Período anterior EQUIVALENTE, para comparar:
 *  - mês atual (1º até hoje) → mesmo trecho do mês anterior (1º até o mesmo dia, limitado ao fim do mês);
 *  - mês anterior → o mês antes dele, inteiro;
 *  - ano atual → mesmo trecho do ano anterior;
 *  - demais → o mesmo número de dias logo antes. */
export function periodoAnterior(p: Periodo): { de: string; ate: string; rotulo: string } {
  if (p.id === "mes") {
    const de = inicioMesAnterior(p.de);
    const ate = [`${de.slice(0, 8)}${p.ate.slice(8, 10)}`, fimDoMes(de)].sort()[0];
    return { de, ate, rotulo: `mesmo período de ${MESES[Number(de.slice(5, 7)) - 1]}` };
  }
  if (p.id === "mes_anterior") { const de = inicioMesAnterior(p.de); return { de, ate: fimDoMes(de), rotulo: `${MESES[Number(de.slice(5, 7)) - 1]} de ${de.slice(0, 4)}` }; }
  if (p.id === "ano") {
    const ano = String(Number(p.de.slice(0, 4)) - 1);
    const ate = p.ate.slice(5) === "02-29" ? `${ano}-02-28` : `${ano}-${p.ate.slice(5)}`;
    return { de: `${ano}-01-01`, ate, rotulo: `mesmo período de ${ano}` };
  }
  const n = diasNoPeriodo(p.de, p.ate);
  const ate = addDays(p.de, -1), de = addDays(ate, -(n - 1));
  return { de, ate, rotulo: n === 1 ? `dia anterior (${dm(de)})` : `${n} dias anteriores (${dm(de)} a ${dm(ate)})` };
}

/** O registro está dentro do período? (datas "AAAA-MM-DD" ou "AAAA-MM-DD HH:MM") */
export const noPeriodo = (data: string, p: { de: string; ate: string }) => data.slice(0, 10) >= p.de && data.slice(0, 10) <= p.ate;

// ---------------- Valor e comparação ----------------
/** Resultado de um indicador: número calculado, ou "sem dados" com o motivo (nunca mostrar 0% quando não há base). */
export type Valor = { tipo: "ok"; valor: number } | { tipo: "sem_dados"; motivo: string };
export const comValor = (valor: number): Valor => ({ tipo: "ok", valor });
export const semDados = (motivo: string): Valor => ({ tipo: "sem_dados", motivo });

/** Percentual com base: null quando o denominador é zero (a tela mostra o motivo). */
export const percentual = (parte: number, total: number): number | null => (total > 0 ? Math.round((parte / total) * 1000) / 10 : null);

/** Sentido do indicador: o que é bom quando sobe. Ex.: inadimplência subir é ruim. */
export type Sentido = "maior_melhor" | "menor_melhor" | "neutro";
export interface Comparacao {
  variacaoPct: number | null;   // null: não dá para calcular (sem dados ou anterior = 0)
  diferenca: number | null;     // valor atual − anterior
  tendencia: "subiu" | "caiu" | "igual" | null;
  avaliacao: "bom" | "ruim" | "neutro";
  texto: string;                // frase pronta para o cartão
}

/** Compara com o período anterior, tratando divisão por zero e o sentido do indicador. */
export function comparar(atual: Valor, anterior: Valor, sentido: Sentido): Comparacao {
  if (atual.tipo !== "ok" || anterior.tipo !== "ok") return { variacaoPct: null, diferenca: null, tendencia: null, avaliacao: "neutro", texto: "Sem base para comparar" };
  const diferenca = atual.valor - anterior.valor;
  const tendencia = diferenca > 0 ? "subiu" : diferenca < 0 ? "caiu" : "igual";
  const avaliacao = tendencia === "igual" || sentido === "neutro" ? "neutro" : (tendencia === "subiu") === (sentido === "maior_melhor") ? "bom" : "ruim";
  if (anterior.valor === 0) return { variacaoPct: null, diferenca, tendencia, avaliacao, texto: diferenca === 0 ? "Igual ao período anterior" : "Sem movimento no período anterior" };
  const variacaoPct = Math.round((diferenca / Math.abs(anterior.valor)) * 1000) / 10;
  const n = Math.abs(variacaoPct).toString().replace(".", ",");
  return { variacaoPct, diferenca, tendencia, avaliacao, texto: tendencia === "igual" ? "Igual ao período anterior" : `${tendencia === "subiu" ? "+" : "−"}${n}% em relação ao período anterior` };
}

// ---------------- Catálogo dos 12 indicadores ----------------
export type BlocoPainel = "financeiro" | "comercial" | "pedagogico" | "operacional";
export type UnidadeMedida = "brl" | "pct" | "qtd";
export interface DefinicaoIndicador {
  id: string; nome: string; bloco: BlocoPainel; medida: UnidadeMedida; sentido: Sentido;
  /** De onde vêm os registros. */
  origem: string;
  /** Como é calculado (fórmula, filtros, status considerados e exclusões). */
  formula: string;
  /** Como o período é usado. "posicao" = foto na data final (não soma o período). "fixo" = janela própria (explica na tela). */
  usoPeriodo: "soma" | "posicao" | "coorte" | "fixo";
  aceitaUnidade: boolean;
  /** Quando algum filtro não se aplica, o motivo aparece na tela. */
  limitacao?: string;
}

export const INDICADORES: DefinicaoIndicador[] = [
  { id: "vendas", nome: "Vendas comerciais", bloco: "financeiro", medida: "brl", sentido: "maior_melhor", usoPeriodo: "soma", aceitaUnidade: true,
    origem: "Vendas (matrícula completa e venda rápida).",
    formula: "Soma do valor comercial (já com desconto) das vendas feitas no período, pela data da venda e unidade da venda. Taxas estaduais ficam fora (são repasse). Venda cancelada é descontada no mês do cancelamento." },
  { id: "recebimentos", nome: "Recebimentos confirmados", bloco: "financeiro", medida: "brl", sentido: "maior_melhor", usoPeriodo: "soma", aceitaUnidade: true,
    origem: "Movimentações de entrada confirmadas (recebimento de parcelas e entradas).",
    formula: "Soma das entradas confirmadas no período, pela data da movimentação, menos os estornos de recebimento do período. Pix ou comprovante ainda não confirmado não entra. Transferência entre contas não entra." },
  { id: "despesas_pagas", nome: "Despesas pagas", bloco: "financeiro", medida: "brl", sentido: "menor_melhor", usoPeriodo: "soma", aceitaUnidade: true,
    origem: "Movimentações de saída confirmadas (pagamento de contas a pagar e outras saídas).",
    formula: "Soma das saídas pagas no período, pela data do pagamento. Repasse de taxas ao Detran e transferências entre contas ficam fora (não são despesa)." },
  { id: "saldo", nome: "Saldo financeiro disponível", bloco: "financeiro", medida: "brl", sentido: "maior_melhor", usoPeriodo: "posicao", aceitaUnidade: true,
    origem: "Contas financeiras (caixas, cofre e bancos) e suas movimentações confirmadas.",
    formula: "Saldo inicial de cada conta + entradas − saídas confirmadas até a data final do período. Comparado com o saldo no fim do período anterior. Saldo não é lucro." },
  { id: "receber_vencido", nome: "Contas a receber vencidas", bloco: "financeiro", medida: "brl", sentido: "menor_melhor", usoPeriodo: "posicao", aceitaUnidade: true,
    origem: "Parcelas a receber.",
    formula: "Saldo em aberto das parcelas com vencimento antes da data final do período, sem as renegociadas/canceladas e descontando pagamentos ainda aguardando confirmação." },
  { id: "pagar_7d", nome: "Contas a pagar (próximos 7 dias)", bloco: "financeiro", medida: "brl", sentido: "neutro", usoPeriodo: "fixo", aceitaUnidade: true,
    origem: "Contas a pagar.",
    formula: "Saldo em aberto das contas a pagar que vencem de hoje até daqui a 7 dias, mais as já vencidas e não pagas (mostradas à parte).",
    limitacao: "Usa sempre os próximos 7 dias a partir de hoje; o período escolhido não muda este indicador." },
  { id: "matriculas", nome: "Matrículas completas", bloco: "comercial", medida: "qtd", sentido: "maior_melhor", usoPeriodo: "soma", aceitaUnidade: true,
    origem: "Vendas do tipo matrícula completa.",
    formula: "Quantidade de matrículas completas feitas no período. Venda rápida (aula extra, simulado, renovação) não conta como matrícula." },
  { id: "conversao", nome: "Conversão de oportunidades", bloco: "comercial", medida: "pct", sentido: "maior_melhor", usoPeriodo: "coorte", aceitaUnidade: true,
    origem: "Central de Propostas: cada negociação de um interessado é uma oportunidade, com todas as suas propostas e versões.",
    formula: "Orçamentos criados no período que viraram venda ÷ orçamentos criados no período que foram enviados ou aprovados (rascunho não conta) × 100. Mede a turma de orçamentos do período, mesmo que a venda saia depois." },
  { id: "aprov_teorica", nome: "Aprovação teórica na 1ª tentativa", bloco: "pedagogico", medida: "pct", sentido: "maior_melhor", usoPeriodo: "soma", aceitaUnidade: true,
    origem: "Exames teóricos com resultado lançado.",
    formula: "Alunos aprovados na 1ª tentativa teórica ÷ alunos que fizeram a 1ª tentativa no período × 100. A 1ª tentativa é o primeiro exame teórico do aluno com resultado apto ou inapto; ausência não conta como tentativa nem como reprovação." },
  { id: "aprov_pratica", nome: "Aprovação prática na 1ª tentativa", bloco: "pedagogico", medida: "pct", sentido: "maior_melhor", usoPeriodo: "soma", aceitaUnidade: true,
    origem: "Exames práticos com resultado lançado.",
    formula: "Mesma regra do teórico, para o exame prático (por categoria, quando filtrado). Não atribui a reprovação a um único instrutor." },
  { id: "parados", nome: "Alunos sem movimentação", bloco: "pedagogico", medida: "qtd", sentido: "menor_melhor", usoPeriodo: "posicao", aceitaUnidade: true,
    origem: "Alunos com matrícula ativa, aulas, exames e pagamentos.",
    formula: "Alunos com matrícula ativa cuja última movimentação (aula, exame ou pagamento) passou do limite da etapa: teórica 15 dias, prática 10 dias, aguardando exame 20 dias (configuráveis). Não classifica ninguém como desistente.",
    limitacao: "Mostra a situação na data final do período." },
  { id: "ocupacao_frota", nome: "Ocupação da frota", bloco: "operacional", medida: "pct", sentido: "maior_melhor", usoPeriodo: "soma", aceitaUnidade: true,
    origem: "Grade de cada veículo, aulas, bloqueios, viagens e manutenção.",
    formula: "Tempo em aulas (realizadas e marcadas, sem as canceladas) ÷ tempo disponível para aulas × 100. Tempo disponível = horários da grade nos dias do período, menos bloqueios, viagens e manutenção (que não contam como horário livre)." },
];
export const indicador = (id: string) => INDICADORES.find((i) => i.id === id);
