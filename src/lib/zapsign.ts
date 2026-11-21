// Integração com o ZapSign (assinatura eletrônica). Este arquivo roda SÓ no servidor (rotas /api/zapsign/*):
// o token vem de variável de ambiente e nunca vai para o navegador.
// Documentação: https://docs.zapsign.com.br (Criar documento / Detalhar documento).

export const URL_SANDBOX = "https://sandbox.api.zapsign.com.br";
export const URL_PRODUCAO = "https://api.zapsign.com.br";
export type Ambiente = "sandbox" | "producao";

export interface ConfigZapsign { token: string; ambiente: Ambiente; base: string }
/** Lê a configuração das variáveis de ambiente. null = não configurado (o sistema segue em modo simulado). */
export function lerConfig(env: Record<string, string | undefined> = process.env): ConfigZapsign | null {
  const token = env.ZAPSIGN_API_TOKEN?.trim();
  if (!token) return null;
  // Sandbox é o padrão. Produção (valor jurídico, cobrança) só com a escolha explícita.
  const ambiente: Ambiente = env.ZAPSIGN_AMBIENTE?.trim().toLowerCase() === "producao" ? "producao" : "sandbox";
  return { token, ambiente, base: ambiente === "producao" ? URL_PRODUCAO : URL_SANDBOX };
}

// ---------------- Entrada do envio ----------------
export interface EntradaEnvio {
  nome: string; markdown: string; externalId: string;
  signatario: { nome: string; email?: string; telefone?: string };
  enviarEmail: boolean;
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const LIMITE_MARKDOWN = 100_000;

/** Confere o que o navegador mandou (nunca confiar no que vem de fora). Devolve a entrada limpa ou a mensagem de erro. */
export function validarEntradaEnvio(x: unknown): { ok: true; entrada: EntradaEnvio } | { ok: false; erro: string } {
  if (!x || typeof x !== "object") return { ok: false, erro: "Pedido inválido." };
  const o = x as Record<string, unknown>;
  const txt = (v: unknown, max: number) => (typeof v === "string" && v.trim().length > 0 && v.length <= max ? v.trim() : null);
  const nome = txt(o.nome, 255), markdown = txt(o.markdown, LIMITE_MARKDOWN), externalId = txt(o.externalId, 100);
  if (!nome) return { ok: false, erro: "Nome do documento ausente ou grande demais." };
  if (!markdown) return { ok: false, erro: "Texto do contrato ausente ou grande demais." };
  if (!externalId) return { ok: false, erro: "Identificador do contrato ausente." };
  const s = o.signatario as Record<string, unknown> | undefined;
  const snome = txt(s?.nome, 120);
  if (!snome) return { ok: false, erro: "Nome do signatário ausente." };
  const email = typeof s?.email === "string" && s.email.trim() ? s.email.trim() : undefined;
  if (email && (email.length > 200 || !EMAIL_RE.test(email))) return { ok: false, erro: "E-mail do signatário inválido." };
  const dig = typeof s?.telefone === "string" ? s.telefone.replace(/\D/g, "") : "";
  const telefone = dig.length === 13 && dig.startsWith("55") ? dig.slice(2) : dig;
  if (telefone && (telefone.length < 10 || telefone.length > 11)) return { ok: false, erro: "Telefone do signatário inválido (use DDD + número)." };
  if (!email && !telefone) return { ok: false, erro: "O aluno precisa ter e-mail ou telefone para assinar." };
  const enviarEmail = o.enviarEmail === true;
  if (enviarEmail && !email) return { ok: false, erro: "Para enviar por e-mail, o aluno precisa ter e-mail cadastrado." };
  return { ok: true, entrada: { nome, markdown, externalId, signatario: { nome: snome, ...(email ? { email } : {}), ...(telefone ? { telefone } : {}) }, enviarEmail } };
}

/** Corpo do POST /api/v1/docs/. O contrato vai como texto Markdown; assinatura na tela, em português. */
export function montarCorpoCriacao(e: EntradaEnvio) {
  return {
    name: e.nome, markdown_text: e.markdown, lang: "pt-br", external_id: e.externalId,
    disable_signer_emails: !e.enviarEmail,
    signers: [{
      name: e.signatario.nome,
      ...(e.signatario.email ? { email: e.signatario.email } : {}),
      ...(e.signatario.telefone ? { phone_country: "55", phone_number: e.signatario.telefone } : {}),
      auth_mode: "assinaturaTela",
      send_automatic_email: e.enviarEmail, send_automatic_whatsapp: false,
    }],
  };
}

// ---------------- Resposta ----------------
export type SituacaoDoc = "pendente" | "assinado" | "outro";
export interface ResumoDocumento {
  token: string; situacao: SituacaoDoc; statusOriginal: string;
  signatarios: { token: string; status: string; link?: string; assinadoEm?: string }[];
  /** Links temporários do ZapSign (expiram em 60 minutos). */
  arquivoOriginal?: string; arquivoAssinado?: string;
}
const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

/** Reduz a resposta do ZapSign ao que o sistema usa (não repassa o resto ao navegador). */
export function resumirDocumento(r: unknown): ResumoDocumento | null {
  if (!r || typeof r !== "object") return null;
  const o = r as Record<string, unknown>;
  const token = str(o.token);
  if (!token) return null;
  const statusOriginal = str(o.status) ?? "";
  const signers = Array.isArray(o.signers) ? o.signers : [];
  return {
    token, statusOriginal, situacao: statusOriginal === "signed" ? "assinado" : statusOriginal === "pending" ? "pendente" : "outro",
    signatarios: signers.flatMap((x) => {
      const t = str((x as Record<string, unknown>)?.token);
      if (!t) return [];
      const y = x as Record<string, unknown>;
      return [{ token: t, status: str(y.status) ?? "", ...(str(y.sign_url) ? { link: str(y.sign_url) } : {}), ...(str(y.signed_at) ? { assinadoEm: str(y.signed_at) } : {}) }];
    }),
    ...(str(o.original_file) ? { arquivoOriginal: str(o.original_file) } : {}), ...(str(o.signed_file) ? { arquivoAssinado: str(o.signed_file) } : {}),
  };
}

/** O token de documento do ZapSign é um UUID. Conferir o formato evita montar endereço com texto de fora. */
export const tokenValido = (t: string | null | undefined): t is string => !!t && /^[0-9a-fA-F-]{36}$/.test(t);

export type RespostaZapsign = { ok: true; documento: ResumoDocumento } | { ok: false; status: number; erro: string };

async function chamar(cfg: ConfigZapsign, caminho: string, init: { method: "GET" | "POST"; corpo?: unknown }): Promise<RespostaZapsign> {
  let resp: Response;
  try {
    resp = await fetch(`${cfg.base}${caminho}`, {
      method: init.method, cache: "no-store", signal: AbortSignal.timeout(25_000),
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      ...(init.corpo ? { body: JSON.stringify(init.corpo) } : {}),
    });
  } catch {
    return { ok: false, status: 504, erro: "Não consegui falar com o ZapSign (sem resposta). Tente de novo." };
  }
  if (resp.status === 401 || resp.status === 403) return { ok: false, status: 502, erro: "O ZapSign recusou o token. Confira ZAPSIGN_API_TOKEN (e se ele é do ambiente sandbox)." };
  if (resp.status === 404) return { ok: false, status: 404, erro: "Documento não encontrado no ZapSign." };
  let json: unknown = null;
  try { json = await resp.json(); } catch { /* resposta sem corpo */ }
  if (!resp.ok) {
    // Mostra o motivo curto que o ZapSign deu (sem repassar o corpo inteiro).
    const motivo = json && typeof json === "object" ? (str((json as Record<string, unknown>).detail) ?? str((json as Record<string, unknown>).message)) : undefined;
    return { ok: false, status: 502, erro: `O ZapSign recusou o pedido (código ${resp.status})${motivo ? `: ${motivo.slice(0, 200)}` : "."}` };
  }
  const documento = resumirDocumento(json);
  return documento ? { ok: true, documento } : { ok: false, status: 502, erro: "Resposta inesperada do ZapSign." };
}

export const criarDocumento = (cfg: ConfigZapsign, e: EntradaEnvio) => chamar(cfg, "/api/v1/docs/", { method: "POST", corpo: montarCorpoCriacao(e) });
export const detalharDocumento = (cfg: ConfigZapsign, token: string) => chamar(cfg, `/api/v1/docs/${token}/`, { method: "GET" });
