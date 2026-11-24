// Fase 6, bloco 7 — Pedagógico: aprovação na 1ª tentativa, instrutor principal e participantes, tempo de conclusão,
// alunos parados por etapa, evasão, faltas e cancelamentos. Tudo calculado do que o sistema já registra.
import { diasNoPeriodo, percentual } from "./indicadores";
import { NOME_ETAPA, limitesParado, primeirasTentativas, situacaoAluno, type EtapaAluno } from "./painel";
import type { Resultado, State } from "./types";

export interface FiltroPed { de: string; ate: string; unidade?: string }
const dentro = (d: string | undefined, f: FiltroPed) => !!d && d.slice(0, 10) >= f.de && d.slice(0, 10) <= f.ate;
const unAluno = (s: State, id: string) => s.alunos.find((a) => a.id === id)?.unidade;
const nomeAluno = (s: State, id: string) => s.alunos.find((a) => a.id === id)?.nome ?? "—";
const dias = (de: string, ate: string) => diasNoPeriodo(de, ate) - 1;
const media = (l: number[]) => (l.length ? Math.round((l.reduce((a, x) => a + x, 0) / l.length) * 10) / 10 : null);

// ---------------- Instrutor principal e participantes ----------------
export interface PapelInstrutor { principalId?: string; participantes: { instrutorId: string; aulas: number }[]; totalAulas: number }
/** Principal = quem deu mais aulas ao aluno (empate: quem deu a aula mais recente). Os demais são participantes. */
export function instrutorPrincipal(s: State, alunoId: string, ate?: string): PapelInstrutor {
  const por = new Map<string, { n: number; ultima: string }>();
  for (const a of s.agenda.aulas) {
    if (a.alunoId !== alunoId || a.status !== "realizada" || (ate && a.data > ate)) continue;
    const x = por.get(a.instrutorId) ?? { n: 0, ultima: "" };
    por.set(a.instrutorId, { n: x.n + 1, ultima: a.data > x.ultima ? a.data : x.ultima });
  }
  const ordem = [...por.entries()].sort((a, b) => b[1].n - a[1].n || b[1].ultima.localeCompare(a[1].ultima));
  return { principalId: ordem[0]?.[0], participantes: ordem.slice(1).map(([instrutorId, v]) => ({ instrutorId, aulas: v.n })), totalAulas: ordem.reduce((a, [, v]) => a + v.n, 0) };
}

export interface LinhaInstrutor {
  instrutorId: string; alunosPrincipal: number; alunosParticipante: number; aulas: number;
  /** Prática na 1ª tentativa dos alunos em que ele é o principal, no período. */
  praticaAprovados: number; praticaTotal: number; praticaPct: number | null;
}
export function porInstrutor(s: State, f: FiltroPed): LinhaInstrutor[] {
  const alunos = [...new Set(s.agenda.aulas.filter((a) => a.status === "realizada").map((a) => a.alunoId))].filter((id) => !f.unidade || unAluno(s, id) === f.unidade);
  const papeis = new Map(alunos.map((id) => [id, instrutorPrincipal(s, id)]));
  const primeiras = primeirasTentativas(s, "pratico").filter((e) => dentro(e.data, f) && (!f.unidade || unAluno(s, e.alunoId) === f.unidade));
  return s.funcionarios.filter((x) => x.cargo === "instrutor").map((i) => {
    const prin = alunos.filter((id) => papeis.get(id)?.principalId === i.id);
    const part = alunos.filter((id) => papeis.get(id)?.participantes.some((p) => p.instrutorId === i.id));
    const aulas = s.agenda.aulas.filter((a) => a.instrutorId === i.id && a.status === "realizada" && dentro(a.data, f) && (!f.unidade || unAluno(s, a.alunoId) === f.unidade)).length;
    const meus = primeiras.filter((e) => prin.includes(e.alunoId));
    const ok = meus.filter((e) => e.status === "aprovado").length;
    return { instrutorId: i.id, alunosPrincipal: prin.length, alunosParticipante: part.length, aulas, praticaAprovados: ok, praticaTotal: meus.length, praticaPct: percentual(ok, meus.length) };
  }).filter((l) => l.alunosPrincipal > 0 || l.alunosParticipante > 0 || l.aulas > 0).sort((a, b) => b.aulas - a.aulas);
}

// ---------------- Alunos parados por etapa ----------------
export interface AlunoParado { alunoId: string; nome: string; etapa: EtapaAluno; diasParado: number; ultimaTexto: string; ultima: string; limite: number; risco: boolean }
/** Alunos com matrícula ativa sem movimento além do limite da etapa. "risco" = parado há mais que o dobro do limite. */
export function alunosParados(s: State, f: Pick<FiltroPed, "ate" | "unidade">): AlunoParado[] {
  const lim = limitesParado(s);
  const ativos = [...new Set(s.matriculas.filter((m) => m.status === "ativa").map((m) => m.alunoId))].filter((id) => !f.unidade || unAluno(s, id) === f.unidade);
  return ativos.map((id) => { const x = situacaoAluno(s, id, f.ate); return { alunoId: id, nome: nomeAluno(s, id), etapa: x.etapa, diasParado: dias(x.ultima, f.ate), ultimaTexto: x.ultimaTexto, ultima: x.ultima, limite: lim[x.etapa], risco: false }; })
    .filter((x) => x.diasParado > x.limite).map((x) => ({ ...x, risco: x.diasParado > x.limite * 2 })).sort((a, b) => b.diasParado - a.diasParado);
}
export const paradosPorEtapa = (l: AlunoParado[]) => (Object.keys(NOME_ETAPA) as EtapaAluno[]).map((e) => ({ etapa: e, nome: NOME_ETAPA[e], alunos: l.filter((x) => x.etapa === e) }));

// ---------------- Aprovação, tempo de conclusão, evasão ----------------
export interface ResumoPedagogico {
  aprovTeorica: { aprovados: number; total: number; pct: number | null };
  aprovPratica: { aprovados: number; total: number; pct: number | null };
  /** Média de dias entre a matrícula e a conclusão do processo. */
  conclusao: { mediaDias: number | null; concluidos: number; estimados: number };
  /** Matrículas feitas no período que hoje estão canceladas. */
  evasao: { canceladas: number; total: number; pct: number | null };
  risco: number;
}
export function resumoPedagogico(s: State, f: FiltroPed): ResumoPedagogico {
  const ap = (tipo: "teorico" | "pratico") => { const l = primeirasTentativas(s, tipo).filter((e) => dentro(e.data, f) && (!f.unidade || unAluno(s, e.alunoId) === f.unidade)); const ok = l.filter((e) => e.status === "aprovado").length; return { aprovados: ok, total: l.length, pct: percentual(ok, l.length) }; };
  const inicioDe = (m: { vendaId: string }) => s.vendas.find((v) => v.id === m.vendaId)?.criadaEm.slice(0, 10);
  const concl = s.matriculas.filter((m) => m.status === "concluida" && (!f.unidade || unAluno(s, m.alunoId) === f.unidade)).map((m) => {
    const ini = inicioDe(m); if (!ini) return null;
    const fim = m.concluidaEm ?? situacaoAluno(s, m.alunoId, f.ate).ultima;
    return { fim, dias: dias(ini, fim), estimado: !m.concluidaEm };
  }).filter((x): x is { fim: string; dias: number; estimado: boolean } => !!x && dentro(x.fim, f) && x.dias >= 0);
  const coorte = s.matriculas.filter((m) => dentro(inicioDe(m), f) && (!f.unidade || unAluno(s, m.alunoId) === f.unidade));
  const canc = coorte.filter((m) => m.status === "cancelada").length;
  return {
    aprovTeorica: ap("teorico"), aprovPratica: ap("pratico"),
    conclusao: { mediaDias: media(concl.map((x) => x.dias)), concluidos: concl.length, estimados: concl.filter((x) => x.estimado).length },
    evasao: { canceladas: canc, total: coorte.length, pct: percentual(canc, coorte.length) },
    risco: alunosParados(s, f).filter((x) => x.risco).length,
  };
}

// ---------------- Faltas e cancelamentos de aulas ----------------
export interface ResumoFaltas {
  marcadas: number; realizadas: number; faltas: number; canceladas: number; faltasPct: number | null; canceladasPct: number | null;
  motivos: { motivo: string; qtd: number }[];
  reincidentes: { alunoId: string; nome: string; faltas: number }[];
  porInstrutor: { instrutorId: string; faltas: number; canceladas: number; aulas: number }[];
}
export function faltasECancelamentos(s: State, f: FiltroPed): ResumoFaltas {
  const aulas = s.agenda.aulas.filter((a) => dentro(a.data, f) && (!f.unidade || unAluno(s, a.alunoId) === f.unidade));
  const faltas = aulas.filter((a) => a.status === "falta"), canc = aulas.filter((a) => a.status === "cancelada");
  const considerar = aulas.filter((a) => a.status !== "agendada").length; // aulas que já tiveram desfecho
  const motivos = new Map<string, number>();
  for (const a of canc) { const m = a.cancelamento?.justificativa?.trim() || "Sem motivo registrado"; motivos.set(m, (motivos.get(m) ?? 0) + 1); }
  const porAluno = new Map<string, number>();
  for (const a of faltas) porAluno.set(a.alunoId, (porAluno.get(a.alunoId) ?? 0) + 1);
  const instrutores = [...new Set(aulas.map((a) => a.instrutorId))];
  return {
    marcadas: aulas.length, realizadas: aulas.filter((a) => a.status === "realizada").length, faltas: faltas.length, canceladas: canc.length,
    faltasPct: percentual(faltas.length, considerar), canceladasPct: percentual(canc.length, considerar),
    motivos: [...motivos.entries()].map(([motivo, qtd]) => ({ motivo, qtd })).sort((a, b) => b.qtd - a.qtd),
    reincidentes: [...porAluno.entries()].filter(([, n]) => n >= 2).map(([alunoId, n]) => ({ alunoId, nome: nomeAluno(s, alunoId), faltas: n })).sort((a, b) => b.faltas - a.faltas),
    porInstrutor: instrutores.map((id) => ({ instrutorId: id, faltas: faltas.filter((a) => a.instrutorId === id).length, canceladas: canc.filter((a) => a.instrutorId === id).length, aulas: aulas.filter((a) => a.instrutorId === id).length })).filter((x) => x.faltas + x.canceladas > 0).sort((a, b) => b.faltas + b.canceladas - (a.faltas + a.canceladas)),
  };
}

// ---------------- Limites de "aluno parado" (configuráveis) ----------------
export function definirLimitesParado(s: State, l: { teorica: number; pratica: number; aguardando_exame: number }, o: { usuarioId: string; hoje: string }): Resultado {
  const u = s.funcionarios.find((f) => f.id === o.usuarioId && f.ativo);
  if (!u || (u.cargo !== "gestor" && u.cargo !== "gerente")) return { ok: false, erro: "Só gerente ou gestor altera os limites de aluno parado." };
  for (const v of [l.teorica, l.pratica, l.aguardando_exame]) if (!Number.isInteger(v) || v < 1 || v > 180) return { ok: false, erro: "Use de 1 a 180 dias em cada etapa." };
  return { ok: true, state: { ...s, config: { ...s.config, limitesParado: { teorica: l.teorica, pratica: l.pratica, aguardando_exame: l.aguardando_exame }, alteracoes: [...s.config.alteracoes, { em: o.hoje, porId: o.usuarioId, texto: `Aluno parado: teórica ${l.teorica}, prática ${l.pratica}, aguardando exame ${l.aguardando_exame} dias` }] } } };
}
