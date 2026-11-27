// Identidade visual por empresa. A partir de duas cores (primária e secundária) o sistema gera todas as variações
// usadas nas telas, e escurece o que for preciso para o texto continuar legível (WCAG 2.2 AA).
// As cores de situação (verde, vermelho, âmbar) não passam por aqui: nenhuma empresa muda o significado delas.
import { temPermissao } from "./permissoes";
import type { IdentidadeVisual, Resultado, State } from "./types";

export const ID_EMPRESA_PADRAO = "empresa-1";
export const CORES_PADRAO = { primaria: "#F97316", secundaria: "#16324F" } as const;

export const PASSOS_TOM = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type Tom = (typeof PASSOS_TOM)[number];
export type Escala = Record<Tom, string>;

/** O laranja do AutoGestão, usado quando a empresa não escolheu cores. */
export const ESCALA_MARCA_PADRAO: Escala = { 50: "#fff7ed", 100: "#fff1e6", 200: "#fed7aa", 300: "#fdba74", 400: "#fb923c", 500: "#f97316", 600: "#ea580c", 700: "#c2410c", 800: "#9a3412", 900: "#7c2d12", 950: "#431407" };
/** O azul-marinho institucional do AutoGestão. */
export const ESCALA_APOIO_PADRAO: Escala = { 50: "#f1f5f9", 100: "#e3eaf2", 200: "#c5d3e3", 300: "#98aec9", 400: "#6585a8", 500: "#46668a", 600: "#33516f", 700: "#24425f", 800: "#16324f", 900: "#102a44", 950: "#0a1b2e" };

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
/** "#abc" ou "aabbcc" viram "#AABBCC"; texto que não é cor vira null. */
export function normalizarHex(txt: string): string | null {
  const m = HEX.exec(txt.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return `#${h.toUpperCase()}`;
}

type RGB = [number, number, number];
export const paraRgb = (hex: string): RGB => { const h = (normalizarHex(hex) ?? "#000000").slice(1); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB; };
const paraHex = (c: RGB) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
const misturar = (a: string, b: string, pesoB: number) => { const x = paraRgb(a), y = paraRgb(b); return paraHex([0, 1, 2].map((i) => x[i] * (1 - pesoB) + y[i] * pesoB) as RGB); };

const luz = (hex: string) => { const [r, g, b] = paraRgb(hex).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export function contraste(a: string, b: string): number {
  const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
/** Escurece (misturando com preto) até o contraste contra `fundo` chegar ao mínimo. */
export function escurecerAte(cor: string, fundo: string, minimo: number): string {
  let c = cor;
  for (let i = 1; i <= 100 && contraste(c, fundo) < minimo; i++) c = misturar(cor, "#000000", i / 100);
  return c;
}

/**
 * Onze tons a partir da cor primária. Regras de legibilidade:
 * 600 (ícones, gráficos e anéis de foco) com 3:1 no branco; 700 (botões com texto branco e textos coloridos) com 4,5:1
 * no branco e no fundo suave; 800 e 900 cada vez mais escuros.
 */
export function escalaPrimaria(primaria: string): Escala {
  const base = normalizarHex(primaria) ?? CORES_PADRAO.primaria;
  if (base === CORES_PADRAO.primaria) return ESCALA_MARCA_PADRAO;
  const claro = (p: number) => misturar(base, "#ffffff", p);
  const escuro = (p: number) => misturar(base, "#000000", p);
  const t100 = claro(0.89);
  const t600 = escurecerAte(escuro(0.08), "#ffffff", 3);
  const t700 = escurecerAte(escurecerAte(escuro(0.24), "#ffffff", 4.8), t100, 4.5);
  const maisEscuroQue = (ref: string, p: number) => misturar(ref, "#000000", p);
  return { 50: claro(0.945), 100: t100, 200: claro(0.72), 300: claro(0.52), 400: claro(0.24), 500: base.toLowerCase(), 600: t600, 700: t700, 800: maisEscuroQue(t700, 0.2), 900: maisEscuroQue(t700, 0.34), 950: maisEscuroQue(t700, 0.62) };
}

/** Tons da cor secundária. O 800 (blocos institucionais e títulos) fica com pelo menos 7:1 contra o branco. */
export function escalaSecundaria(secundaria: string): Escala {
  const base = normalizarHex(secundaria) ?? CORES_PADRAO.secundaria;
  if (base === CORES_PADRAO.secundaria) return ESCALA_APOIO_PADRAO;
  const t800 = escurecerAte(base.toLowerCase(), "#ffffff", 9);
  const claro = (p: number) => misturar(t800, "#ffffff", p);
  const escuro = (p: number) => misturar(t800, "#000000", p);
  return { 50: claro(0.945), 100: claro(0.88), 200: claro(0.74), 300: claro(0.56), 400: claro(0.38), 500: claro(0.24), 600: claro(0.14), 700: claro(0.07), 800: t800, 900: escuro(0.18), 950: escuro(0.45) };
}

/** Todas as variáveis CSS da empresa. É a única ponte entre a configuração e as telas. */
export function variaveisDaIdentidade(v: Pick<IdentidadeVisual, "primaria" | "secundaria">): Record<string, string> {
  const p = escalaPrimaria(v.primaria ?? CORES_PADRAO.primaria), s = escalaSecundaria(v.secundaria ?? CORES_PADRAO.secundaria);
  return Object.fromEntries([...PASSOS_TOM.map((t) => [`--marca-${t}`, p[t]]), ...PASSOS_TOM.map((t) => [`--apoio-${t}`, s[t]])]);
}

const matiz = (hex: string) => {
  const [r, g, b] = paraRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max === 0 ? 0 : d / max, v: max };
};

/** Avisos para quem está escolhendo: o que o sistema ajustou e cores que podem ser confundidas com as de situação. */
export function avisosDasCores(primaria: string, secundaria: string): string[] {
  const p = normalizarHex(primaria), s = normalizarHex(secundaria);
  if (!p || !s) return [];
  const r: string[] = [];
  if (contraste(p, "#ffffff") < 4.5) r.push("A cor primária é clara demais para texto: nos botões e textos o sistema usa uma versão mais escura dela.");
  if (contraste(s, "#ffffff") < 9) r.push("A cor secundária foi escurecida nos blocos e títulos para manter a leitura.");
  const m = matiz(p);
  if (m.s > 0.35) {
    if (m.h >= 340 || m.h < 12) r.push("A cor primária é parecida com o vermelho de erro e atraso. Os avisos continuam com ícone e texto, mas confira a pré-visualização.");
    else if (m.h >= 90 && m.h < 170) r.push("A cor primária é parecida com o verde de confirmação. Os avisos continuam com ícone e texto, mas confira a pré-visualização.");
  }
  return r;
}

/**
 * Cores principais de uma imagem (pixels RGBA, como os de um canvas). Ignora o que é transparente, quase branco,
 * quase preto ou cinza, agrupa tons parecidos e devolve as mais presentes.
 */
export function coresPrincipais(pixels: ArrayLike<number>, quantas = 4): string[] {
  const grupos = new Map<string, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 200) continue;
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    const m = matiz(paraHex([r, g, b]));
    if (m.v < 0.12 || (m.s < 0.22 && m.v > 0.2)) continue;
    const k = `${Math.round(m.h / 24) % 15}|${m.v < 0.55 ? "e" : "c"}`;
    const x = grupos.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    grupos.set(k, { n: x.n + 1, r: x.r + r, g: x.g + g, b: x.b + b });
  }
  const total = [...grupos.values()].reduce((a, x) => a + x.n, 0);
  return [...grupos.values()].filter((x) => x.n >= total * 0.02).sort((a, b) => b.n - a.n).slice(0, quantas).map((x) => paraHex([x.r / x.n, x.g / x.n, x.b / x.n]).toUpperCase());
}

// ---------------- Configuração guardada por empresa ----------------
export const idDaEmpresa = (s: State) => s.cadastro.empresa?.id ?? ID_EMPRESA_PADRAO;
/** A identidade da empresa ativa; sem configuração, o padrão do AutoGestão. Uma empresa nunca lê a de outra. */
export function identidadeDe(s: State, empresaId = idDaEmpresa(s)): Required<Pick<IdentidadeVisual, "primaria" | "secundaria">> & { personalizada: boolean } {
  const v = s.config.identidades?.[empresaId];
  return { primaria: v?.primaria ?? CORES_PADRAO.primaria, secundaria: v?.secundaria ?? CORES_PADRAO.secundaria, personalizada: !!v };
}

export const podeEditarIdentidade = (s: State, usuarioId: string) => temPermissao(s, usuarioId, "identidade_visual");

/** `cores: null` restaura o padrão do AutoGestão (só desta empresa). */
export function salvarIdentidade(s: State, d: { cores: { primaria: string; secundaria: string } | null; usuarioId: string; hoje: string; empresaId?: string }): Resultado {
  if (!podeEditarIdentidade(s, d.usuarioId)) return { ok: false, erro: "Só o gestor, ou quem ele autorizar, muda a identidade visual." };
  const empresaId = d.empresaId ?? idDaEmpresa(s);
  const identidades = { ...(s.config.identidades ?? {}) };
  if (d.cores === null) delete identidades[empresaId];
  else {
    const primaria = normalizarHex(d.cores.primaria), secundaria = normalizarHex(d.cores.secundaria);
    if (!primaria || !secundaria) return { ok: false, erro: "Informe as cores no formato #RRGGBB." };
    if (primaria === CORES_PADRAO.primaria && secundaria === CORES_PADRAO.secundaria) delete identidades[empresaId];
    else identidades[empresaId] = { primaria, secundaria, atualizadaEm: d.hoje, atualizadaPorId: d.usuarioId };
  }
  const texto = d.cores === null ? "Identidade visual restaurada para o padrão" : "Identidade visual alterada";
  return { ok: true, state: { ...s, config: { ...s.config, identidades, alteracoes: [...s.config.alteracoes, { em: d.hoje, porId: d.usuarioId, texto }] } } };
}
