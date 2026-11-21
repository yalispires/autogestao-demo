// Relógio do sistema. No uso real é a data de hoje do computador; nos testes é fixo (15/11/2026),
// porque os dados de exemplo dos testes têm datas fixas. (Na produção virá do servidor — Fase 7.)
const pad = (n: number) => String(n).padStart(2, "0");
function hojeLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const HOJE: string = process.env.NODE_ENV === "test" ? "2026-11-15" : hojeLocal();
/** "AAAA-MM-DD HH:MM" de agora (nos testes: 08:00 do dia fixo). */
export function agoraTexto(): string {
  if (process.env.NODE_ENV === "test") return `${HOJE} 08:00`;
  const d = new Date();
  return `${HOJE} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
