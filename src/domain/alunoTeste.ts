// Aluno inventado para testar o sistema sem digitar um cadastro inteiro. Ferramenta do protótipo: tirar antes do uso real.
import { formatCpf } from "../lib/money";
import type { State } from "./types";

const NOMES = ["Ana", "Bruno", "Carla", "Diego", "Elisa", "Fábio", "Gabriela", "Heitor", "Isabela", "João", "Larissa", "Marcos", "Natália", "Otávio", "Paula", "Rafael"];
const SOBRENOMES = ["Almeida", "Barbosa", "Cardoso", "Duarte", "Esteves", "Fonseca", "Guimarães", "Lacerda", "Moreira", "Nogueira", "Pacheco", "Queiroz", "Resende", "Siqueira", "Teixeira", "Vasconcelos"];

const digito = (d: number[]) => { const r = (d.reduce((a, x, i) => a + x * (d.length + 1 - i), 0) * 10) % 11; return r === 10 ? 0 : r; };
function cpfDe(n: number): string {
  const d = String(100000000 + (n % 899999999)).split("").map(Number);
  d.push(digito(d)); d.push(digito(d));
  return d.join("");
}

/** A mesma semente gera a mesma pessoa; o CPF nunca repete um que já está cadastrado. */
export function alunoDeTeste(s: State, semente: number) {
  let n = Math.abs(Math.floor(semente));
  const usados = new Set(s.alunos.map((a) => a.cpf.replace(/\D/g, "")));
  let cpf = cpfDe(n);
  while (usados.has(cpf) || /^(\d)\1{10}$/.test(cpf)) cpf = cpfDe(++n * 7919);
  const sobrenome = SOBRENOMES[Math.floor(n / NOMES.length) % SOBRENOMES.length];
  const nome = `Teste ${NOMES[n % NOMES.length]} ${sobrenome}`;
  const final = String(n % 10000).padStart(4, "0");
  return {
    nome, cpf: formatCpf(cpf), nascimento: `${1980 + (n % 25)}-0${1 + (n % 9)}-1${n % 9}`, telefone: `(38) 99900-${final}`, email: `teste${final}@exemplo.test`,
    nomeMae: `Maria ${sobrenome}`, naturalEstado: "MG", naturalCidade: "Patos de Minas",
    cep: "38700000", rua: "Rua de Teste", numero: String(1 + (n % 900)), bairro: "Centro", cidade: "Patos de Minas", uf: "MG",
  };
}
