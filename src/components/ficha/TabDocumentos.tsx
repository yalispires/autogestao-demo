"use client";
import { useRef, useState } from "react";
import { Icone } from "@/components/Icone";
import { Card, Chips, Simulado } from "@/components/ui";
import { adicionarDocumentos, CATEGORIAS_DOC, removerDocumento } from "@/domain/cadastro";
import { HOJE } from "@/domain/relogio";
import type { Aluno } from "@/domain/types";
import { arquivos, EXTENSOES, extensao, LIMITE_MB, tamanhoLegivel } from "@/lib/arquivos";
import { Aviso, btn2Cls, btnCls, inputCls, nomeFunc, useStore } from "@/components/fase2/store";
import { data, useUsuarioAtual } from "@/components/fase3/shared";

/** Documentos do aluno: envio de arquivos (documentos, declarações, comprovantes…). Os arquivos ficam neste navegador; depois irão para um drive na nuvem. */
export function TabDocumentos({ aluno }: { aluno: Aluno }) {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const entrada = useRef<HTMLInputElement>(null);
  const [categoria, setCategoria] = useState("Documento pessoal");
  const [obs, setObs] = useState("");
  const [arrastando, setArrastando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const docs = [...(aluno.documentos ?? [])].reverse();

  const enviar = async (lista: FileList | File[]) => {
    const arqs = Array.from(lista);
    if (arqs.length === 0) return;
    const ruins = arqs.filter((f) => !EXTENSOES.includes(extensao(f.name)) || f.size > LIMITE_MB * 1024 * 1024 || f.size === 0);
    if (ruins.length) { setMsg({ t: `Não aceito: ${ruins.map((f) => f.name).join(", ")}. Use ${EXTENSOES.join(", ")} de até ${LIMITE_MB} MB.`, ok: false }); return; }
    setEnviando(true);
    try {
      const novos: { id: string; nome: string; tipo: string; tamanho: number }[] = [];
      for (const f of arqs) {
        const id = `DOC${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
        await arquivos.salvar(id, f);
        novos.push({ id, nome: f.name, tipo: f.type || extensao(f.name), tamanho: f.size });
      }
      const r = run((s) => adicionarDocumentos(s, aluno.id, novos.map((n) => ({ ...n, categoria, obs: obs.trim() || undefined })), u.id, HOJE));
      if (r.ok) { setMsg({ t: novos.length === 1 ? "Arquivo enviado." : `${novos.length} arquivos enviados.`, ok: true }); setObs(""); }
      else { await Promise.all(novos.map((n) => arquivos.apagar(n.id))); setMsg({ t: r.erro, ok: false }); }
    } catch (e) { setMsg({ t: e instanceof Error ? e.message : "Não consegui guardar o arquivo.", ok: false }); }
    setEnviando(false);
    if (entrada.current) entrada.current.value = "";
  };

  const abrir = async (id: string, nome: string, baixar: boolean) => {
    try {
      const blob = await arquivos.ler(id);
      if (!blob) { setMsg({ t: "Arquivo não encontrado neste computador (ele foi enviado de outro lugar ou os dados do navegador foram apagados).", ok: false }); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      if (baixar) a.download = nome; else { a.target = "_blank"; a.rel = "noreferrer"; }
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { setMsg({ t: e instanceof Error ? e.message : "Não consegui abrir o arquivo.", ok: false }); }
  };

  const remover = async (id: string, nome: string) => {
    if (!confirm(`Remover "${nome}" definitivamente?`)) return;
    const r = run((s) => removerDocumento(s, aluno.id, id, u.id));
    if (r.ok) { try { await arquivos.apagar(id); } catch { /* o registro já saiu; o arquivo órfão não atrapalha */ } setMsg({ t: "Arquivo removido.", ok: true }); }
    else setMsg({ t: r.erro, ok: false });
  };

  return (
    <div className="space-y-4">
      <Simulado>Por enquanto os arquivos ficam guardados <strong>neste computador/navegador</strong> e não entram no backup de dados. A integração com um drive na nuvem está prevista: ela vai guardar os mesmos arquivos fora daqui.</Simulado>

      <Card title="Enviar arquivos">
        <div className="space-y-4">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-slate-600">Tipo do arquivo</p>
            <Chips small label="Tipo do arquivo" value={categoria} onChange={setCategoria} options={CATEGORIAS_DOC.map((c) => ({ id: c, label: c }))} />
          </div>
          <input className={inputCls} placeholder="Observação (opcional)" maxLength={120} value={obs} onChange={(e) => setObs(e.target.value)} aria-label="Observação do arquivo" />
          <div
            role="button" tabIndex={0}
            onClick={() => entrada.current?.click()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") entrada.current?.click(); }}
            onDragOver={(e) => { e.preventDefault(); setArrastando(true); }} onDragLeave={() => setArrastando(false)}
            onDrop={(e) => { e.preventDefault(); setArrastando(false); void enviar(e.dataTransfer.files); }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-10 text-center transition ${arrastando ? "border-orange-500 bg-orange-50" : "border-slate-300 bg-slate-50/60 hover:border-orange-400 hover:bg-orange-50/50"}`}
          >
            <Icone nome="send" className="h-7 w-7 text-orange-600" />
            <p className="text-sm font-semibold">{enviando ? "Enviando…" : "Arraste os arquivos aqui ou clique para escolher"}</p>
            <p className="text-xs text-slate-500">PDF, imagem (JPG, PNG), Word, Excel ou texto · até {LIMITE_MB} MB cada</p>
          </div>
          <input ref={entrada} type="file" multiple accept={EXTENSOES.map((x) => `.${x}`).join(",")} className="hidden" aria-label="Escolher arquivos" onChange={(e) => e.target.files && void enviar(e.target.files)} />
          <Aviso msg={msg.t} ok={msg.ok} />
        </div>
      </Card>

      <Card title={`Arquivos do aluno (${docs.length})`}>
        <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-900/[0.06]">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="bg-slate-50"><tr>{["Arquivo", "Tipo", "Enviado em", "Por", "Tamanho", ""].map((h, i) => <th key={i} className="px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {docs.length === 0 && <tr><td colSpan={6} className="px-2 py-6 text-center text-slate-400">Nenhum arquivo enviado.</td></tr>}
              {docs.map((d) => (
                <tr key={d.id}>
                  <td className="px-2 py-2"><span className="break-all font-medium">{d.nome}</span>{d.obs && <span className="block text-[11px] text-slate-500">{d.obs}</span>}</td>
                  <td className="whitespace-nowrap px-2 py-2">{d.categoria}</td>
                  <td className="whitespace-nowrap px-2 py-2">{data(d.em)}</td>
                  <td className="px-2 py-2">{nomeFunc(state, d.porId)}</td>
                  <td className="whitespace-nowrap px-2 py-2">{tamanhoLegivel(d.tamanho)}</td>
                  <td className="px-2 py-2"><span className="flex flex-wrap justify-end gap-1">
                    <button className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => void abrir(d.id, d.nome, false)}>Abrir</button>
                    <button className={`${btn2Cls} !px-2 !py-1 !text-xs`} onClick={() => void abrir(d.id, d.nome, true)}>Baixar</button>
                    {u.gerencia && <button className="rounded-xl px-2 py-1 text-xs text-red-600 hover:bg-red-50" onClick={() => void remover(d.id, d.nome)}>Remover</button>}
                  </span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button className={`${btnCls} mt-3`} onClick={() => entrada.current?.click()}>Enviar arquivo</button>
      </Card>
    </div>
  );
}
