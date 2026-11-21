import { connection } from "next/server";
import { lerConfig } from "../../../../lib/zapsign";

/** Diz ao navegador se o ZapSign está ligado (só isso: nunca devolve o token). */
export async function GET() {
  await connection(); // lê a variável de ambiente a cada pedido, não no build
  const cfg = lerConfig();
  return Response.json({ configurado: !!cfg, ambiente: cfg?.ambiente ?? null }, { headers: { "Cache-Control": "no-store" } });
}
