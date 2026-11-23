// Séries dos gráficos do painel do gestor. Tudo calculado dos dados reais, com as MESMAS regras dos indicadores (painel.ts):
// o total de cada gráfico é igual ao número do cartão correspondente.
import { addDays } from "../lib/money";
import { diaSemana } from "../lib/tempo";
import { horariosDaGrade } from "./agenda";
import { nomeUnidade } from "./cadastro";
import { localizacaoVeiculo } from "./frota";
import { diasNoPeriodo, percentual, periodoAnterior, type Periodo } from "./indicadores";
import { diasAbertos, ocupacaoFrota, primeirasTentativas } from "./painel";
import type { State } from "./types";

export type Granularidade = "dia" | "semana" | "mes";
export interface Balde { de: string; ate: string; rotulo: string; rotuloLongo: string }
type Intervalo = { de: string; ate: string };

const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MESES_LONGOS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const DIAS_LONGOS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** Até 31 dias: um ponto por dia. Até 120: por semana. Acima disso: por mês. */
export const granularidade = (de: string, ate: string): Granularidade => { const n = diasNoPeriodo(de, ate); return n <= 31 ? "dia" : n <= 120 ? "semana" : "mes"; };
export const NOME_GRAN: Record<Granularidade, string> = { dia: "por dia", semana: "por semana", mes: "por mês" };

/** Divide o período em intervalos (dias, semanas de segunda a domingo, ou meses do calendário), sempre cortados nas pontas do período. */
export function baldes(de: string, ate: string, gran: Granularidade): Balde[] {
  const out: Balde[] = [];
  const virouAno = de.slice(0, 4) !== ate.slice(0, 4);
  if (gran === "dia") {
    for (let d = de; d <= ate; d = addDays(d, 1)) out.push({ de: d, ate: d, rotulo: dm(d), rotuloLongo: `${DIAS_CURTOS[diaSemana(d)]}, ${dm(d)}` });
  } else if (gran === "semana") {
    let ini = de;
    while (ini <= ate) {
      const diasAteDomingo = (7 - diaSemana(ini)) % 7;
      const fim = addDays(ini, diasAteDomingo) > ate ? ate : addDays(ini, diasAteDomingo);
      out.push({ de: ini, ate: fim, rotulo: dm(ini), rotuloLongo: `semana de ${dm(ini)} a ${dm(fim)}` });
      ini = addDays(fim, 1);
    }
  } else {
    let ini = de;
    while (ini <= ate) {
      const m = Number(ini.slice(5, 7)) - 1, a = ini.slice(0, 4);
      const fimMes = `${a}-${String(m + 1).padStart(2, "0")}-${String(new Date(Date.UTC(Number(a), m + 1, 0)).getUTCDate()).padStart(2, "0")}`;
      const fim = fimMes > ate ? ate : fimMes;
      out.push({ de: ini, ate: fim, rotulo: virouAno ? `${MESES[m]}/${a.slice(2)}` : MESES[m], rotuloLongo: `${MESES_LONGOS[m]} de ${a}` });
      ini = addDays(fim, 1);
    }
  }
  return out;
}

const dentro = (d: string, b: Intervalo) => d.slice(0, 10) >= b.de && d.slice(0, 10) <= b.ate;
const soma = (l: number[]) => l.reduce((a, x) => a + x, 0);

// ---------------- Matrículas ao longo do tempo ----------------
export interface PontoMatriculas extends Balde { valor: number; anterior?: number }
export interface SerieMatriculas { gran: Granularidade; pontos: PontoMatriculas[]; total: number; totalAnterior: number }

/** Matrículas completas por intervalo (mesma regra do indicador "Matrículas completas"), com o período anterior alinhado ponto a ponto. */
export function serieMatriculas(s: State, p: Periodo, unidade?: string): SerieMatriculas {
  const gran = granularidade(p.de, p.ate);
  const ant = periodoAnterior(p);
  const conta = (b: Intervalo) => s.vendas.filter((v) => v.tipo === "matricula_completa" && dentro(v.criadaEm, b) && (!unidade || v.unidade === unidade)).length;
  const atuais = baldes(p.de, p.ate, gran), anteriores = baldes(ant.de, ant.ate, gran);
  const pontos = atuais.map((b, i) => ({ ...b, valor: conta(b), ...(anteriores[i] ? { anterior: conta(anteriores[i]) } : {}) }));
  return { gran, pontos, total: soma(pontos.map((x) => x.valor)), totalAnterior: conta(ant) };
}

// ---------------- Aprovação nas provas ----------------
export interface PontoAprovacao extends Balde { aprovados: number; reprovados: number }
export interface SerieAprovacao { gran: Granularidade; tipo: "teorico" | "pratico"; pontos: PontoAprovacao[]; aprovados: number; reprovados: number; pct: number | null }

/** Resultado da 1ª tentativa de cada aluno por intervalo (mesma regra dos indicadores de aprovação; ausência não conta). */
export function serieAprovacao(s: State, p: Intervalo, tipo: "teorico" | "pratico", unidade?: string): SerieAprovacao {
  const gran = granularidade(p.de, p.ate);
  const unAluno = (alunoId: string) => s.alunos.find((a) => a.id === alunoId)?.unidade;
  const l = primeirasTentativas(s, tipo).filter((e) => dentro(e.data, p) && (!unidade || unAluno(e.alunoId) === unidade));
  const pontos = baldes(p.de, p.ate, gran).map((b) => {
    const x = l.filter((e) => dentro(e.data, b));
    return { ...b, aprovados: x.filter((e) => e.status === "aprovado").length, reprovados: x.filter((e) => e.status === "reprovado").length };
  });
  const aprovados = soma(pontos.map((x) => x.aprovados)), reprovados = soma(pontos.map((x) => x.reprovados));
  return { gran, tipo, pontos, aprovados, reprovados, pct: percentual(aprovados, aprovados + reprovados) };
}

// ---------------- Ocupação da agenda: dia da semana × horário ----------------
export interface CelulaOcupacao { disponivel: number; aulas: number; pct: number | null }
export interface MapaOcupacao {
  /** Dias da semana que aparecem (0 = domingo), de segunda a domingo. */
  dias: number[]; horas: number[];
  celulas: Record<string, CelulaOcupacao>;
  total: { disponivel: number; aulas: number; pct: number | null };
  maisCheio?: { dia: number; hora: number; pct: number }; maisVazio?: { dia: number; hora: number; pct: number };
  longoDemais: boolean;
}
export const chaveCelula = (dia: number, hora: number) => `${dia}|${hora}`;

/**
 * Para cada dia da semana e hora cheia: quantos horários de grade havia livres (sem bloqueio nem viagem) e quantas aulas foram marcadas.
 * O total usa o mesmo cálculo do indicador "Ocupação da frota".
 */
export function mapaOcupacao(s: State, p: Intervalo, unidade?: string): MapaOcupacao {
  const vazio = { disponivel: 0, aulas: 0, pct: null };
  if (diasNoPeriodo(p.de, p.ate) > 400) return { dias: [], horas: [], celulas: {}, total: vazio, longoDemais: true };
  const abertos = diasAbertos(s);
  const dias = Array.from({ length: diasNoPeriodo(p.de, p.ate) }, (_, i) => addDays(p.de, i)).filter((d) => abertos.includes(diaSemana(d)));
  const celulas: Record<string, { disponivel: number; aulas: number }> = {};
  const celula = (dia: number, hora: number) => (celulas[chaveCelula(dia, hora)] ??= { disponivel: 0, aulas: 0 });
  const veiculos = s.frota.veiculos.filter((v) => v.ativo && (!unidade || nomeUnidade(v.cidadeBase) === unidade));
  for (const v of veiculos) {
    const g = s.frota.grades.find((x) => x.veiculoId === v.id);
    const horarios = g && !g.bloqueada ? horariosDaGrade(s, v.id, "padrao") : [];
    for (const d of dias) {
      for (const h of horarios) {
        const bloqueado = s.agenda.bloqueios.some((b) => b.veiculoId === v.id && b.data === d && b.hora === h) || localizacaoVeiculo(s, v.id, d, h).emTransito;
        if (!bloqueado) celula(diaSemana(d), Number(h.slice(0, 2))).disponivel++;
      }
    }
    for (const a of s.agenda.aulas) {
      if (a.veiculoId !== v.id || a.status === "cancelada" || !dentro(a.data, p) || !abertos.includes(diaSemana(a.data))) continue;
      celula(diaSemana(a.data), Number(a.hora.slice(0, 2))).aulas++;
    }
  }
  const final: Record<string, CelulaOcupacao> = {};
  // A célula nunca passa de 100% (aula marcada em horário que a grade dá como bloqueado ou em viagem); os números reais seguem em aulas/disponivel.
  for (const [k, c] of Object.entries(celulas)) { const pct = percentual(c.aulas, c.disponivel); final[k] = { ...c, pct: pct === null ? null : Math.min(100, pct) }; }
  const usados = Object.keys(final).map((k) => k.split("|").map(Number));
  const diasMostrados = [...new Set([...abertos, ...usados.map((u) => u[0])])].filter((d) => usados.some((u) => u[0] === d) || abertos.includes(d)).sort((a, b) => (a || 7) - (b || 7));
  const horas = [...new Set(usados.map((u) => u[1]))].sort((a, b) => a - b);
  // total igual ao do indicador
  const ind = ocupacaoFrota(s, { de: p.de, ate: p.ate, unidade });
  const disponivel = soma(ind.map((x) => x.disponivel)), aulas = soma(ind.map((x) => x.aulas));
  const comValor = Object.entries(final).filter(([, c]) => c.pct !== null && c.disponivel > 0);
  const ordenados = [...comValor].sort((a, b) => (b[1].pct ?? 0) - (a[1].pct ?? 0) || b[1].aulas - a[1].aulas);
  const ponto = (e?: [string, CelulaOcupacao]) => { if (!e) return undefined; const [dia, hora] = e[0].split("|").map(Number); return { dia, hora, pct: e[1].pct ?? 0 }; };
  const cheio = ponto(ordenados[0]);
  return {
    dias: diasMostrados, horas, celulas: final, total: { disponivel, aulas, pct: percentual(aulas, disponivel) },
    ...(cheio && cheio.pct > 0 ? { maisCheio: cheio } : {}), ...(ordenados.length > 1 ? { maisVazio: ponto(ordenados[ordenados.length - 1]) } : {}), longoDemais: false,
  };
}
