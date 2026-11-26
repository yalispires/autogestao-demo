// Texto do contrato (Markdown) que vai para a assinatura. Só usa dados que o sistema já tem: nada de cláusula inventada.
// As cláusulas jurídicas (cancelamento, remarcação, prazos) ainda dependem de decisão e revisão da empresa.
import { itemDaLinha } from "./linhas";
import { brl, formatCpf } from "../lib/money";
import type { FormaPagamento, State } from "./types";

const NOME_FORMA: Record<FormaPagamento, string> = { dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão", boleto: "Boleto", promissoria: "Promissória" };
const dma = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
/** Tira marcas que o Markdown interpretaria como formatação (nomes e textos digitados por pessoas). */
const limpa = (t: string) => t.replace(/[*_`#>\[\]\\|]/g, "").replace(/\s+/g, " ").trim();

export interface TextoContrato { nome: string; markdown: string; signatario: { nome: string; email?: string; telefone?: string } }

export function textoContrato(s: State, contratoId: string): TextoContrato | null {
  const c = s.fin.contratos.find((x) => x.id === contratoId);
  const aluno = s.alunos.find((a) => a.id === c?.alunoId);
  if (!c || !aluno) return null;
  const mat = s.matriculas.find((m) => m.id === c.matriculaId);
  const venda = s.vendas.find((v) => v.id === mat?.vendaId);
  const empresa = limpa(s.cadastro.empresa?.nome ?? "") || "Centro de Formação de Condutores";
  const e = aluno.endereco;

  const itens = (venda?.itens ?? []).map((l) => `- ${l.qtd}x ${limpa(itemDaLinha(s, l)?.nome ?? l.itemId)}`);
  const pag = venda?.pagamento;
  const formas: string[] = pag?.linhas?.length
    ? pag.linhas.map((l) => l.entrada ? `- Entrada: ${brl(l.valorCents)} (${NOME_FORMA[l.forma]}), em ${dma(l.vencimento)}`
      : l.parcelas > 1 ? `- ${l.parcelas}x de cerca de ${brl(Math.floor(l.valorCents / l.parcelas))} (${NOME_FORMA[l.forma]}), total ${brl(l.valorCents)}, 1ª parcela em ${dma(l.vencimento)}`
      : `- ${brl(l.valorCents)} (${NOME_FORMA[l.forma]}), em ${dma(l.vencimento)}`)
    : pag ? [`- Entrada de ${brl(pag.entradaCents)} (${NOME_FORMA[pag.entradaForma]})${pag.parcelas ? ` e o restante em ${pag.parcelas}x (${NOME_FORMA[pag.restanteForma]})` : ""}`] : [];

  const linhas = [
    "# CONTRATO DE PRESTAÇÃO DE SERVIÇOS",
    "",
    `**Contrato nº ${c.id}** · emitido em ${dma(c.inicio)}`,
    "",
    "## 1. Partes",
    `**CONTRATADA:** ${empresa}.`,
    "",
    `**CONTRATANTE:** ${limpa(aluno.nome)}, CPF ${formatCpf(aluno.cpf)}${aluno.nascimento ? `, nascido(a) em ${dma(aluno.nascimento)}` : ""}, telefone ${limpa(aluno.telefone)}${aluno.email ? `, e-mail ${limpa(aluno.email)}` : ""}${e ? `, residente em ${limpa(e.rua)}, ${limpa(e.numero)}${e.complemento ? ` (${limpa(e.complemento)})` : ""}, ${limpa(e.bairro)}, ${limpa(e.cidade)}/${limpa(e.uf)}, CEP ${limpa(e.cep)}` : ""}.`,
    "",
    "## 2. Objeto",
    `Prestação dos serviços do pacote **${limpa(c.pacote)}**${mat ? ` (categoria ${limpa(mat.categoria)}, ${limpa(mat.tipoProcesso)})` : ""}, conforme itens abaixo:`,
    "",
    ...(itens.length ? itens : ["- Conforme proposta aceita pelo contratante."]),
    "",
    "## 3. Valor e forma de pagamento",
    ...(venda ? [`Valor dos serviços: **${brl(venda.comercialCents)}**.`, "", `Taxas estaduais (repassadas ao órgão de trânsito): **${brl(venda.taxasCents)}**.`, "", `Total: **${brl(venda.comercialCents + venda.taxasCents)}**.`, ""] : []),
    ...(formas.length ? ["Forma de pagamento combinada:", "", ...formas, ""] : []),
    "## 4. Vigência",
    `De ${dma(c.inicio)} até ${dma(c.fim)}.`,
    "",
    "## 5. Demais condições",
    "As demais condições (cancelamento, remarcação de aulas e prazos) seguem o regulamento da contratada.",
    "",
    "---",
    "*Documento gerado pelo sistema AutoGestão. Modelo simples, sem revisão jurídica: o texto das cláusulas precisa ser validado pela empresa antes de uso real.*",
  ];
  return {
    nome: `Contrato ${c.id} - ${limpa(aluno.nome)}`.slice(0, 255),
    markdown: linhas.join("\n"),
    signatario: { nome: limpa(aluno.nome), ...(aluno.email ? { email: aluno.email.trim() } : {}), ...(aluno.telefone ? { telefone: aluno.telefone } : {}) },
  };
}
