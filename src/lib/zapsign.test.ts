import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as configGET } from "../app/api/zapsign/config/route";
import { POST as enviarPOST } from "../app/api/zapsign/enviar/route";
import { GET as statusGET } from "../app/api/zapsign/status/route";
import { LIMITE_MARKDOWN, URL_PRODUCAO, URL_SANDBOX, lerConfig, montarCorpoCriacao, resumirDocumento, tokenValido, validarEntradaEnvio } from "./zapsign";

vi.mock("next/server", () => ({ connection: async () => undefined }));

const TOKEN_SECRETO = "tok-secreto-0123456789";
const DOC = "11111111-2222-3333-4444-555555555555";
const base = { nome: "Contrato CT1 - Ana", markdown: "# Contrato", externalId: "CT1", signatario: { nome: "Ana Teste", email: "ana@exemplo.test", telefone: "(38) 99999-1111" }, enviarEmail: false };
const post = (body: unknown, headers: Record<string, string> = { "content-type": "application/json" }) => new Request("http://x/api/zapsign/enviar", { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
const okZap = { token: DOC, status: "pending", name: "n", signers: [{ token: "sig-1", sign_url: "https://app.zapsign.co/verificar/sig-1", status: "new" }] };

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("zapsign: configuração e validação", () => {
  it("sem token = não configurado; com token é sandbox por padrão; produção só se pedida", () => {
    expect(lerConfig({})).toBeNull();
    expect(lerConfig({ ZAPSIGN_API_TOKEN: "  " })).toBeNull();
    expect(lerConfig({ ZAPSIGN_API_TOKEN: "t" })).toMatchObject({ ambiente: "sandbox", base: URL_SANDBOX });
    expect(lerConfig({ ZAPSIGN_API_TOKEN: "t", ZAPSIGN_AMBIENTE: "qualquer" })?.ambiente).toBe("sandbox");
    expect(lerConfig({ ZAPSIGN_API_TOKEN: "t", ZAPSIGN_AMBIENTE: "PRODUCAO" })).toMatchObject({ ambiente: "producao", base: URL_PRODUCAO });
  });
  it("valida o que vem do navegador", () => {
    expect(validarEntradaEnvio(base)).toMatchObject({ ok: true });
    const erro = (p: object) => { const r = validarEntradaEnvio({ ...base, ...p }); return r.ok ? "" : r.erro; };
    expect(validarEntradaEnvio(null)).toMatchObject({ ok: false });
    expect(erro({ nome: "x".repeat(256) })).toMatch(/Nome do documento/);
    expect(erro({ markdown: "x".repeat(LIMITE_MARKDOWN + 1) })).toMatch(/grande demais/);
    expect(erro({ externalId: "" })).toMatch(/Identificador/);
    expect(erro({ signatario: { nome: "A", email: "sem-arroba" } })).toMatch(/E-mail/);
    expect(erro({ signatario: { nome: "A", telefone: "123" } })).toMatch(/Telefone/);
    expect(erro({ signatario: { nome: "A" } })).toMatch(/e-mail ou telefone/);
    expect(erro({ signatario: { nome: "A", telefone: "38999991111" }, enviarEmail: true })).toMatch(/precisa ter e-mail/);
  });
  it("monta o corpo do ZapSign: texto Markdown, assinatura na tela, DDI 55, e-mail só se pedido", () => {
    const v = validarEntradaEnvio(base);
    if (!v.ok) throw new Error(v.erro);
    const c = montarCorpoCriacao(v.entrada);
    expect(c).toMatchObject({ name: "Contrato CT1 - Ana", markdown_text: "# Contrato", lang: "pt-br", external_id: "CT1", disable_signer_emails: true });
    expect(c.signers[0]).toMatchObject({ name: "Ana Teste", email: "ana@exemplo.test", phone_country: "55", phone_number: "38999991111", auth_mode: "assinaturaTela", send_automatic_email: false, send_automatic_whatsapp: false });
    const com = validarEntradaEnvio({ ...base, enviarEmail: true });
    if (!com.ok) throw new Error(com.erro);
    expect(montarCorpoCriacao(com.entrada)).toMatchObject({ disable_signer_emails: false, signers: [{ send_automatic_email: true }] });
  });
  it("resume a resposta e confere o formato do código do documento", () => {
    expect(resumirDocumento(okZap)).toMatchObject({ token: DOC, situacao: "pendente", signatarios: [{ token: "sig-1", link: "https://app.zapsign.co/verificar/sig-1" }] });
    expect(resumirDocumento({ ...okZap, status: "signed", signed_file: "https://f/x.pdf" })).toMatchObject({ situacao: "assinado", arquivoAssinado: "https://f/x.pdf" });
    expect(resumirDocumento({ status: "pending" })).toBeNull();
    expect(tokenValido(DOC)).toBe(true);
    expect(tokenValido("../../etc/passwd")).toBe(false);
    expect(tokenValido(null)).toBe(false);
  });
});

describe("zapsign: rotas do servidor", () => {
  it("config diz se está ligado, sem nunca devolver o token", async () => {
    vi.stubEnv("ZAPSIGN_API_TOKEN", "");
    expect(await (await configGET()).json()).toEqual({ configurado: false, ambiente: null });
    vi.stubEnv("ZAPSIGN_API_TOKEN", TOKEN_SECRETO);
    const txt = await (await configGET()).text();
    expect(JSON.parse(txt)).toEqual({ configurado: true, ambiente: "sandbox" });
    expect(txt).not.toContain(TOKEN_SECRETO);
  });
  it("enviar sem token responde 503 e não chama o ZapSign", async () => {
    vi.stubEnv("ZAPSIGN_API_TOKEN", "");
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    const r = await enviarPOST(post(base));
    expect(r.status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });
  it("enviar: recusa pedido ruim e, no pedido bom, fala com o sandbox com o token no cabeçalho (nunca no corpo nem na resposta)", async () => {
    vi.stubEnv("ZAPSIGN_API_TOKEN", TOKEN_SECRETO);
    expect((await enviarPOST(post(base, { "content-type": "text/plain" }))).status).toBe(415);
    expect((await enviarPOST(post("{ruim"))).status).toBe(400);
    expect((await enviarPOST(post({ ...base, signatario: { nome: "A", email: "x" } }))).status).toBe(400);
    const f = vi.fn(async () => new Response(JSON.stringify(okZap), { status: 200 })); vi.stubGlobal("fetch", f);
    const r = await enviarPOST(post(base));
    const txt = await r.text();
    expect(r.status).toBe(200);
    expect(JSON.parse(txt)).toEqual({ ok: true, ambiente: "sandbox", docToken: DOC, situacao: "pendente", signerToken: "sig-1", signUrl: "https://app.zapsign.co/verificar/sig-1", emailEnviado: false });
    expect(txt).not.toContain(TOKEN_SECRETO);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://sandbox.api.zapsign.com.br/api/v1/docs/");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN_SECRETO}`);
    expect(String(init.body)).not.toContain(TOKEN_SECRETO);
    expect(JSON.parse(String(init.body)).markdown_text).toBe("# Contrato");
  });
  it("traduz os erros do ZapSign em mensagens úteis, sem vazar o token", async () => {
    vi.stubEnv("ZAPSIGN_API_TOKEN", TOKEN_SECRETO);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    const a = await (await enviarPOST(post(base))).json();
    expect(a.erro).toMatch(/recusou o token/);
    expect(JSON.stringify(a)).not.toContain(TOKEN_SECRETO);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ detail: "limite de documentos" }), { status: 400 })));
    expect((await (await enviarPOST(post(base))).json()).erro).toMatch(/código 400.*limite de documentos/);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("rede"); }));
    expect((await enviarPOST(post(base))).status).toBe(504);
  });
  it("status: só aceita código no formato certo, consulta o documento e devolve o essencial", async () => {
    vi.stubEnv("ZAPSIGN_API_TOKEN", TOKEN_SECRETO);
    const f = vi.fn(async () => new Response(JSON.stringify({ ...okZap, status: "signed", signed_file: "https://f/x.pdf", signers: [{ token: "sig-1", status: "signed", signed_at: "2026-11-21T10:00:00Z" }] }), { status: 200 })); vi.stubGlobal("fetch", f);
    expect((await statusGET(new Request("http://x/api/zapsign/status?token=../x"))).status).toBe(400);
    expect(f).not.toHaveBeenCalled();
    const r = await statusGET(new Request(`http://x/api/zapsign/status?token=${DOC}`));
    expect(await r.json()).toMatchObject({ ok: true, situacao: "assinado", arquivoAssinado: "https://f/x.pdf", signatarios: [{ status: "signed", assinadoEm: "2026-11-21T10:00:00Z" }] });
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe(`https://sandbox.api.zapsign.com.br/api/v1/docs/${DOC}/`);
  });
});
