// BASE INICIAL REAL DO SISTEMA (usada quando não há nada salvo no navegador).
// Cidades, funcionários e locais de prova abaixo vieram do que o dono informou. Os 5 alunos são FICTÍCIOS (CPFs inventados).
// Nomes "Atendente" e dos instrutores são provisórios: troque em Cadastros → Funcionários.
import { catalogoPadrao, regrasPadrao } from "./padroes";
import { garantirCaixas } from "./cadastro";
import { HOJE } from "./relogio";
import { addDays, toInput } from "../lib/money";
import { finalizarMatricula, novoRascunho, totais, type Rascunho } from "./wizard";
import type { Funcionario, LocalProva, Resultado, State } from "./types";

const JP = "João Pinheiro", LOW = "Luizlândia do Oeste", SGA = "São Gonçalo do Abaeté", VM = "Varjão de Minas", PM = "Patos de Minas", PAR = "Paracatu";
const un = (c: string) => `Unidade ${c}`;

const funcionarios: Funcionario[] = [
  { id: "F1", nome: "Agnaldo Galvao", cargo: "gestor", unidade: un(JP), ativo: true },
  { id: "F2", nome: "Yalis Petherson", cargo: "gerente", unidade: un(JP), ativo: true },
  { id: "F3", nome: "Atendente", cargo: "atendente", unidade: un(JP), ativo: true },
  { id: "F4", nome: "Neuri Moura", cargo: "instrutor", unidade: un(JP), ativo: true, cidades: [JP] },
  { id: "F5", nome: "Leonardo Nunes", cargo: "instrutor", unidade: un(JP), ativo: true, cidades: [JP] },
  { id: "F6", nome: "Ozeias", cargo: "instrutor", unidade: un(LOW), ativo: true, cidades: [LOW] },
  { id: "F7", nome: "Edmar", cargo: "instrutor", unidade: un(SGA), ativo: true, cidades: [SGA] },
  { id: "F8", nome: "Wilhan", cargo: "instrutor", unidade: un(VM), ativo: true, cidades: [VM] },
  { id: "F9", nome: "Jedson", cargo: "instrutor", unidade: un(VM), ativo: true, cidades: [VM] },
];

let n = 0;
const L = (tipo: LocalProva["tipo"], nome: string, cidade: string): LocalProva => ({ id: `LP${++n}`, tipo, nome, cidade });
const locais: LocalProva[] = [
  L("teorica", "UAI Paracatu", PAR), L("teorica", "UAI Patos de Minas", PM),
  L("pratica", "Ipanema", PM), L("pratica", "Céu Azul", PM), L("pratica", "Nsa Fátima", PM), L("pratica", "Motopista Brasil", PM), L("pratica", "Motopista 2000", PM),
  L("pratica", "Polo Esportivo", JP), L("pratica", "Motopista", JP), L("pratica", "Prado", JP), L("pratica", "Maia", JP),
];

const base: State = {
  seq: 1000,
  funcionarios,
  catalogo: catalogoPadrao,
  leads: [], orcamentos: [], alunos: [], matriculas: [], vendas: [],
  agenda: { aulas: [], exames: [], bloqueios: [] },
  preferencias: { veiculosExibidos: {} },
  prelista: [], pendencias: [],
  config: regrasPadrao,
  cadastro: {
    cidades: [JP, LOW, SGA, VM].map((nome) => ({ nome, unidade: true })).concat([PM, PAR].map((nome) => ({ nome, unidade: false }))),
    distancias: {}, // preencher em Cadastros → Cidades e distâncias (ainda não informadas)
    locais, velocidadeMediaKmH: 60,
  },
  // Veículos: nenhum cadastrado ainda. Cadastre em "Frota e viagens".
  frota: { veiculos: [], grades: [], vinculos: [], viagens: [], kms: [] },
  fin: {
    contas: [
      { id: "CX1", nome: "Caixa — Atendente (João Pinheiro)", tipo: "caixa", donoId: "F3", unidade: un(JP), saldoInicialCents: 0 },
      { id: "COFRE", nome: "Cofre", tipo: "cofre", saldoInicialCents: 0 },
      { id: "BCO1", nome: "Banco — conta principal", tipo: "banco", saldoInicialCents: 0 },
    ],
    recebiveis: [], movimentos: [], repasses: [], contasPagar: [], fechamentos: [], contratos: [], creditos: [],
  },
};

const clientes: { nome: string; cpf: string; nasc: string; tel: string; rua: string; bairro: string; cidade: string; cat: string; pacote: string; unidade: string; mae: string; email: string }[] = [
  { nome: "Maria Eduarda Silva", cpf: "12345678143", nasc: "2004-03-12", tel: "(38) 99900-0001", rua: "Rua das Flores", bairro: "Centro", cidade: JP, cat: "B", pacote: "P1", unidade: un(JP), mae: "Mãe de Maria (fictícia)", email: "maria@exemplo.test" },
  { nome: "João Victor Santos", cpf: "23456789173", nasc: "2002-07-25", tel: "(38) 99900-0002", rua: "Av. Brasil", bairro: "Jardim", cidade: JP, cat: "A", pacote: "P3", unidade: un(JP), mae: "Mãe de João (fictícia)", email: "joao@exemplo.test" },
  { nome: "Ana Clara Oliveira", cpf: "34567891228", nasc: "1999-11-02", tel: "(38) 99900-0003", rua: "Rua Sete", bairro: "Centro", cidade: LOW, cat: "B", pacote: "P1", unidade: un(LOW), mae: "Mãe de Ana (fictícia)", email: "ana@exemplo.test" },
  { nome: "Pedro Henrique Lima", cpf: "45678912364", nasc: "2001-01-30", tel: "(38) 99900-0004", rua: "Rua da Igreja", bairro: "Centro", cidade: SGA, cat: "AB", pacote: "P2", unidade: un(SGA), mae: "Mãe de Pedro (fictícia)", email: "pedro@exemplo.test" },
  { nome: "Luiza Fernanda Costa", cpf: "56789123482", nasc: "2005-09-18", tel: "(38) 99900-0005", rua: "Rua Principal", bairro: "São José", cidade: VM, cat: "B", pacote: "P1", unidade: un(VM), mae: "Mãe de Luiza (fictícia)", email: "luiza@exemplo.test" },
];

function montar(b: State): State {
  let s = b;
  for (const c of clientes) {
    const r: Rascunho = {
      ...novoRascunho(), unidade: c.unidade, nome: c.nome, cpf: c.cpf, nascimento: c.nasc, telefone: c.tel,
      cep: "38770000", rua: c.rua, numero: "100", bairro: c.bairro, cidade: c.cidade, uf: "MG", categoria: c.cat, nomeMae: c.mae, email: c.email, naturalEstado: "MG", naturalCidade: c.cidade,
      itens: [{ itemId: c.pacote, qtd: 1 }, { itemId: "T1", qtd: 1 }],
      temEntrada: "sim", entrada: "300,00", entradaForma: "pix",
    };
    // restante em 6 promissórias (base de demonstração)
    r.restante = [{ id: 1, forma: "promissoria", valor: toInput(totais(s, r).total - 30000), parcelas: "6", venc: addDays(HOJE, 30) }];
    const x: Resultado = finalizarMatricula(s, r, HOJE);
    if (x.ok) s = x.state;
  }
  return s;
}

export const seedInicial: State = garantirCaixas(montar(base));
