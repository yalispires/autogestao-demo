// Frota, grades e viagens. Cidade de cada veículo = cidade-base + viagens (planejadas ou concluídas).
// Valores/regras marcados como ILUSTRATIVOS dependem de decisões pendentes.
import { addMin, hhmmDe, minDoDia, partes, ts, tsDe } from "../lib/tempo";
import { barraDataPassada } from "./permissoes";
import { HOJE } from "./relogio";
import type { Aula, Cidade, Frota, MeioRetorno, Resultado, State, Veiculo, Viagem } from "./types";

const ok = (state: State, id?: string): Resultado => ({ ok: true, state, id });
const erro = (e: string): Resultado => ({ ok: false, erro: e });
const nid = (s: State, p: string): [State, string] => [{ ...s, seq: s.seq + 1 }, `${p}${s.seq + 1}`];
const gerencia = (s: State, id: string) => { const f = s.funcionarios.find((x) => x.id === id && x.ativo); return !!f && (f.cargo === "gestor" || f.cargo === "gerente"); };
const comFrota = (s: State, f: Partial<Frota>): State => ({ ...s, frota: { ...s.frota, ...f } });

export const chaveDistancia = (a: Cidade, b: Cidade) => [a, b].sort().join("|");
/** Distância cadastrada entre duas cidades (km). null = ainda não informada. */
export const distanciaKm = (s: State, a: Cidade, b: Cidade): number | null => (a === b ? 0 : s.cadastro.distancias[chaveDistancia(a, b)] ?? null);
/** Tempo médio de viagem (min), arredondado para 10 min, pela velocidade média cadastrada. null = distância não informada. */
export const duracaoViagemMin = (s: State, a: Cidade, b: Cidade): number | null => {
  const km = distanciaKm(s, a, b);
  if (km === null) return null;
  return Math.max(10, Math.ceil(((km / (s.cadastro.velocidadeMediaKmH || 60)) * 60) / 10) * 10);
};
/** "1h30", "2h", "45 min" */
export const fmtDuracao = (min: number) => { const h = Math.floor(min / 60), m = min % 60; return h === 0 ? `${m} min` : m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`; };
/** De onde para onde: distância e tempo médio entre duas cidades (null se a distância não foi informada). */
export function resumoDeslocamento(s: State, de: Cidade, para: Cidade) {
  const km = distanciaKm(s, de, para), minutos = duracaoViagemMin(s, de, para);
  if (km === null || minutos === null) return null;
  return { km, minutos, texto: `${km} km · tempo médio ${fmtDuracao(minutos)}` };
}

export const viagensDoVeiculo = (s: State, veiculoId: string) =>
  s.frota.viagens.filter((v) => v.veiculoId === veiculoId && v.status !== "cancelada").sort((a, b) => a.saida.localeCompare(b.saida));

export interface Localizacao { cidade: Cidade; emTransito: boolean; viagemId?: string }
/** Onde o veículo estará em uma data/hora. Durante uma viagem ele está em trânsito (indisponível). */
export function localizacaoVeiculo(s: State, veiculoId: string, data: string, hora: string): Localizacao {
  const v = s.frota.veiculos.find((x) => x.id === veiculoId);
  if (!v) return { cidade: "Centro", emTransito: false };
  const t = ts(data, hora);
  let cidade: Cidade = v.cidadeBase;
  for (const g of viagensDoVeiculo(s, veiculoId)) {
    if (t >= tsDe(g.saida) && t < tsDe(g.chegada)) return { cidade: g.origem, emTransito: true, viagemId: g.id };
    if (t >= tsDe(g.chegada)) cidade = g.destino;
  }
  return { cidade, emTransito: false };
}

/** O veículo está parado na cidade (fora de viagem) durante todo o intervalo? Devolve o motivo se não estiver. */
export function veiculoNaCidade(s: State, veiculoId: string, cidade: string, data: string, hora: string, duracaoMin: number): string | null {
  const ini = localizacaoVeiculo(s, veiculoId, data, hora);
  const f = addMin(data, hora, duracaoMin - 1);
  const fim = localizacaoVeiculo(s, veiculoId, f.data, f.hora);
  if (ini.emTransito || fim.emTransito) return "O veículo está em viagem neste horário.";
  if (ini.cidade !== cidade || fim.cidade !== cidade) return `O veículo estará em ${ini.cidade}, não em ${cidade}.`;
  return null;
}

/** Motorista de uma viagem fica ocupado durante o deslocamento (pode ser diferente do instrutor da aula). */
export function motoristaEmViagem(s: State, instrutorId: string, ini: string, fim: string): Viagem | undefined {
  return s.frota.viagens.find((v) => v.status !== "cancelada" && v.motoristaIdaId === instrutorId && tsDe(v.saida) < tsDe(fim) && tsDe(ini) < tsDe(v.chegada));
}

/** A cadeia de viagens do veículo precisa ser coerente: cada saída parte de onde ele realmente está. */
function cadeiaValida(s: State, veiculoId: string): string | null {
  const v = s.frota.veiculos.find((x) => x.id === veiculoId)!;
  let atual: Cidade = v.cidadeBase;
  let livreDesde = "";
  for (const g of viagensDoVeiculo(s, veiculoId)) {
    if (livreDesde && tsDe(g.saida) < tsDe(livreDesde)) return `O veículo ainda estaria em viagem: a saída de ${g.saida.slice(8, 10)}/${g.saida.slice(5, 7)} às ${g.saida.slice(11, 16)} é antes da chegada anterior (${livreDesde.slice(11, 16)}).`;
    livreDesde = g.chegada;
    if (g.origem !== atual) return `Já existe uma viagem planejada em ${g.saida.slice(8, 10)}/${g.saida.slice(5, 7)} que sai de ${g.origem}, mas o veículo estaria em ${atual} nesse ponto. Ajuste ou cancele aquela viagem primeiro.`;
    atual = g.destino;
  }
  return null;
}

/** Aulas e exames marcados que ficariam impossíveis com a frota (veículo na cidade errada ou em trânsito). */
function conflitoComMarcacoes(s: State, veiculoId: string, ignorarAulas = false): string | null {
  for (const a of ignorarAulas ? [] : s.agenda.aulas) {
    if (a.veiculoId !== veiculoId || a.status !== "agendada") continue;
    const e = veiculoNaCidade(s, veiculoId, a.cidade, a.data, a.hora, a.duracaoMin);
    if (e) return `Há aula marcada em ${a.data} às ${a.hora} que ficaria impossível: ${e}`;
  }
  for (const x of s.agenda.exames) {
    if (x.veiculoId !== veiculoId || x.status !== "marcado") continue;
    const e = veiculoNaCidade(s, veiculoId, x.cidade, x.data, x.hora, 60);
    if (e) return `Há exame prático em ${x.data} às ${x.hora} que ficaria impossível: ${e}`;
  }
  return null;
}

export interface DadosViagem {
  veiculoId: string; origem?: Cidade; destino: Cidade; saida: string; chegada?: string; motoristaIdaId: string; motoristaVoltaId?: string;
  meioRetorno: MeioRetorno; motivo: Viagem["motivo"]; obs?: string; usuarioId: string;
  programaId?: string; perna?: "ida" | "volta"; atividade?: string; instrutoresFora?: string[];
  /** Não confere as aulas do motorista (quem chama já conferiu o período todo). */
  ignorarAulas?: boolean;
}

export function criarViagem(s: State, d: DadosViagem): Resultado {
  const passado = barraDataPassada(s, d.usuarioId, d.saida, HOJE);
  if (passado) return erro(passado);
  const p = prepararViagem(s, d);
  if (!p.ok) return p;
  const c = cadeiaValida(p.state, d.veiculoId) ?? conflitoComMarcacoes(p.state, d.veiculoId);
  return c ? erro(c) : ok(p.state, p.id);
}

const falha = (e: string) => ({ ok: false as const, erro: e });
type Preparo = { ok: true; state: State; id: string; viagem: Viagem } | { ok: false; erro: string };
/** Monta uma perna de viagem sem conferir a cadeia toda (quem chama confere no fim). */
function prepararViagem(s: State, d: DadosViagem): Preparo {
  const v = s.frota.veiculos.find((x) => x.id === d.veiculoId);
  if (!v || !v.ativo) return falha("Veículo inválido ou inativo.");
  const ida = s.funcionarios.find((f) => f.id === d.motoristaIdaId);
  if (!ida || !ida.ativo || ida.cargo !== "instrutor") return falha("O motorista da ida precisa ser um instrutor ativo.");
  if (d.motoristaVoltaId && !s.funcionarios.find((f) => f.id === d.motoristaVoltaId && f.ativo)) return falha("Motorista da volta inválido.");
  const a = partes(d.saida);
  const loc = localizacaoVeiculo(s, v.id, a.data, a.hora);
  if (loc.emTransito) return falha("O veículo já está em viagem neste horário.");
  if (d.origem && d.origem !== loc.cidade) return falha(`Nesse horário o veículo estará em ${loc.cidade}, não em ${d.origem}. Ajuste a origem, o dia ou a hora.`);
  if (loc.cidade === d.destino) return falha(`O veículo já estará em ${d.destino} nesse horário.`);
  if (!s.cadastro.cidades.some((c) => c.nome === d.destino)) return falha("Cidade de destino não cadastrada.");
  const dur = duracaoViagemMin(s, loc.cidade, d.destino);
  if (dur === null && !d.chegada) return falha(`Informe a distância entre ${loc.cidade} e ${d.destino} (em Cadastros ou aqui) para calcular o tempo da viagem.`);
  const f = d.chegada ?? (() => { const x = addMin(a.data, a.hora, dur ?? 0); return `${x.data} ${x.hora}`; })();
  if (tsDe(f) <= tsDe(d.saida)) return falha("A chegada precisa ser depois da saída.");
  if (motoristaEmViagem(s, d.motoristaIdaId, d.saida, f)) return falha("O motorista já está em outra viagem nesse período.");
  for (const au of d.ignorarAulas ? [] : s.agenda.aulas) { // motorista não pode estar dando aula enquanto dirige
    if (au.instrutorId !== d.motoristaIdaId || au.status === "cancelada") continue;
    const fimAula = addMin(au.data, au.hora, au.duracaoMin);
    if (ts(au.data, au.hora) < tsDe(f) && tsDe(d.saida) < ts(fimAula.data, fimAula.hora)) return falha(`O motorista tem aula em ${au.data} às ${au.hora}, durante a viagem.`);
  }
  const [st, id] = nid(s, "VG");
  const viagem: Viagem = { id, veiculoId: v.id, origem: loc.cidade, destino: d.destino, saida: d.saida, chegada: f, motoristaIdaId: d.motoristaIdaId, motoristaVoltaId: d.motoristaVoltaId, meioRetorno: d.meioRetorno, motivo: d.motivo, status: "planejada", obs: d.obs,
    ...(d.programaId ? { programaId: d.programaId, perna: d.perna } : {}), ...(d.atividade ? { atividade: d.atividade } : {}), ...(d.instrutoresFora?.length ? { instrutoresFora: d.instrutoresFora } : {}) };
  return { ok: true, state: comFrota(st, { viagens: [...st.frota.viagens, viagem] }), id, viagem };
}

// ---------------- Programação de viagem (ida + atividade no destino + volta) ----------------
export interface DadosPrograma {
  veiculoId: string; origem?: Cidade; destino: Cidade; saida: string; // "AAAA-MM-DD HH:MM"
  /** Distância informada na hora (km). Fica salva no cadastro de distâncias. */
  km?: number;
  /** Saída da volta ("AAAA-MM-DD HH:MM"). Sem ela, o veículo fica no destino. */
  retorno?: string;
  motoristaIdaId: string; motoristaVoltaId?: string;
  /** Como o motorista da ida volta para casa quando o veículo fica dias no destino. */
  meioRetorno?: MeioRetorno;
  motivo: Viagem["motivo"]; atividade?: string; obs?: string; usuarioId: string;
  /** Não confere as aulas do período (usado para simular a viagem e achar saídas para as aulas em conflito). */
  ignorarAulas?: boolean;
}

export interface ConflitoViagem { aula: Aula; instrutorId: string; /** "instrutor": quem leva/traz tem aula; "veiculo": o carro da viagem tem aula; "ambos" */ motivo: "instrutor" | "veiculo" | "ambos" }

/** Aulas marcadas que ficam em conflito com a viagem:
 *  - do instrutor que leva/traz (em qualquer carro), do início da ida até a chegada da volta;
 *  - do próprio veículo, enquanto ele estiver fora (sem volta programada, até o fim da agenda).
 *  Em "aulas em outra cidade", aulas no destino não contam (ele vai dar aula lá). */
export function conflitosViagem(s: State, d: DadosPrograma): ConflitoViagem[] {
  const v = s.frota.veiculos.find((x) => x.id === d.veiculoId);
  if (!v) return [];
  const a = partes(d.saida);
  const origem = d.origem ?? localizacaoVeiculo(s, v.id, a.data, a.hora).cidade;
  const min = d.km ? Math.max(10, Math.ceil(((d.km / (s.cadastro.velocidadeMediaKmH || 60)) * 60) / 10) * 10) : duracaoViagemMin(s, origem, d.destino);
  if (min === null || origem === d.destino) return [];
  const ini = tsDe(d.saida);
  const fimInstrutor = (d.retorno ? tsDe(d.retorno) : ini) + min;
  const fimVeiculo = d.retorno ? tsDe(d.retorno) + min : Number.POSITIVE_INFINITY;
  const quem = [...new Set([d.motoristaIdaId, ...(d.retorno ? [d.motoristaVoltaId || d.motoristaIdaId] : [])])];
  const r: ConflitoViagem[] = [];
  for (const au of s.agenda.aulas) {
    if (au.status !== "agendada") continue;
    const i = ts(au.data, au.hora), f = i + au.duracaoMin;
    const foraDestino = !(d.motivo === "aulas" && au.cidade === d.destino);
    const doInstrutor = quem.includes(au.instrutorId) && i < fimInstrutor && ini < f && foraDestino;
    const doVeiculo = au.veiculoId === v.id && f > ini && i < fimVeiculo && au.cidade !== d.destino;
    if (doInstrutor || doVeiculo) r.push({ aula: au, instrutorId: au.instrutorId, motivo: doInstrutor && doVeiculo ? "ambos" : doInstrutor ? "instrutor" : "veiculo" });
  }
  return r.sort((x, y) => (x.aula.data + x.aula.hora).localeCompare(y.aula.data + y.aula.hora));
}

/** Programa a viagem inteira de uma vez. Ex.: sai 07:30 de João Pinheiro, chega 09:10 em Paracatu, prova até 10:30, volta e chega 12:10.
 *  O veículo fica fora da agenda da cidade de origem durante todo o período. */
export function programarViagem(s: State, d: DadosPrograma, saidaJaLancada?: string): Resultado {
  // alterar uma viagem sem mexer na saída não é lançar no passado
  const passado = d.saida !== saidaJaLancada ? barraDataPassada(s, d.usuarioId, d.saida, HOJE) : null;
  if (passado) return erro(passado);
  const v = s.frota.veiculos.find((x) => x.id === d.veiculoId);
  if (!v || !v.ativo) return erro("Escolha o veículo.");
  const a = partes(d.saida);
  const origem = d.origem ?? localizacaoVeiculo(s, v.id, a.data, a.hora).cidade;
  let st = s;
  if (d.km !== undefined) {
    if (!Number.isInteger(d.km) || d.km < 1 || d.km > 3000) return erro("Informe a distância em km (de 1 a 3000).");
    if (origem === d.destino) return erro("Origem e destino são a mesma cidade.");
    st = { ...st, cadastro: { ...st.cadastro, distancias: { ...st.cadastro.distancias, [chaveDistancia(origem, d.destino)]: d.km } } };
  }
  if (!d.ignorarAulas) {
    const cf = conflitosViagem(s, d);
    if (cf.length) {
      const nome = s.funcionarios.find((f) => f.id === cf[0].instrutorId)?.nome.split(" ")[0] ?? "O instrutor";
      return erro(`${cf.length} aula(s) atrapalham a viagem (primeira: ${nome}, ${cf[0].aula.data.slice(8, 10)}/${cf[0].aula.data.slice(5, 7)} às ${cf[0].aula.hora}). Desmarque, remarque ou passe para outro instrutor antes de programar.`);
    }
  }
  const [st1, pid] = nid(st, "PV");
  const voltaId = d.motoristaVoltaId || d.motoristaIdaId;
  const fora = [...new Set(d.retorno ? [d.motoristaIdaId, voltaId] : [d.motoristaIdaId])];
  const mesmoDia = d.retorno ? d.retorno.slice(0, 10) === d.saida.slice(0, 10) : false;
  const ida = prepararViagem(st1, { veiculoId: v.id, origem, destino: d.destino, saida: d.saida, motoristaIdaId: d.motoristaIdaId, motoristaVoltaId: d.retorno ? voltaId : undefined,
    meioRetorno: d.retorno && (mesmoDia || voltaId === d.motoristaIdaId) && !d.meioRetorno ? "volta_no_veiculo" : d.meioRetorno ?? "rodoviario", motivo: d.motivo, obs: d.obs?.trim() || undefined,
    usuarioId: d.usuarioId, programaId: pid, perna: "ida", atividade: d.atividade?.trim() || undefined, instrutoresFora: fora, ignorarAulas: true });
  if (!ida.ok) return ida;
  let fim = ida.state;
  if (d.retorno) {
    if (tsDe(d.retorno) < tsDe(ida.viagem.chegada)) return erro(`A volta precisa sair depois da chegada em ${d.destino} (${ida.viagem.chegada.slice(11, 16)}).`);
    const volta = prepararViagem(fim, { veiculoId: v.id, origem: d.destino, destino: origem, saida: d.retorno, motoristaIdaId: voltaId, meioRetorno: "volta_no_veiculo", motivo: d.motivo, usuarioId: d.usuarioId, programaId: pid, perna: "volta", ignorarAulas: true });
    if (!volta.ok) return erro(`Volta: ${volta.erro}`);
    fim = volta.state;
  }
  const c = cadeiaValida(fim, v.id) ?? conflitoComMarcacoes(fim, v.id, d.ignorarAulas);
  return c ? erro(c) : ok(fim, pid);
}

export const pernasDoPrograma = (s: State, programaId: string) => s.frota.viagens.filter((x) => x.programaId === programaId).sort((a, b) => a.saida.localeCompare(b.saida));

export function cancelarPrograma(s: State, programaId: string, usuarioId: string): Resultado {
  const pernas = pernasDoPrograma(s, programaId).filter((x) => x.status === "planejada");
  if (pernas.length === 0) return erro("Nada a cancelar nesta viagem.");
  const f = s.funcionarios.find((x) => x.id === usuarioId && x.ativo);
  if (!f || f.cargo === "instrutor") return erro("Sem permissão para cancelar viagens.");
  const novo = comFrota(s, { viagens: s.frota.viagens.map((x) => (x.programaId === programaId && x.status === "planejada" ? { ...x, status: "cancelada" } : x)) });
  const c = cadeiaValida(novo, pernas[0].veiculoId) ?? conflitoComMarcacoes(novo, pernas[0].veiculoId);
  return c ? erro(`Não é possível cancelar: ${c}`) : ok(novo);
}
/** Concluir só no dia e horário da viagem (a partir da saída). Gerência conclui qualquer uma; o instrutor conclui as viagens em que é motorista. */
export function podeConcluir(s: State, pernas: Viagem[], o: { agora: string; usuarioId: string }): string | null {
  const f = s.funcionarios.find((x) => x.id === o.usuarioId && x.ativo);
  if (!f) return "Usuário inválido.";
  if (f.cargo === "instrutor" && !pernas.some((g) => g.motoristaIdaId === f.id || g.motoristaVoltaId === f.id)) return "Só o instrutor da viagem pode concluí-la.";
  const inicio = pernas.map((g) => g.saida).sort()[0];
  if (tsDe(o.agora) < tsDe(inicio)) return `Só dá para concluir a partir do dia e horário da viagem (${inicio.slice(8, 10)}/${inicio.slice(5, 7)} às ${inicio.slice(11, 16)}).`;
  return null;
}
export function concluirPrograma(s: State, programaId: string, o: { agora: string; usuarioId: string }): Resultado {
  const abertas = pernasDoPrograma(s, programaId).filter((x) => x.status === "planejada");
  if (abertas.length === 0) return erro("Esta viagem já foi concluída ou cancelada.");
  const e = podeConcluir(s, pernasDoPrograma(s, programaId), o);
  if (e) return erro(e);
  return ok(comFrota(s, { viagens: s.frota.viagens.map((x) => (x.programaId === programaId && x.status === "planejada" ? { ...x, status: "concluida" } : x)) }));
}

// ---------------- Alterar uma viagem programada (horário, instrutor...) ----------------
/** Os dados da viagem programada (ainda planejada), para editar. */
export function dadosDoPrograma(s: State, programaId: string): DadosPrograma | null {
  const pernas = pernasDoPrograma(s, programaId).filter((x) => x.status === "planejada");
  const ida = pernas.find((x) => x.perna === "ida");
  if (!ida) return null;
  const volta = pernas.find((x) => x.perna === "volta");
  return { veiculoId: ida.veiculoId, origem: ida.origem, destino: ida.destino, saida: ida.saida, retorno: volta?.saida, motoristaIdaId: ida.motoristaIdaId, motoristaVoltaId: volta && volta.motoristaIdaId !== ida.motoristaIdaId ? volta.motoristaIdaId : undefined,
    meioRetorno: volta && ida.meioRetorno !== "volta_no_veiculo" ? ida.meioRetorno : undefined, motivo: ida.motivo, atividade: ida.atividade, obs: ida.obs, usuarioId: "" };
}
/** O estado sem a viagem programada (base para conferir a nova versão dela). */
export const semPrograma = (s: State, programaId: string): State => comFrota(s, { viagens: s.frota.viagens.filter((x) => x.programaId !== programaId) });

export function alterarPrograma(s: State, programaId: string, patch: Partial<Omit<DadosPrograma, "veiculoId" | "origem" | "destino" | "usuarioId">>, usuarioId: string): Resultado {
  const f = s.funcionarios.find((x) => x.id === usuarioId && x.ativo);
  if (!f || f.cargo === "instrutor") return erro("Sem permissão para alterar viagens.");
  const atual = dadosDoPrograma(s, programaId);
  if (!atual) return erro("Só viagens planejadas podem ser alteradas.");
  return programarViagem(semPrograma(s, programaId), { ...atual, ...patch, usuarioId }, atual.saida); // recusa se a nova versão tiver impedimento; o estado original não muda
}

/** Períodos em que o veículo fica em outra cidade (da chegada da ida até a saída da volta). */
export function estadiasDoVeiculo(s: State, veiculoId: string): { cidade: Cidade; de: string; ate?: string; motivo: Viagem["motivo"]; atividade?: string }[] {
  return viagensDoVeiculo(s, veiculoId).filter((g) => g.perna === "ida").map((g) => {
    const volta = s.frota.viagens.find((x) => x.programaId === g.programaId && x.perna === "volta" && x.status !== "cancelada");
    return { cidade: g.destino, de: g.chegada, ate: volta?.saida, motivo: g.motivo, atividade: g.atividade };
  });
}

/** Onde um instrutor estará por causa de uma viagem programada (do início da ida até a chegada da volta). null = sem viagem. */
export function instrutorFora(s: State, instrutorId: string, data: string, hora: string): { cidade: Cidade; viagem: Viagem } | null {
  const t = ts(data, hora);
  for (const g of s.frota.viagens) {
    if (g.status === "cancelada" || g.perna !== "ida" || !g.instrutoresFora?.includes(instrutorId)) continue;
    const volta = s.frota.viagens.find((x) => x.programaId === g.programaId && x.perna === "volta" && x.status !== "cancelada");
    if (t >= tsDe(g.saida) && t < tsDe(volta ? volta.chegada : g.chegada)) return { cidade: g.destino, viagem: g };
  }
  return null;
}

export function concluirViagem(s: State, viagemId: string, o: { agora: string; usuarioId: string }): Resultado {
  const g = s.frota.viagens.find((x) => x.id === viagemId);
  if (!g || g.status !== "planejada") return erro("Só viagens planejadas podem ser concluídas.");
  const e = podeConcluir(s, [g], o);
  if (e) return erro(e);
  return ok(comFrota(s, { viagens: s.frota.viagens.map((x) => x.id === viagemId ? { ...x, status: "concluida" } : x) }));
}

export function cancelarViagem(s: State, viagemId: string, usuarioId: string): Resultado {
  const g = s.frota.viagens.find((x) => x.id === viagemId);
  if (!g || g.status !== "planejada") return erro("Só viagens planejadas podem ser canceladas.");
  const f = s.funcionarios.find((x) => x.id === usuarioId && x.ativo);
  if (!f || f.cargo === "instrutor") return erro("Sem permissão para cancelar viagens.");
  const novo = comFrota(s, { viagens: s.frota.viagens.map((x) => x.id === viagemId ? { ...x, status: "cancelada" } : x) });
  const c = cadeiaValida(novo, g.veiculoId) ?? conflitoComMarcacoes(novo, g.veiculoId);
  if (c) return erro(`Não é possível cancelar: ${c}`);
  return ok(novo);
}

/** "Informar KM": o odômetro só pode subir. */
export function registrarKm(s: State, d: { veiculoId: string; km: number; data: string; porId: string }): Resultado {
  const v = s.frota.veiculos.find((x) => x.id === d.veiculoId);
  if (!v) return erro("Veículo não encontrado.");
  if (!Number.isInteger(d.km) || d.km < v.kmAtual) return erro(`O KM não pode ser menor que o atual (${v.kmAtual}).`);
  return ok(comFrota(s, { kms: [...s.frota.kms, { veiculoId: v.id, data: d.data, km: d.km, porId: d.porId }], veiculos: s.frota.veiculos.map((x) => x.id === v.id ? { ...x, kmAtual: d.km } : x) }));
}

/** Compromissos de hoje em diante que dependem do veículo (frase pronta para o aviso), ou "" quando não há. */
export function compromissosDoVeiculo(s: State, veiculoId: string, hoje = HOJE): string {
  const aulas = s.agenda.aulas.filter((a) => a.veiculoId === veiculoId && a.status === "agendada" && a.data >= hoje).length;
  const exames = s.agenda.exames.filter((e) => e.veiculoId === veiculoId && e.status === "marcado" && e.data >= hoje).length;
  const viagens = s.frota.viagens.filter((v) => v.veiculoId === veiculoId && v.status === "planejada" && v.chegada.slice(0, 10) >= hoje).length;
  const partes = [aulas && `${aulas} aula(s) agendada(s)`, exames && `${exames} exame(s) prático(s)`, viagens && `${viagens} viagem(ns) planejada(s)`].filter(Boolean);
  return partes.length ? `Este veículo tem ${partes.join(", ")}.` : "";
}

export function bloquearGrade(s: State, veiculoId: string, bloqueada: boolean, usuarioId: string): Resultado {
  if (!gerencia(s, usuarioId)) return erro("Bloquear/liberar grade exige gerente/gestor.");
  if (!s.frota.grades.some((g) => g.veiculoId === veiculoId)) return erro("Grade não encontrada.");
  return ok(comFrota(s, { grades: s.frota.grades.map((g) => g.veiculoId === veiculoId ? { ...g, bloqueada } : g) }));
}

const PLACA = /^[A-Z]{3}\d[A-Z0-9]\d{2}$/;
export function cadastrarVeiculo(s: State, d: Omit<Veiculo, "id" | "ativo" | "kmAtual"> & { kmAtual?: number; usuarioId: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Cadastrar veículo exige gerente/gestor.");
  const placa = d.placa.toUpperCase().replace("-", "");
  if (!PLACA.test(placa)) return erro("Placa inválida.");
  if (s.frota.veiculos.some((v) => v.placa.toUpperCase().replace("-", "") === placa)) return erro("Já existe veículo com esta placa.");
  if (!d.modelo.trim()) return erro("Informe o modelo.");
  if (!s.cadastro.cidades.some((c) => c.nome === d.cidadeBase && c.unidade)) return erro("Escolha uma cidade com unidade como base do veículo.");
  const [st, id] = nid(s, "VE");
  const { usuarioId, ...resto } = d;
  void usuarioId;
  const veiculo: Veiculo = { ...resto, placa: `${placa.slice(0, 3)}-${placa.slice(3)}`, id, ativo: true, kmAtual: d.kmAtual ?? 0 };
  return ok(comFrota(st, { veiculos: [...st.frota.veiculos, veiculo], grades: [...st.frota.grades, { veiculoId: id, horaInicio: "07:00", horaFim: "18:00", duracaoMin: 50, intervaloMin: 10 }] }), id);
}

/** Corrige o cadastro de um veículo (gerente/gestor). Não altera id nem KM (KM tem registro próprio). */
export function editarVeiculo(s: State, id: string, d: { tipo: Veiculo["tipo"]; categoria: string; marca: string; modelo: string; placa: string; cidadeBase: string; automatico: boolean; usuarioId: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Editar veículo exige gerente/gestor.");
  const v = s.frota.veiculos.find((x) => x.id === id);
  if (!v) return erro("Veículo não encontrado.");
  const placa = d.placa.toUpperCase().replace("-", "");
  if (!PLACA.test(placa)) return erro("Placa inválida.");
  if (s.frota.veiculos.some((x) => x.id !== id && x.placa.toUpperCase().replace("-", "") === placa)) return erro("Já existe outro veículo com esta placa.");
  if (!d.modelo.trim()) return erro("Informe o modelo.");
  if (!s.cadastro.cidades.some((c) => c.nome === d.cidadeBase && c.unidade)) return erro("Escolha uma cidade com unidade como base do veículo.");
  if (d.categoria !== v.categoria && s.agenda.aulas.some((a) => a.veiculoId === id && a.status === "agendada")) return erro("Há aulas agendadas neste veículo; desmarque-as antes de mudar a categoria.");
  const novo: Veiculo = { ...v, tipo: d.tipo, categoria: d.categoria, marca: d.marca.trim(), modelo: d.modelo.trim(), placa: `${placa.slice(0, 3)}-${placa.slice(3)}`, cidadeBase: d.cidadeBase, automatico: d.automatico };
  return ok(comFrota(s, { veiculos: s.frota.veiculos.map((x) => (x.id === id ? novo : x)) }));
}

export function ativarVeiculo(s: State, id: string, ativo: boolean, usuarioId: string): Resultado {
  if (!gerencia(s, usuarioId)) return erro("Exige gerente/gestor.");
  if (!s.frota.veiculos.some((x) => x.id === id)) return erro("Veículo não encontrado.");
  if (!ativo) { const pendente = compromissosDoVeiculo(s, id); if (pendente) return erro(`${pendente} Resolva antes de desativar.`); }
  return ok(comFrota(s, { veiculos: s.frota.veiculos.map((x) => (x.id === id ? { ...x, ativo } : x)) }));
}

export const dentroDaGrade = (s: State, veiculoId: string, hora: string, duracaoMin: number) => {
  const g = s.frota.grades.find((x) => x.veiculoId === veiculoId);
  return !!g && !g.bloqueada && minDoDia(hora) >= minDoDia(g.horaInicio) && minDoDia(hora) + duracaoMin <= minDoDia(g.horaFim);
};

// ---------------- Editar a grade (horário com intervalo ou corrido) ----------------
/** Horários de início das aulas: de `inicio` até `fim`, de `duracao + intervalo` em `duracao + intervalo`. Intervalo 0 = corrido (07:00, 07:50, 08:40...). */
export const horariosDaConfig = (c: { horaInicio: string; horaFim: string; duracaoMin: number; intervaloMin: number }): string[] => {
  const r: string[] = [];
  for (let t = minDoDia(c.horaInicio); t + c.duracaoMin <= minDoDia(c.horaFim); t += c.duracaoMin + c.intervaloMin) r.push(hhmmDe(t));
  return r;
};

export function editarGrade(s: State, veiculoId: string, d: { horaInicio: string; horaFim: string; duracaoMin: number; intervaloMin: number; usuarioId: string }): Resultado {
  if (!gerencia(s, d.usuarioId)) return erro("Alterar a grade exige gerente/gestor.");
  const g = s.frota.grades.find((x) => x.veiculoId === veiculoId);
  if (!g) return erro("Grade não encontrada.");
  const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!HORA.test(d.horaInicio) || !HORA.test(d.horaFim)) return erro("Informe horários válidos.");
  if (!Number.isInteger(d.duracaoMin) || d.duracaoMin < 20 || d.duracaoMin > 180) return erro("Duração da aula: de 20 a 180 minutos.");
  if (!Number.isInteger(d.intervaloMin) || d.intervaloMin < 0 || d.intervaloMin > 60) return erro("Intervalo: de 0 a 60 minutos.");
  if (minDoDia(d.horaFim) <= minDoDia(d.horaInicio)) return erro("O fim precisa ser depois do início.");
  const novas = horariosDaConfig(d);
  if (novas.length === 0) return erro("Nenhum horário cabe nessa janela.");
  const fora = s.agenda.aulas.find((a) => a.veiculoId === veiculoId && a.status === "agendada" && (!novas.includes(a.hora) || a.duracaoMin !== d.duracaoMin));
  if (fora) return erro(`Há aula marcada em ${fora.data.slice(8, 10)}/${fora.data.slice(5, 7)} às ${fora.hora} que não existiria na nova grade. Remarque ou desmarque as aulas antes de mudar.`);
  return ok(comFrota(s, { grades: s.frota.grades.map((x) => (x.veiculoId === veiculoId ? { ...x, horaInicio: d.horaInicio, horaFim: d.horaFim, duracaoMin: d.duracaoMin, intervaloMin: d.intervaloMin } : x)) }));
}

/** Instrutor que acompanha uma prova/treinamento/viagem fica ocupado do início da ida até a chegada da volta (não dá aula nesse período).
 *  Nas viagens de "aulas em outra cidade" ele pode dar aula no destino, então não entra aqui. */
export function instrutorOcupadoPorViagem(s: State, instrutorId: string, data: string, hora: string, duracaoMin: number): Viagem | null {
  const ini = ts(data, hora), fim = ini + duracaoMin;
  for (const g of s.frota.viagens) {
    if (g.status === "cancelada" || g.perna !== "ida" || g.motivo === "aulas" || !g.instrutoresFora?.includes(instrutorId)) continue;
    const volta = s.frota.viagens.find((x) => x.programaId === g.programaId && x.perna === "volta" && x.status !== "cancelada");
    if (tsDe(g.saida) < fim && ini < tsDe(volta ? volta.chegada : g.chegada)) return g;
  }
  return null;
}
