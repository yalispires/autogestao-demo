// Cadastros da empresa: cidades, distâncias, locais de prova e funcionários. Funções puras sobre o State.
import { temPermissao } from "./permissoes";
import { chaveDistancia } from "./frota";
import { HOJE } from "./relogio";
import { tiposBloqueioPadrao } from "./padroes";
import type { TipoBloqueio, Cargo, Cidade, Funcionario, Resultado, State, TipoLocal } from "./types";

const erro = (m: string): Resultado => ({ ok: false, erro: m });
export const nomeUnidade = (cidade: string) => `Unidade ${cidade}`;

/** Cidades onde a empresa tem unidade. */
export const cidadesComUnidade = (s: State): Cidade[] => s.cadastro.cidades.filter((c) => c.unidade).map((c) => c.nome);
export const todasCidades = (s: State): Cidade[] => s.cadastro.cidades.map((c) => c.nome);
/** Unidades no formato usado nos registros ("Unidade X"). */
export const unidadesLista = (s: State): { id: string; label: string }[] => cidadesComUnidade(s).map((c) => ({ id: nomeUnidade(c), label: c }));
export const locaisDe = (s: State, tipo: TipoLocal, cidade?: Cidade) => s.cadastro.locais.filter((l) => l.tipo === tipo && (!cidade || l.cidade === cidade));

export function adicionarCidade(s: State, nome: string, unidade: boolean): Resultado {
  const n = nome.trim();
  if (n.length < 2) return erro("Informe o nome da cidade.");
  if (s.cadastro.cidades.some((c) => c.nome.toLowerCase() === n.toLowerCase())) return erro("Essa cidade já está cadastrada.");
  return { ok: true, state: { ...s, cadastro: { ...s.cadastro, cidades: [...s.cadastro.cidades, { nome: n, unidade }] } } };
}

export function alternarUnidade(s: State, nome: string): Resultado {
  const c = s.cadastro.cidades.find((x) => x.nome === nome);
  if (!c) return erro("Cidade não encontrada.");
  if (c.unidade && (s.funcionarios.some((f) => f.unidade === nomeUnidade(nome)) || s.frota.veiculos.some((v) => v.cidadeBase === nome))) return erro("Há funcionários ou veículos nesta unidade. Mude-os de lugar antes.");
  return { ok: true, state: { ...s, cadastro: { ...s.cadastro, cidades: s.cadastro.cidades.map((x) => (x.nome === nome ? { ...x, unidade: !x.unidade } : x)) } } };
}

export function removerCidade(s: State, nome: string): Resultado {
  if (s.funcionarios.some((f) => f.unidade === nomeUnidade(nome) || f.cidades?.includes(nome))) return erro("Há funcionários ligados a esta cidade.");
  if (s.frota.veiculos.some((v) => v.cidadeBase === nome) || s.cadastro.locais.some((l) => l.cidade === nome)) return erro("Há veículos ou locais de prova nesta cidade. Remova-os antes.");
  if (s.agenda.aulas.some((a) => a.cidade === nome) || s.agenda.exames.some((e) => e.cidade === nome)) return erro("Já existem aulas ou exames nesta cidade; ela não pode ser apagada.");
  const distancias = Object.fromEntries(Object.entries(s.cadastro.distancias).filter(([k]) => !k.split("|").includes(nome)));
  return { ok: true, state: { ...s, cadastro: { ...s.cadastro, cidades: s.cadastro.cidades.filter((c) => c.nome !== nome), distancias } } };
}

/** km vazio/zero apaga a distância cadastrada. */
export function definirDistancia(s: State, a: Cidade, b: Cidade, km: number | null): Resultado {
  if (a === b) return erro("Escolha duas cidades diferentes.");
  const distancias = { ...s.cadastro.distancias };
  if (km === null || km <= 0) delete distancias[chaveDistancia(a, b)];
  else if (km > 3000) return erro("Distância muito grande; confira o valor em km.");
  else distancias[chaveDistancia(a, b)] = Math.round(km);
  return { ok: true, state: { ...s, cadastro: { ...s.cadastro, distancias } } };
}

export function definirVelocidade(s: State, kmh: number): Resultado {
  if (!(kmh >= 20 && kmh <= 120)) return erro("Velocidade média entre 20 e 120 km/h.");
  return { ok: true, state: { ...s, cadastro: { ...s.cadastro, velocidadeMediaKmH: Math.round(kmh) } } };
}

export function adicionarLocal(s: State, d: { tipo: TipoLocal; nome: string; cidade: Cidade }): Resultado {
  const nome = d.nome.trim();
  if (nome.length < 2) return erro("Informe o nome do local.");
  if (!s.cadastro.cidades.some((c) => c.nome === d.cidade)) return erro("Escolha a cidade do local.");
  if (s.cadastro.locais.some((l) => l.tipo === d.tipo && l.cidade === d.cidade && l.nome.toLowerCase() === nome.toLowerCase())) return erro("Esse local já está cadastrado nessa cidade.");
  const id = `L${s.seq + 1}`;
  return { ok: true, id, state: { ...s, seq: s.seq + 1, cadastro: { ...s.cadastro, locais: [...s.cadastro.locais, { id, tipo: d.tipo, nome, cidade: d.cidade }] } } };
}

export function removerLocal(s: State, id: string): Resultado {
  return { ok: true, state: { ...s, cadastro: { ...s.cadastro, locais: s.cadastro.locais.filter((l) => l.id !== id) } } };
}

/** Gerente cuida da equipe, mas só o gestor cria ou altera um gestor. */
const soGestor = (s: State, usuarioId: string | undefined, envolveGestor: boolean) =>
  usuarioId !== undefined && envolveGestor && s.funcionarios.find((f) => f.id === usuarioId)?.cargo !== "gestor" ? "Só o gestor cria ou altera o cadastro de um gestor." : null;

export function adicionarFuncionario(s: State, d: { nome: string; cargo: Cargo; cidade: Cidade; cidades?: Cidade[]; usuarioId?: string }): Resultado {
  const negado = soGestor(s, d.usuarioId, d.cargo === "gestor");
  if (negado) return erro(negado);
  const nome = d.nome.trim();
  if (nome.length < 2) return erro("Informe o nome.");
  if (!cidadesComUnidade(s).includes(d.cidade)) return erro("Escolha a unidade (cidade) do funcionário.");
  if (s.funcionarios.some((f) => f.nome.toLowerCase() === nome.toLowerCase() && f.cargo === d.cargo)) return erro("Já existe funcionário com esse nome e cargo.");
  const id = `F${s.seq + 1}`;
  const f: Funcionario = { id, nome, cargo: d.cargo, unidade: nomeUnidade(d.cidade), ativo: true, ...(d.cargo === "instrutor" ? { cidades: d.cidades?.length ? d.cidades : [d.cidade] } : {}) };
  return { ok: true, id, state: garantirCaixas({ ...s, seq: s.seq + 1, funcionarios: [...s.funcionarios, f] }) };
}

/** Quem vende e recebe (atendente, gerente e gestor) tem o seu caixa. Cria o que faltar; não mexe nos caixas que já existem. */
export function garantirCaixas(s: State): State {
  const faltam = s.funcionarios.filter((f) => f.ativo && f.cargo !== "instrutor" && !s.fin.contas.some((c) => c.tipo === "caixa" && c.donoId === f.id));
  if (faltam.length === 0) return s;
  const novas = faltam.map((f) => ({ id: `CXF${f.id}`, nome: `Caixa — ${f.nome.split(" ")[0]} (${f.unidade.replace("Unidade ", "")})`, tipo: "caixa" as const, donoId: f.id, unidade: f.unidade, saldoInicialCents: 0 }));
  return { ...s, fin: { ...s.fin, contas: [...s.fin.contas, ...novas.filter((n) => !s.fin.contas.some((c) => c.id === n.id))] } };
}

export function atualizarFuncionario(s: State, id: string, patch: { nome?: string; ativo?: boolean; cidades?: Cidade[]; unidade?: string }, usuarioId?: string): Resultado {
  const alvo = s.funcionarios.find((f) => f.id === id);
  if (!alvo) return erro("Funcionário não encontrado.");
  const negado = soGestor(s, usuarioId, alvo.cargo === "gestor");
  if (negado) return erro(negado);
  if (patch.ativo === false) {
    if (alvo.cargo === "gestor" && !s.funcionarios.some((f) => f.id !== id && f.ativo && f.cargo === "gestor")) return erro("Este é o único gestor ativo: não pode ser desativado.");
    if (alvo.cargo === "instrutor") {
      const aulas = s.agenda.aulas.filter((a) => a.instrutorId === id && a.status === "agendada" && a.data >= HOJE).length;
      const exames = s.agenda.exames.filter((e) => e.instrutorId === id && e.status === "marcado" && e.data >= HOJE).length;
      const viagens = s.frota.viagens.filter((v) => v.status === "planejada" && v.chegada.slice(0, 10) >= HOJE && (v.motoristaIdaId === id || v.motoristaVoltaId === id)).length;
      if (aulas + exames + viagens > 0) return erro(`Este instrutor tem ${aulas} aula(s), ${exames} exame(s) e ${viagens} viagem(ns) pela frente. Passe para outro antes de desativar.`);
    }
  }
  if (patch.nome !== undefined && patch.nome.trim().length < 2) return erro("Informe o nome.");
  if (patch.nome !== undefined) patch = { ...patch, nome: patch.nome.trim() };
  return { ok: true, state: { ...s, funcionarios: s.funcionarios.map((f) => (f.id === id ? { ...f, ...patch } : f)) } };
}

/** Foto do aluno (data URL de imagem). null remove. O ID, CPF e demais dados não mudam. */
export function definirFotoAluno(s: State, alunoId: string, foto: string | null): Resultado {
  if (!s.alunos.some((a) => a.id === alunoId)) return erro("Aluno não encontrado.");
  if (foto !== null && (!foto.startsWith("data:image/") || foto.length > 400_000)) return erro("Imagem inválida ou grande demais.");
  return { ok: true, state: { ...s, alunos: s.alunos.map((a) => { if (a.id !== alunoId) return a; const { foto: _antiga, ...resto } = a; void _antiga; return foto ? { ...resto, foto } : resto; }) } };
}

/** Anotação interna sobre o aluno (data, texto e quem anotou). Nunca é apagada. */
export function anotarAluno(s: State, alunoId: string, texto: string, porId: string, hoje: string): Resultado {
  if (!s.alunos.some((a) => a.id === alunoId)) return erro("Aluno não encontrado.");
  if (!s.funcionarios.some((f) => f.id === porId && f.ativo)) return erro("Usuário inválido.");
  const t = texto.trim();
  if (t.length < 3) return erro("Escreva a anotação.");
  if (t.length > 500) return erro("Anotação muito longa (máximo 500 letras).");
  return { ok: true, state: { ...s, alunos: s.alunos.map((a) => (a.id === alunoId ? { ...a, anotacoes: [...(a.anotacoes ?? []), { em: hoje, texto: t, porId }] } : a)) } };
}

// ---------------- Documentos do aluno (metadados; o arquivo em si fica no armazenamento de arquivos) ----------------
export const CATEGORIAS_DOC = ["Documento pessoal", "Declaração", "Contrato", "Comprovante", "Exame / laudo", "Outro"];
export const MAX_DOCUMENTOS_POR_ALUNO = 200;

export function adicionarDocumentos(
  s: State, alunoId: string,
  docs: { id: string; nome: string; tipo: string; tamanho: number; categoria: string; obs?: string }[],
  porId: string, hoje: string,
): Resultado {
  const a = s.alunos.find((x) => x.id === alunoId);
  if (!a) return erro("Aluno não encontrado.");
  if (!s.funcionarios.some((f) => f.id === porId && f.ativo)) return erro("Usuário inválido.");
  if (docs.length === 0) return erro("Nenhum arquivo para enviar.");
  if (!CATEGORIAS_DOC.includes(docs[0].categoria)) return erro("Escolha o tipo do arquivo.");
  if (docs.some((d) => !d.nome.trim() || d.tamanho <= 0)) return erro("Arquivo inválido.");
  if ((a.documentos?.length ?? 0) + docs.length > MAX_DOCUMENTOS_POR_ALUNO) return erro("Limite de arquivos por aluno atingido.");
  const novos = docs.map((d) => ({ id: d.id, nome: d.nome.trim(), tipo: d.tipo, categoria: d.categoria, tamanho: d.tamanho, em: hoje, porId, ...(d.obs ? { obs: d.obs } : {}) }));
  return { ok: true, state: { ...s, alunos: s.alunos.map((x) => (x.id === alunoId ? { ...x, documentos: [...(x.documentos ?? []), ...novos] } : x)) } };
}

/** Remove o registro do arquivo (gerente/gestor). O arquivo físico é apagado pela tela. */
export function removerDocumento(s: State, alunoId: string, docId: string, porId: string): Resultado {
  const u = s.funcionarios.find((f) => f.id === porId && f.ativo);
  if (!u || (u.cargo !== "gerente" && u.cargo !== "gestor")) return erro("Remover arquivos exige gerente/gestor.");
  const a = s.alunos.find((x) => x.id === alunoId);
  if (!a || !(a.documentos ?? []).some((d) => d.id === docId)) return erro("Arquivo não encontrado.");
  return { ok: true, state: { ...s, alunos: s.alunos.map((x) => (x.id === alunoId ? { ...x, documentos: (x.documentos ?? []).filter((d) => d.id !== docId) } : x)) } };
}

// ---------------- Tipos de bloqueio ----------------
export const tiposBloqueio = (s: State) => s.cadastro.tiposBloqueio ?? tiposBloqueioPadrao;
export function adicionarTipoBloqueio(s: State, d: { nome: string; alcance: TipoBloqueio["alcance"] }): Resultado {
  const nome = d.nome.trim().replace(/\s+/g, " ");
  if (nome.length < 2) return erro("Informe o nome do bloqueio.");
  if (nome.length > 24) return erro("Use um nome curto (até 24 letras): ele aparece dentro da grade.");
  const lista = tiposBloqueio(s);
  if (lista.some((t) => t.nome.toLowerCase() === nome.toLowerCase())) return erro("Esse tipo de bloqueio já existe.");
  const id = `TB${s.seq + 1}`;
  return { ok: true, id, state: { ...s, seq: s.seq + 1, cadastro: { ...s.cadastro, tiposBloqueio: [...lista, { id, nome, alcance: d.alcance }] } } };
}
export function removerTipoBloqueio(s: State, id: string): Resultado {
  const lista = tiposBloqueio(s);
  if (!lista.some((t) => t.id === id)) return erro("Tipo não encontrado.");
  return { ok: true, state: { ...s, cadastro: { ...s.cadastro, tiposBloqueio: lista.filter((t) => t.id !== id) } } };
}

// ---------------- Dados da empresa (logo e nome nos relatórios) ----------------
const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
export function definirEmpresa(s: State, d: { nome?: string; logo?: string | null; usuarioId: string }): Resultado {
  const f = s.funcionarios.find((x) => x.id === d.usuarioId && x.ativo);
  if (!f || !temPermissao(s, f.id, "identidade_visual")) return erro("Só o gestor, ou quem ele autorizar, altera os dados e a identidade da empresa.");
  const nome = d.nome?.trim().slice(0, 60);
  if (d.logo && !LOGO_RE.test(d.logo)) return erro("A logo precisa ser uma imagem PNG, JPG ou WebP.");
  if (d.logo && d.logo.length > 400_000) return erro("A logo ficou grande demais; use uma imagem menor.");
  const atual = s.cadastro.empresa ?? {};
  const empresa = { ...atual, ...(d.nome !== undefined ? { nome: nome || undefined } : {}), ...(d.logo === null ? { logo: undefined } : d.logo ? { logo: d.logo } : {}) };
  return { ok: true, state: { ...s, cadastro: { ...s.cadastro, empresa } } };
}
