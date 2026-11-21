// Consultas públicas de localidades: CEP (ViaCEP) e municípios por estado (IBGE). Só o CEP ou a sigla do estado saem do computador.
export const UFS_BR = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

export interface EnderecoCep { rua: string; bairro: string; cidade: string; uf: string }

async function buscarJson(url: string, ms = 8000): Promise<unknown> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

/** Devolve o endereço do CEP, ou null se o CEP não existir. Lança erro se a consulta falhar (sem internet, etc.). */
export async function buscarCep(cep: string): Promise<EnderecoCep | null> {
  const d = cep.replace(/\D/g, "");
  if (d.length !== 8) return null;
  const j = (await buscarJson(`https://viacep.com.br/ws/${d}/json/`)) as { erro?: boolean | string; logradouro?: string; bairro?: string; localidade?: string; uf?: string };
  if (!j || j.erro || !j.localidade || !j.uf) return null;
  return { rua: j.logradouro ?? "", bairro: j.bairro ?? "", cidade: j.localidade, uf: j.uf.toUpperCase() };
}

const cacheMunicipios = new Map<string, string[]>();
/** Todos os municípios de um estado, em ordem alfabética (IBGE). Lança erro se a consulta falhar. */
export async function municipiosDaUf(uf: string): Promise<string[]> {
  const sigla = uf.toUpperCase();
  if (!UFS_BR.includes(sigla)) return [];
  const guardado = cacheMunicipios.get(sigla);
  if (guardado) return guardado;
  const j = (await buscarJson(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${sigla}/municipios?orderBy=nome`)) as { nome: string }[];
  const nomes = j.map((m) => m.nome);
  cacheMunicipios.set(sigla, nomes);
  return nomes;
}
