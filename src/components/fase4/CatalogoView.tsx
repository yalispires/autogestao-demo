"use client";
import { Dinheiro } from "@/components/Dinheiro";
import { useState } from "react";
import { Badge, Card, Chips, PageHeader, Secao, Stepper } from "@/components/ui";
import { NOME_GRUPO, NOME_SERVICO, ativarItem, resumoInclui, salvarItem } from "@/domain/catalogo";
import type { GrupoCatalogo, ItemCatalogo, ServicoCredito } from "@/domain/types";
import { NOME_CATEGORIA, rotuloCategoria } from "@/lib/categorias";
import { brl, parseBrl, toInput } from "@/lib/money";
import { btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";

type Cred = { servico: ServicoCredito; qtd: number; categoria?: string; cambio?: "manual" | "automatico" };
const CATS = ["A", "B", "C", "D", "E", "ACC"];
const SUB: Record<GrupoCatalogo, string> = { pacote: "Pacotes com o que vai incluso (aulas por categoria e exames). Só gestor e gerente editam.", avulso: "Serviços vendidos separadamente: aula extra, renovação, simulado e outros.", taxa: "Taxas estaduais repassadas ao órgão." };
const VAZIO = { id: "", nome: "", preco: "", categoria: "", naMatricula: false, material: false, creditos: [] as Cred[] };

/** Cadastro de pacotes de serviço (com o que inclui), itens avulsos e taxas estaduais. */
export function Catalogo({ grupo: grupoFixo }: { grupo: GrupoCatalogo }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const grupo = grupoFixo;
  const [f, setF] = useState(VAZIO);
  const [aberto, setAberto] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const lista = state.catalogo.filter((c) => c.grupo === grupo);
  const rotuloNovo = grupo === "pacote" ? "Novo pacote" : grupo === "avulso" ? "Novo item avulso" : "Nova taxa";

  const editar = (c: ItemCatalogo) => { setF({ id: c.id, nome: c.nome, preco: toInput(c.precoCents), categoria: c.categoria ?? "", naMatricula: c.tipoVenda === "matricula_completa", material: !!c.material, creditos: (c.creditos ?? []).map((x) => ({ ...x })) }); setAberto(true); };
  const setCred = (i: number, p: Partial<Cred>) => setF({ ...f, creditos: f.creditos.map((c, k) => (k === i ? { ...c, ...p } : c)) });
  const salvar = () => {
    const r = run((s) => salvarItem(s, { id: f.id || undefined, grupo, nome: f.nome, precoCents: parseBrl(f.preco), categoria: f.categoria || undefined, creditos: f.creditos, naMatricula: f.naMatricula, material: f.material, usuarioId: u.id }));
    setMsg({ t: r.ok ? (f.id ? "Item atualizado." : "Item cadastrado.") : r.erro, ok: r.ok });
    if (r.ok) { setF(VAZIO); setAberto(false); }
  };

  return (
    <div className="space-y-4">
      <PageHeader titulo={NOME_GRUPO[grupo]} subtitulo={SUB[grupo]} />
      {msg && <p role="status" className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.t}</p>}

      <div className="flex justify-end"><button className={btn2Cls} onClick={() => { setF(VAZIO); setAberto(!aberto); }}>{aberto ? "Fechar" : `+ ${rotuloNovo}`}</button></div>

      {aberto && (
        <Card title={f.id ? "Editar" : rotuloNovo}>
          <div className="space-y-4">
            <Secao n={1} titulo="Nome"><input className={inputCls} maxLength={80} placeholder={grupo === "pacote" ? "Ex.: Pacote inicial B — 10 aulas" : grupo === "avulso" ? "Ex.: Aula extra de carro" : "Ex.: Taxa estadual — 1ª habilitação"} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></Secao>
            <Secao n={2} titulo="Valor (R$)"><Dinheiro className={`${inputCls} !w-40`} inputMode="decimal" placeholder="0,00" value={f.preco} onChange={(e) => setF({ ...f, preco: e.target.value.replace(/[^\d,]/g, "").slice(0, 10) })} /></Secao>
            <Secao n={3} titulo="Categoria"><Chips small label="Categoria" value={f.categoria} onChange={(c) => setF({ ...f, categoria: c })} options={[{ id: "", label: "Todas" }, ...CATS.map((c) => ({ id: c, label: NOME_CATEGORIA[c] ?? c }))]} /></Secao>
            {grupo !== "taxa" && (
              <Secao n={4} titulo={grupo === "pacote" ? "O que está incluso no pacote" : "O que o item libera (opcional)"}>
                <div className="space-y-2">
                  {f.creditos.length === 0 && <p className="text-xs text-slate-500">Nada incluso ainda. Adicione aulas ou exames abaixo.</p>}
                  {f.creditos.map((c, i) => (
                    <div key={i} className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
                      <span className="min-w-32 text-sm font-semibold">{NOME_SERVICO[c.servico]}</span>
                      {c.servico === "aula_pratica" && <Chips small label="Categoria das aulas" value={c.categoria ?? null} onChange={(x) => setCred(i, { categoria: x })} options={CATS.map((x) => ({ id: x, label: NOME_CATEGORIA[x] ?? x }))} />}
                      {c.servico === "exame_pratico" && <Chips small label="Categoria do exame" value={c.categoria ?? ""} onChange={(x) => setCred(i, { categoria: x || undefined })} options={[{ id: "", label: "Qualquer categoria" }, ...CATS.map((x) => ({ id: x, label: NOME_CATEGORIA[x] ?? x }))]} />}
                      {(c.servico === "aula_pratica" || c.servico === "exame_pratico") && <Chips small label="Câmbio" value={c.cambio ?? ""} onChange={(x) => setCred(i, { cambio: (x || undefined) as Cred["cambio"] })} options={[{ id: "", label: "Qualquer câmbio" }, { id: "manual", label: "Manual" }, { id: "automatico", label: "Automático" }]} />}
                      <Stepper nome={NOME_SERVICO[c.servico]} value={c.qtd} onChange={(q) => setCred(i, { qtd: Math.max(1, Math.min(999, q)) })} />
                      <button type="button" className="ml-auto text-xs text-red-600 hover:underline" onClick={() => setF({ ...f, creditos: f.creditos.filter((_, k) => k !== i) })}>Remover</button>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    {(["aula_pratica", "exame_teorico", "exame_pratico"] as ServicoCredito[]).map((sv) => (
                      <button key={sv} type="button" className={btn2Cls} onClick={() => setF({ ...f, creditos: [...f.creditos, { servico: sv, qtd: sv === "aula_pratica" ? 10 : 1, ...(sv !== "exame_teorico" ? { cambio: "manual" as const } : {}), categoria: sv === "aula_pratica" ? (f.categoria && CATS.includes(f.categoria) ? f.categoria : "B") : undefined }] })}>+ {NOME_SERVICO[sv]}</button>
                    ))}
                  </div>
                </div>
              </Secao>
            )}
            {grupo === "avulso" && (
              <Secao titulo="É material didático?"><Chips small label="Material didático" value={f.material ? "s" : "n"} onChange={(v) => setF({ ...f, material: v === "s" })} options={[{ id: "n", label: "Não" }, { id: "s", label: "Sim — controlar entrega (apostila, livro…)" }]} /></Secao>
            )}
            {grupo === "taxa" && (
              <Secao n={4} titulo="Onde essa taxa aparece?"><Chips small label="Uso" value={f.naMatricula ? "m" : "a"} onChange={(v) => setF({ ...f, naMatricula: v === "m" })} options={[{ id: "m", label: "Na matrícula completa" }, { id: "a", label: "Só em venda avulsa" }]} /></Secao>
            )}
            <div className="flex gap-2"><button className={btnCls} onClick={salvar}>{f.id ? "Salvar alterações" : "Cadastrar"}</button><button className={btn2Cls} onClick={() => { setAberto(false); setF(VAZIO); }}>Cancelar</button></div>
          </div>
        </Card>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {lista.length === 0 && <p className="text-sm text-slate-500">Nada cadastrado aqui ainda.</p>}
        {lista.map((c) => (
          <Card key={c.id}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className={`font-semibold ${c.ativo === false ? "text-slate-400 line-through" : ""}`}>{c.nome}</p>
                <p className="text-xs text-slate-500">{c.categoria ? rotuloCategoria(c.categoria) : "Todas as categorias"}</p>
              </div>
              <div className="text-right"><p className="text-lg font-bold">{brl(c.precoCents)}</p>{c.ativo === false && <Badge tom="baixa">desativado</Badge>}</div>
            </div>
            {c.creditos && c.creditos.length > 0 && <p className="mt-2 rounded-xl bg-orange-50 px-3 py-2 text-xs text-orange-900"><strong>Inclui:</strong> {resumoInclui(c)}</p>}
            {c.grupo === "taxa" && <p className="mt-2 text-xs text-slate-500">{c.tipoVenda === "matricula_completa" ? "Aparece na matrícula completa" : "Só em venda avulsa"} · valor repassado ao órgão</p>}
            <div className="mt-3 flex gap-2">
              <button className={btn2Cls} onClick={() => editar(c)}>Editar</button>
              <button className={btn2Cls} onClick={() => { const r = run((s) => ativarItem(s, c.id, c.ativo === false, u.id)); setMsg({ t: r.ok ? (c.ativo === false ? "Item reativado." : "Item desativado: sai das telas de venda, o histórico fica.") : r.erro, ok: r.ok }); }}>{c.ativo === false ? "Reativar" : "Desativar"}</button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
