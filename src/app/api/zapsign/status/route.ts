import { connection } from "next/server";
import { detalharDocumento, lerConfig, tokenValido } from "../../../../lib/zapsign";

const erro = (status: number, msg: string) => Response.json({ ok: false, erro: msg }, { status, headers: { "Cache-Control": "no-store" } });

/** Consulta no ZapSign como está a assinatura de um documento (e traz o link do arquivo assinado, que dura 60 minutos). */
export async function GET(req: Request) {
  await connection();
  const cfg = lerConfig();
  if (!cfg) return erro(503, "O ZapSign não está configurado neste servidor (falta ZAPSIGN_API_TOKEN).");
  const token = new URL(req.url).searchParams.get("token");
  if (!tokenValido(token)) return erro(400, "Código do documento inválido.");
  const r = await detalharDocumento(cfg, token);
  if (!r.ok) return erro(r.status, r.erro);
  const d = r.documento;
  return Response.json({
    ok: true, ambiente: cfg.ambiente, situacao: d.situacao, statusOriginal: d.statusOriginal,
    signatarios: d.signatarios.map((s) => ({ status: s.status, assinadoEm: s.assinadoEm ?? null })),
    arquivoAssinado: d.arquivoAssinado ?? null, arquivoOriginal: d.arquivoOriginal ?? null,
  }, { headers: { "Cache-Control": "no-store" } });
}
