"use client";
import { useEffect, useRef, useState } from "react";
import { buscarCep, municipiosDaUf, UFS_BR, type EnderecoCep } from "@/lib/localidades";
import { attrsCep, maskCep } from "@/lib/mask";

const inputCls = "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm shadow-sm placeholder:text-slate-400";

/** CEP: ao completar os 8 dígitos e o CEP existir, devolve o endereço (cidade e estado sempre; rua e bairro o chamador decide). */
export function CampoCep({ value, onChange, onEndereco }: { value: string; onChange: (cep: string) => void; onEndereco: (e: EnderecoCep) => void }) {
  const [estado, setEstado] = useState<"" | "buscando" | "ok" | "naoachou" | "falhou">("");
  const ultimo = useRef("");
  const aoAchar = useRef(onEndereco);
  useEffect(() => { aoAchar.current = onEndereco; }); // sempre a versão mais nova (evita sobrescrever o que a pessoa digitou enquanto buscava)

  useEffect(() => {
    const d = value.replace(/\D/g, "");
    if (d.length !== 8 || d === ultimo.current) return;
    ultimo.current = d;
    let cancelado = false;
    setEstado("buscando");
    buscarCep(d).then((e) => {
      if (cancelado) return;
      if (!e) { setEstado("naoachou"); return; }
      setEstado("ok"); aoAchar.current(e);
    }).catch(() => { if (!cancelado) { setEstado("falhou"); ultimo.current = ""; } });
    return () => { cancelado = true; };
  }, [value]);

  return (
    <div>
      <input className={inputCls} {...attrsCep} value={value} onChange={(e) => { if (e.target.value.replace(/\D/g, "") !== ultimo.current) setEstado(""); onChange(maskCep(e.target.value)); }} />
      {estado === "buscando" && <p className="mt-1 text-[11px] text-slate-500">Buscando o CEP…</p>}
      {estado === "ok" && <p className="mt-1 text-[11px] text-emerald-700">CEP encontrado: cidade e estado preenchidos.</p>}
      {estado === "naoachou" && <p className="mt-1 text-[11px] text-amber-700">CEP não encontrado. Confira ou preencha o endereço à mão.</p>}
      {estado === "falhou" && <p className="mt-1 text-[11px] text-amber-700">Não consegui consultar o CEP agora (sem internet?). Preencha à mão.</p>}
    </div>
  );
}

/** Naturalidade: escolhe o estado e a lista mostra só as cidades daquele estado. Se a lista não carregar, dá para digitar a cidade. */
export function CampoNaturalidade({ uf, cidade, onChange }: { uf: string; cidade: string; onChange: (uf: string, cidade: string) => void }) {
  const [lista, setLista] = useState<{ uf: string; nomes: string[] } | null>(null);
  const [falhou, setFalhou] = useState<string>("");
  useEffect(() => {
    if (!uf) return;
    let cancelado = false;
    municipiosDaUf(uf).then((nomes) => { if (!cancelado) { setLista({ uf, nomes }); setFalhou(""); } }).catch(() => { if (!cancelado) setFalhou(uf); });
    return () => { cancelado = true; };
  }, [uf]);
  const nomes = lista && lista.uf === uf ? lista.nomes : null;
  const semLista = falhou === uf;
  return (
    <div className="grid gap-3 sm:grid-cols-[6rem_1fr]">
      <label className="block text-xs text-slate-500">Estado (UF)
        <select className={inputCls} value={uf} onChange={(e) => onChange(e.target.value, "")}><option value="">—</option>{UFS_BR.map((u) => <option key={u}>{u}</option>)}</select>
      </label>
      <label className="block text-xs text-slate-500">Cidade de nascimento
        {nomes
          ? <select className={inputCls} value={cidade} onChange={(e) => onChange(uf, e.target.value)}><option value="">— escolha a cidade de {uf} —</option>{nomes.map((n) => <option key={n}>{n}</option>)}</select>
          : <input className={inputCls} value={cidade} disabled={!uf} placeholder={!uf ? "Escolha o estado primeiro" : semLista ? "Digite a cidade (lista indisponível)" : "Carregando cidades…"} onChange={(e) => onChange(uf, e.target.value)} />}
      </label>
    </div>
  );
}
