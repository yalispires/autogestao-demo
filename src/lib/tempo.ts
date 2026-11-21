// Datas "AAAA-MM-DD" e horas "HH:MM" tratadas sem fuso (tudo como minutos corridos), para comparar e somar com segurança.
export const ts = (data: string, hora: string) =>
  Date.UTC(+data.slice(0, 4), +data.slice(5, 7) - 1, +data.slice(8, 10), +hora.slice(0, 2), +hora.slice(3, 5)) / 60000;

export function addMin(data: string, hora: string, min: number): { data: string; hora: string } {
  const d = new Date((ts(data, hora) + min) * 60000);
  const p = (n: number) => String(n).padStart(2, "0");
  return { data: `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`, hora: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}` };
}
export const minDoDia = (hhmm: string) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3, 5);
export const hhmmDe = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
/** "AAAA-MM-DD HH:MM" -> partes */
export const partes = (s: string) => ({ data: s.slice(0, 10), hora: s.slice(11, 16) });
/** Timestamp (minutos) de um texto "AAAA-MM-DD HH:MM". */
export const tsDe = (s: string) => ts(s.slice(0, 10), s.slice(11, 16));
export const diaSemana = (data: string) => new Date(`${data}T12:00:00Z`).getUTCDay(); // 0 = domingo
