import { criarDocumento, lerConfig, validarEntradaEnvio } from "../../../../lib/zapsign";

const erro = (status: number, msg: string, extra: Record<string, unknown> = {}) => Response.json({ ok: false, erro: msg, ...extra }, { status, headers: { "Cache-Control": "no-store" } });

/** Cria o documento no ZapSign e devolve o link de assinatura. O token fica só aqui no servidor. */
export async function POST(req: Request) {
  const cfg = lerConfig();
  if (!cfg) return erro(503, "O ZapSign não está configurado neste servidor (falta ZAPSIGN_API_TOKEN).", { configurado: false });
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return erro(415, "Envie os dados em JSON.");
  if (Number(req.headers.get("content-length") ?? 0) > 400_000) return erro(413, "Pedido grande demais.");
  let corpo: unknown;
  try { corpo = await req.json(); } catch { return erro(400, "JSON inválido."); }
  const v = validarEntradaEnvio(corpo);
  if (!v.ok) return erro(400, v.erro);
  const r = await criarDocumento(cfg, v.entrada);
  if (!r.ok) return erro(r.status, r.erro);
  const sig = r.documento.signatarios[0];
  return Response.json({
    ok: true, ambiente: cfg.ambiente, docToken: r.documento.token, situacao: r.documento.situacao,
    signerToken: sig?.token ?? null, signUrl: sig?.link ?? null, emailEnviado: v.entrada.enviarEmail,
  }, { headers: { "Cache-Control": "no-store" } });
}
