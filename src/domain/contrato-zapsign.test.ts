import { describe, expect, it } from "vitest";
import { textoContrato } from "./contratoTexto";
import { confirmarAssinaturaZapsign, enviarParaAssinatura, registrarAssinatura, registrarEnvioZapsign } from "./finance";
import { seed } from "./seed";
import type { Resultado, State } from "./types";

const must = (r: Resultado): State => { if (!r.ok) throw new Error(r.erro); return r.state; };
const falha = (r: Resultado) => (r.ok ? "" : r.erro);
// Os dados de exemplo não têm contrato em rascunho: volta o primeiro a rascunho.
const S: State = { ...seed, fin: { ...seed.fin, contratos: seed.fin.contratos.map((c, i) => (i === 0 ? { ...c, assinatura: "rascunho" as const, zapsign: undefined } : c)) } };
const rascunho = S.fin.contratos[0];
const dados = { docToken: "11111111-2222-3333-4444-555555555555", signUrl: "https://app.zapsign.co/verificar/abc", ambiente: "sandbox" as const, emailEnviado: false };

describe("texto do contrato", () => {
  it("usa só dados do sistema: partes, objeto, valores, pagamento e vigência", () => {
    const t = textoContrato(S, rascunho.id)!;
    const aluno = S.alunos.find((a) => a.id === rascunho.alunoId)!;
    expect(t.nome).toContain(rascunho.id);
    expect(t.markdown).toContain(`**Contrato nº ${rascunho.id}**`);
    expect(t.markdown).toContain(aluno.nome);
    expect(t.markdown).toMatch(/## 3\. Valor e forma de pagamento/);
    expect(t.markdown).toMatch(/## 4\. Vigência/);
    expect(t.markdown).toContain("sem revisão jurídica");
    expect(t.signatario.nome).toBe(aluno.nome);
    expect(textoContrato(S, "NAO-EXISTE")).toBeNull();
  });
  it("tira marcas de Markdown de nomes digitados (não quebram nem enganam o documento)", () => {
    const aluno = S.alunos.find((a) => a.id === rascunho.alunoId)!;
    const s = { ...S, alunos: S.alunos.map((a) => a.id === aluno.id ? { ...a, nome: "Ana **Falsa**\n# Cláusula" } : a) };
    const t = textoContrato(s, rascunho.id)!;
    expect(t.markdown).not.toContain("**Falsa**");
    expect(t.markdown).not.toMatch(/\n# Cláusula/);
    expect(t.signatario.nome).toBe("Ana Falsa Cláusula");
  });
  it("mostra cada parte do pagamento combinado", () => {
    const venda = S.vendas.find((v) => S.matriculas.find((m) => m.id === rascunho.matriculaId)?.vendaId === v.id)!;
    const s: State = { ...S, vendas: S.vendas.map((v) => v.id === venda.id ? { ...v, pagamento: { entradaCents: 50000, entradaForma: "pix", parcelas: 5, restanteForma: "boleto", linhas: [
      { forma: "pix", valorCents: 50000, parcelas: 1, vencimento: "2026-11-21", entrada: true }, { forma: "boleto", valorCents: 100000, parcelas: 2, vencimento: "2026-12-21" }] } } : v) };
    const m = textoContrato(s, rascunho.id)!.markdown;
    expect(m).toMatch(/Entrada: R\$.*500,00.*\(Pix\), em 21\/11\/2026/);
    expect(m).toMatch(/2x de cerca de .*500,00.*\(Boleto\).*1ª parcela em 21\/12\/2026/);
  });
});

describe("contrato no ZapSign de verdade", () => {
  it("registra o envio real guardando código e link; não deixa enviar duas vezes", () => {
    const s = must(registrarEnvioZapsign(S, rascunho.id, dados));
    const c = s.fin.contratos.find((x) => x.id === rascunho.id)!;
    expect(c).toMatchObject({ assinatura: "enviado", zapsign: { docId: dados.docToken, link: dados.signUrl, real: true, ambiente: "sandbox" } });
    expect(falha(registrarEnvioZapsign(s, rascunho.id, dados))).toMatch(/já foi enviado/);
    expect(falha(registrarEnvioZapsign(S, "NAO", dados))).toMatch(/não encontrado/);
    expect(falha(registrarEnvioZapsign(S, rascunho.id, { ...dados, docToken: " " }))).toMatch(/código do documento/);
  });
  it("assinatura real só vale quando o ZapSign diz que assinou; o botão manual não serve para contrato real", () => {
    const s = must(registrarEnvioZapsign(S, rascunho.id, dados));
    expect(falha(registrarAssinatura(s, rascunho.id))).toMatch(/ZapSign de verdade/);
    expect(falha(confirmarAssinaturaZapsign(s, rascunho.id, { situacao: "pendente", em: "2026-11-21 10:00" }))).toMatch(/ainda não registrou/);
    const ok = must(confirmarAssinaturaZapsign(s, rascunho.id, { situacao: "assinado", em: "2026-11-21 10:00" }));
    expect(ok.fin.contratos.find((x) => x.id === rascunho.id)).toMatchObject({ assinatura: "assinado", zapsign: { confirmadoEm: "2026-11-21 10:00", real: true } });
    expect(confirmarAssinaturaZapsign(ok, rascunho.id, { situacao: "pendente", em: "x" }).ok).toBe(true); // já assinado: nada muda
  });
  it("contrato simulado continua como antes e não pode ser confirmado como se fosse do ZapSign", () => {
    const s = must(enviarParaAssinatura(S, rascunho.id));
    expect(falha(confirmarAssinaturaZapsign(s, rascunho.id, { situacao: "assinado", em: "x" }))).toMatch(/não foi enviado ao ZapSign/);
    expect(must(registrarAssinatura(s, rascunho.id)).fin.contratos.find((x) => x.id === rascunho.id)!.assinatura).toBe("assinado");
  });
});
