"use client";
import { useState, type ReactNode } from "react";
import { Icone } from "@/components/Icone";
import { Chips, Simulado } from "@/components/ui";
import { atualizarAluno } from "@/domain/engine";
import type { Aluno } from "@/domain/types";
import { CampoCep, CampoNaturalidade } from "@/components/CamposLocalidade";
import { attrsTelefone, maskTelefone, maskUf } from "@/lib/mask";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { data } from "@/components/fase3/shared";

const SEXOS = ["Feminino", "Masculino", "Outro"].map((x) => ({ id: x, label: x }));
const DOCS = ["Carteira de identidade", "CNH", "Outro"].map((x) => ({ id: x, label: x }));

const Linha = ({ r, v }: { r: string; v?: string }) => (<><dt className="text-slate-500">{r}</dt><dd className="font-medium">{v || "—"}</dd></>);
const Campo = ({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) => <label className={`block text-xs text-slate-500 ${className}`}>{label}{children}</label>;

function paraForm(a: Aluno) {
  return {
    nome: a.nome, nomeSocial: a.nomeSocial ?? "", nomeMae: a.nomeMae ?? "", nomePai: a.nomePai ?? "", nascimento: a.nascimento ?? "", sexo: a.sexo ?? "",
    telefone: a.telefone, email: a.email ?? "", nacionalidade: a.nacionalidade ?? "", natEstado: a.naturalidade?.estado ?? "", natCidade: a.naturalidade?.cidade ?? "",
    docTipo: a.documento?.tipo ?? "", docNumero: a.documento?.numero ?? "", docOrgao: a.documento?.orgao ?? "", docUf: a.documento?.uf ?? "", docExp: a.documento?.expedicao ?? "",
    cep: a.endereco?.cep ?? "", rua: a.endereco?.rua ?? "", numero: a.endereco?.numero ?? "", complemento: a.endereco?.complemento ?? "", bairro: a.endereco?.bairro ?? "", cidade: a.endereco?.cidade ?? "", uf: a.endereco?.uf ?? "",
  };
}

export function TabCadastro({ aluno }: { aluno: Aluno }) {
  const { run } = useStore();
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState(paraForm(aluno));
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const e = aluno.endereco, d = aluno.documento;

  const salvar = () => {
    const algumEnd = [f.cep, f.rua, f.numero, f.bairro, f.cidade, f.uf].some((x) => x.trim());
    if (algumEnd && (f.cep.replace(/\D/g, "").length !== 8 || !f.rua.trim() || !f.numero.trim() || !f.bairro.trim() || !f.cidade.trim() || f.uf.length !== 2)) {
      setMsg({ t: "Endereço incompleto: preencha CEP (8 dígitos), rua, número, bairro, cidade e UF — ou deixe tudo em branco.", ok: false }); return;
    }
    const opt = (v: string) => v.trim() || undefined;
    const r = run((s) => atualizarAluno(s, aluno.id, {
      nome: f.nome.trim(), nomeSocial: opt(f.nomeSocial), nomeMae: opt(f.nomeMae), nomePai: opt(f.nomePai), nascimento: opt(f.nascimento), sexo: opt(f.sexo),
      telefone: f.telefone, email: opt(f.email), nacionalidade: opt(f.nacionalidade),
      naturalidade: f.natEstado || f.natCidade ? { estado: f.natEstado, cidade: f.natCidade } : undefined,
      documento: f.docNumero.trim() ? { tipo: f.docTipo || "Carteira de identidade", numero: f.docNumero.trim(), orgao: f.docOrgao, uf: f.docUf, expedicao: opt(f.docExp) } : undefined,
      endereco: algumEnd ? { cep: f.cep.replace(/\D/g, ""), rua: f.rua, numero: f.numero, complemento: opt(f.complemento), bairro: f.bairro, cidade: f.cidade, uf: f.uf } : undefined,
    }));
    if (r.ok) { setEdit(false); setMsg({ t: "Cadastro atualizado.", ok: true }); } else setMsg({ t: r.erro, ok: false });
  };

  if (!edit) {
    return (
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-slate-700">Dados do aluno</h3>
          <button className={btn2Cls} onClick={() => { setF(paraForm(aluno)); setEdit(true); setMsg({ t: "", ok: false }); }}><Icone nome="pencil" className="h-4 w-4 shrink-0" /> Editar cadastro</button>
        </div>
        <Aviso msg={msg.t} ok={msg.ok} />
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 sm:grid-cols-[auto_1fr_auto_1fr]">
          <Linha r="Nome" v={aluno.nome} /><Linha r="Nome social" v={aluno.nomeSocial} />
          <Linha r="Nome da mãe" v={aluno.nomeMae} /><Linha r="Nome do pai" v={aluno.nomePai} />
          <Linha r="Nascimento" v={aluno.nascimento && data(aluno.nascimento)} /><Linha r="Sexo" v={aluno.sexo} />
          <Linha r="Nacionalidade" v={aluno.nacionalidade} /><Linha r="Naturalidade" v={aluno.naturalidade && `${aluno.naturalidade.cidade}/${aluno.naturalidade.estado}`} />
          <Linha r="Documento" v={d && `${d.tipo} ${d.numero}`} /><Linha r="Órgão / UF / expedição" v={d && `${d.orgao}/${d.uf}${d.expedicao ? ` · ${data(d.expedicao)}` : ""}`} />
          <Linha r="Telefone / WhatsApp" v={aluno.telefone} /><Linha r="E-mail" v={aluno.email} />
          <Linha r="Unidade" v={aluno.unidade} />
          <Linha r="Toxicológico" v={aluno.toxicologicoColeta ? `coleta ${data(aluno.toxicologicoColeta)}${aluno.toxicologicoVenc ? ` · válido até ${data(aluno.toxicologicoVenc)}` : " · aguardando resultado"}` : undefined} />
          <Linha r="Endereço" v={e && `${e.rua}, ${e.numero}${e.complemento ? ` (${e.complemento})` : ""} — ${e.bairro}, ${e.cidade}/${e.uf} · CEP ${e.cep.replace(/(\d{5})(\d{3})/, "$1-$2")}`} />
        </dl>
        <p className="text-xs text-slate-500">ID e CPF não podem ser alterados por aqui (correção de CPF exigirá aprovação — Fase 6). Foto: captura pela câmera virá na Fase 5.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Simulado>Editando. O ID ({aluno.codigo}) e o CPF não são editáveis.</Simulado>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo label="Nome do aluno *" className="sm:col-span-2"><input className={inputCls} maxLength={80} value={f.nome} onChange={(x) => set({ nome: x.target.value })} /></Campo>
        <Campo label="Nome social"><input className={inputCls} maxLength={80} value={f.nomeSocial} onChange={(x) => set({ nomeSocial: x.target.value })} /></Campo>
        <Campo label="Data de nascimento"><input className={inputCls} type="date" value={f.nascimento} onChange={(x) => set({ nascimento: x.target.value })} /></Campo>
        <Campo label="Nome da mãe"><input className={inputCls} maxLength={80} value={f.nomeMae} onChange={(x) => set({ nomeMae: x.target.value })} /></Campo>
        <Campo label="Nome do pai"><input className={inputCls} maxLength={80} value={f.nomePai} onChange={(x) => set({ nomePai: x.target.value })} /></Campo>
        <div className="sm:col-span-2"><p className="mb-1 text-xs text-slate-500">Sexo</p><Chips small label="Sexo" value={f.sexo || null} onChange={(v) => set({ sexo: v })} options={SEXOS} /></div>
        <Campo label="Telefone / WhatsApp *"><input className={inputCls} {...attrsTelefone} value={f.telefone} onChange={(x) => set({ telefone: maskTelefone(x.target.value) })} /></Campo>
        <Campo label="E-mail"><input className={inputCls} type="email" maxLength={80} value={f.email} onChange={(x) => set({ email: x.target.value })} /></Campo>
        <Campo label="Nacionalidade"><input className={inputCls} maxLength={30} value={f.nacionalidade} onChange={(x) => set({ nacionalidade: x.target.value })} /></Campo>
        <div className="sm:col-span-2"><p className="mb-1 text-xs text-slate-500">Naturalidade</p><CampoNaturalidade uf={f.natEstado} cidade={f.natCidade} onChange={(u, c) => set({ natEstado: u, natCidade: c })} /></div>
        <div className="sm:col-span-2"><p className="mb-1 text-xs text-slate-500">Tipo de documento</p><Chips small label="Documento" value={f.docTipo || null} onChange={(v) => set({ docTipo: v })} options={DOCS} /></div>
        <Campo label="Número do documento"><input className={inputCls} maxLength={20} value={f.docNumero} onChange={(x) => set({ docNumero: x.target.value })} /></Campo>
        <div className="grid grid-cols-3 gap-2"><Campo label="Órgão"><input className={inputCls} maxLength={8} value={f.docOrgao} onChange={(x) => set({ docOrgao: x.target.value.toUpperCase() })} /></Campo><Campo label="UF"><input className={inputCls} maxLength={2} value={f.docUf} onChange={(x) => set({ docUf: maskUf(x.target.value) })} /></Campo><Campo label="Expedição"><input className={inputCls} type="date" value={f.docExp} onChange={(x) => set({ docExp: x.target.value })} /></Campo></div>
        <div className="block text-xs text-slate-500">CEP<CampoCep value={f.cep} onChange={(cep) => set({ cep })} onEndereco={(e) => set({ cidade: e.cidade, uf: e.uf, rua: f.rua || e.rua, bairro: f.bairro || e.bairro })} /></div>
        <Campo label="Rua"><input className={inputCls} maxLength={80} value={f.rua} onChange={(x) => set({ rua: x.target.value })} /></Campo>
        <div className="grid grid-cols-2 gap-2"><Campo label="Número"><input className={inputCls} maxLength={10} value={f.numero} onChange={(x) => set({ numero: x.target.value })} /></Campo><Campo label="Complemento"><input className={inputCls} maxLength={30} value={f.complemento} onChange={(x) => set({ complemento: x.target.value })} /></Campo></div>
        <Campo label="Bairro"><input className={inputCls} maxLength={50} value={f.bairro} onChange={(x) => set({ bairro: x.target.value })} /></Campo>
        <div className="grid grid-cols-3 gap-2"><Campo label="Cidade" className="col-span-2"><input className={inputCls} maxLength={50} value={f.cidade} onChange={(x) => set({ cidade: x.target.value })} /></Campo><Campo label="UF"><input className={inputCls} maxLength={2} value={f.uf} onChange={(x) => set({ uf: maskUf(x.target.value) })} /></Campo></div>
      </div>
      <div className="flex flex-wrap items-center gap-2"><button className={btnCls} onClick={salvar}>Salvar cadastro</button><button className={btn2Cls} onClick={() => { setEdit(false); setMsg({ t: "", ok: false }); }}>Cancelar</button><Aviso msg={msg.t} ok={msg.ok} /></div>
    </div>
  );
}
