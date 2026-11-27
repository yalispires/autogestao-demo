"use client";
import { ResumoDaFicha } from "./ResumoDaFicha";
import { matriculaEmAberto } from "@/domain/types";
import { useEffect, useRef, useState } from "react";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { QuestionarioInteresse } from "@/components/dash/QuestionarioInteresse";
import { Camera, Copy, Clock } from "lucide-react";
import { Icone } from "@/components/Icone";
import { Abas, Badge } from "@/components/ui";
import { podeAgendarAula } from "@/domain/agenda";
import { definirFotoAluno } from "@/domain/cadastro";
import { abertoRecebivel, contratoVencido, podeAgendar } from "@/domain/finance";
import { HOJE } from "@/domain/relogio";
import type { Aluno, Cambio } from "@/domain/types";
import { CreditosPorModalidade } from "./CreditosPorModalidade";
import { prepararFoto } from "@/lib/foto";
import { cpfSemPontuacao, formatCpf } from "@/lib/money";
import { inputCls, useStore } from "@/components/fase2/store";
import { data } from "@/components/fase3/shared";
import { EtapasAluno } from "@/components/fase4/Resumos";
import { TabCadastro } from "./TabCadastro";
import { TabDocumentos } from "./TabDocumentos";
import { TabLancamentos } from "./TabLancamentos";
import { TabComprar, TabContratado, TabFinanceiro } from "./FichaFinanceira";
import { TabExames, TabPratica } from "./FichaAgenda";

export type Aba = "cadastro" | "pratica" | "exames" | "contratado" | "comprar" | "lancamentos" | "financeiro";
const ABAS: { id: Aba; label: string; icone: string }[] = [
  { id: "cadastro", label: "Cadastro", icone: "user" }, { id: "pratica", label: "Prática", icone: "car" }, { id: "exames", label: "Exames", icone: "clipboard-check" }, { id: "contratado", label: "Itens contratados", icone: "ticket" },
  { id: "comprar", label: "Comprar serviços", icone: "shopping-bag" }, { id: "lancamentos", label: "Financeiro", icone: "receipt" }, { id: "financeiro", label: "Caixa do aluno", icone: "wallet" },
];
const Campo = ({ rotulo, valor, alerta }: { rotulo: string; valor: string; alerta?: boolean }) => (
  <div><dt className="text-[10px] font-semibold text-orange-200/80">{rotulo}</dt><dd className={`mt-0.5 text-sm font-semibold ${alerta ? "text-red-300" : "text-white"}`}>{valor}{alerta ? " (vencido)" : ""}</dd></div>
);
/** Guia aberta por cima da ficha (fecha com o X, com Esc ou clicando fora). */
function PainelPorCima({ titulo, onFechar, children }: { titulo: string; onFechar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar(); };
    window.addEventListener("keydown", f);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", f); document.body.style.overflow = antes; };
  }, [onFechar]);
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-3 backdrop-blur-sm sm:p-8" onMouseDown={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className="w-full max-w-4xl overflow-hidden rounded-2xl bg-[#fff] shadow-2xl ring-1 ring-white/40">
        <div className="flex items-center justify-between gap-3 bg-apoio-800 px-5 py-3.5 text-white">
          <p className="flex items-center gap-2 text-sm font-semibold"><Icone nome="file-text" className="h-4 w-4 text-orange-300" /> {titulo}</p>
          <button type="button" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold ring-1 ring-white/20 hover:bg-white/20" onClick={onFechar}><Icone nome="x" className="h-3.5 w-3.5" /> Fechar</button>
        </div>
        <div className="p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}
const iniciais = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();

export function FichaAluno({ aluno, onFechar }: { aluno: Aluno; onFechar: () => void }) {
  const { state, run, intencao, setIntencao } = useStore();
  const arq = useRef<HTMLInputElement>(null);
  const [erroFoto, setErroFoto] = useState("");
  const [aba, setAba] = useState<Aba>(() => { const i = intencao?.startsWith("ficha:") ? intencao.split(":")[1] : ""; return ABAS.some((x) => x.id === i) ? (i as Aba) : "cadastro"; });
  const [destaque, setDestaque] = useState(() => (intencao?.startsWith("ficha:") ? intencao.split(":")[2] : undefined));
  useEffect(() => { if (intencao?.startsWith("ficha:")) setIntencao(null); }, [intencao, setIntencao]); // vale só para a abertura
  const [docs, setDocs] = useState(false);
  const [aQuitar, setAQuitar] = useState<string[]>([]);
  // atalhos que saem das aulas por tipo: agendar já no veículo certo, comprar mais do mesmo tipo
  const [agendarEm, setAgendarEm] = useState<string | undefined>(undefined);
  const [comprar, setComprar] = useState<{ categoria: string; cambio?: Cambio } | undefined>(undefined);
  const quem = useUsuarioAtual();
  const foneWhats = aluno.telefone.replace(/\D/g, "");
  const [acao, setAcao] = useState(0); // muda a cada atalho para reabrir o formulário da aba
  const [copiado, setCopiado] = useState("");

  const matricula = state.matriculas.find((m) => m.alunoId === aluno.id && matriculaEmAberto(m)) ?? state.matriculas.find((m) => m.alunoId === aluno.id);
  const venda = state.vendas.find((v) => v.id === matricula?.vendaId);
  const contrato = state.fin.contratos.find((c) => c.alunoId === aluno.id);
  const fin = podeAgendar(state, aluno.id, HOJE);
  const recsAluno = state.fin.recebiveis.filter((x) => x.alunoId === aluno.id && !x.substituidoPor && !x.cancelado);
  const estadoLanc = recsAluno.some((x) => abertoRecebivel(x) > 0 && x.vencimento < HOJE) ? "atraso" : recsAluno.length > 0 && recsAluno.every((x) => abertoRecebivel(x) === 0) ? "quitado" : "normal";
  const pratica = podeAgendarAula(state, aluno.id);

  const trocarFoto = async (arquivo?: File) => {
    if (!arquivo) return;
    try {
      const foto = await prepararFoto(arquivo);
      const r = run((s) => definirFotoAluno(s, aluno.id, foto));
      setErroFoto(r.ok ? "" : r.erro);
    } catch (e) { setErroFoto(e instanceof Error ? e.message : "Não consegui usar essa foto."); }
    if (arq.current) arq.current.value = "";
  };

  const copiar = async () => {
    try { await navigator.clipboard.writeText(cpfSemPontuacao(aluno.cpf)); setCopiado("CPF copiado."); }
    catch { setCopiado(`Copie manualmente: ${cpfSemPontuacao(aluno.cpf)}`); }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-900/[0.04] sm:p-6" aria-label={`Ficha de ${aluno.nome}`}>
      {/* Cartão do aluno */}
      <div className="relative overflow-hidden rounded-xl bg-apoio-800 p-4 text-white sm:p-5">
        <div className="relative flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          <p className="flex items-center gap-2 text-[11px] font-semibold text-orange-200/90"><Icone nome="graduation-cap" className="h-4 w-4" /> Cartão do aluno</p>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tom={matricula?.status === "ativa" ? "ok" : "baixa"}>{matricula ? (matricula.status === "ativa" ? "Matrícula ativa" : matricula.status === "aguardando_pagamento" ? "Matrícula aguardando pagamento" : matricula.status) : "Sem matrícula"}</Badge>
            <button type="button" className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-orange-700 shadow-sm transition hover:bg-orange-100" onClick={() => setDocs(true)}><Icone nome="file-text" className="h-3.5 w-3.5" /> Documentos{(aluno.documentos?.length ?? 0) > 0 ? ` (${aluno.documentos!.length})` : ""}</button>
            <button type="button" className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/20" onClick={onFechar}><Icone nome="x" className="h-3.5 w-3.5" /> Fechar</button>
          </div>
        </div>

        <div className="relative mt-4 flex gap-3.5 sm:gap-5">
          <div className="shrink-0">
            <div className="relative h-24 w-[4.5rem] overflow-hidden rounded-xl bg-white/10 ring-2 ring-white/30 sm:h-32 sm:w-24">
              {aluno.foto
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={aluno.foto} alt={`Foto de ${aluno.nome}`} className="h-full w-full object-cover" />
                : <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-orange-600"><span className="text-3xl font-bold">{iniciais(aluno.nome)}</span></div>}
            </div>
            <input ref={arq} type="file" accept="image/*" className="hidden" aria-label="Escolher foto do aluno" onChange={(e) => void trocarFoto(e.target.files?.[0])} />
            <div className="mt-2 flex items-center justify-center gap-3 text-[11px]">
              <button type="button" className="inline-flex items-center gap-1 font-semibold text-orange-200 hover:text-white" onClick={() => arq.current?.click()}><Camera className="h-3.5 w-3.5" aria-hidden /> {aluno.foto ? "Trocar foto" : "Adicionar foto"}</button>
              {aluno.foto && <button type="button" className="text-white/60 hover:text-white" onClick={() => void run((s) => definirFotoAluno(s, aluno.id, null))}>Remover</button>}
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-tight tracking-tight sm:text-[1.7rem]">{aluno.nome}</h2>
            {aluno.nomeSocial && <p className="text-xs text-orange-100/80">Nome social: {aluno.nomeSocial}</p>}
            <div className="mt-2 inline-flex items-center gap-2.5 rounded-2xl bg-white/10 px-3 py-2 ring-1 ring-white/20 backdrop-blur sm:mt-3 sm:gap-3 sm:px-4 sm:py-2.5">
              <div>
                <p className="text-[10px] font-semibold text-orange-200/90">CPF</p>
                <p className="whitespace-nowrap font-mono text-base font-bold tracking-normal tabular-nums sm:text-lg sm:tracking-wide">{formatCpf(aluno.cpf)}</p>
              </div>
              <button type="button" className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-orange-700 shadow-sm transition hover:bg-orange-100" onClick={copiar} aria-label="Copiar CPF"><Copy className="h-3.5 w-3.5" aria-hidden /><span className="hidden sm:inline">Copiar</span></button>
            </div>
            {(copiado || erroFoto) && <p role="status" className="mt-1 text-xs text-orange-100">{erroFoto || copiado}</p>}

            <dl className="mt-4 hidden grid-cols-4 gap-x-6 gap-y-3 sm:grid">
              <Campo rotulo="Categoria" valor={matricula ? matricula.categoria : "—"} />
              <Campo rotulo="Processo" valor={matricula ? matricula.tipoProcesso : "Sem matrícula completa"} />
              <Campo rotulo="Início" valor={venda ? data(venda.criadaEm) : "—"} />
              <Campo rotulo="Vencimento" valor={contrato ? data(contrato.fim) : "—"} alerta={!!contrato && contratoVencido(contrato, HOJE)} />
            </dl>
          </div>
        </div>

        <dl className="relative mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:hidden">
              <Campo rotulo="Categoria" valor={matricula ? matricula.categoria : "—"} />
              <Campo rotulo="Processo" valor={matricula ? matricula.tipoProcesso : "Sem matrícula completa"} />
              <Campo rotulo="Início" valor={venda ? data(venda.criadaEm) : "—"} />
              <Campo rotulo="Vencimento" valor={contrato ? data(contrato.fim) : "—"} alerta={!!contrato && contratoVencido(contrato, HOJE)} />
            </dl>

        <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3 text-[11px] text-orange-100/70">
          <span title="Gerado pelo sistema. Não pode ser editado nem transferido.">ID {aluno.codigo}</span>
          <span className="flex items-center gap-2">Matrícula {matricula?.id ?? "—"} {contrato && <span className={`rounded-full px-2 py-0.5 font-semibold ${contrato.assinatura === "assinado" ? "bg-emerald-400/20 text-emerald-200" : "bg-amber-400/20 text-amber-200"}`}>contrato {contrato.assinatura}</span>}</span>
        </div>
      </div>

      <ResumoDaFicha aluno={aluno} onIr={(a) => { setAba(a); setAcao(0); setAgendarEm(undefined); setComprar(undefined); }} />

      <EtapasAluno alunoId={aluno.id} compacto />

      {(!fin.ok || !pratica.ok) && (
        <div className="space-y-1">
          {!fin.ok && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700"><Icone nome="ban" className="h-4 w-4 shrink-0" /> {fin.motivo}</p>}
          {!pratica.ok && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900"><Clock className="mr-1 inline h-4 w-4 align-text-bottom" aria-hidden /> {pratica.motivo}</p>}
        </div>
      )}


      {docs && <PainelPorCima titulo={`Documentos — ${aluno.nome}`} onFechar={() => setDocs(false)}><TabDocumentos aluno={aluno} /></PainelPorCima>}

      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 md:hidden">
          <label htmlFor="secao-ficha" className="sr-only">Seção da ficha</label>
          <select id="secao-ficha" className={`${inputCls} !rounded-2xl !py-3 font-semibold`} value={aba} onChange={(e) => { setAba(e.target.value as Aba); setAcao(0); }}>{ABAS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
        </div>
        <div className="hidden min-w-0 flex-1 md:block">
        <Abas label="Seções da ficha" value={aba} onChange={(v) => { setAba(v); setAcao(0); setAgendarEm(undefined); setComprar(undefined); }} options={ABAS.map((x) => x.id === "lancamentos" ? { ...x, label: <span className={estadoLanc === "atraso" ? "text-red-700" : estadoLanc === "quitado" ? "text-emerald-700" : ""}>{x.label}</span> } : x)} />
        </div>
        <a
          href={foneWhats ? `https://wa.me/55${foneWhats}` : undefined} target="_blank" rel="noreferrer"
          aria-label={foneWhats ? `Abrir conversa no WhatsApp com ${aluno.nome}` : "Aluno sem telefone cadastrado"} aria-disabled={!foneWhats} title={foneWhats ? `Conversar no WhatsApp: ${aluno.telefone}` : "Sem telefone cadastrado"}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#25D366] shadow-md shadow-emerald-600/25 transition hover:scale-105 hover:shadow-lg ${foneWhats ? "" : "pointer-events-none opacity-40"}`}
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6 fill-white" aria-hidden><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" /></svg>
        </a>
      </div>

      <div key={`${aba}-${acao}`}>
        {aba === "cadastro" && <TabCadastro aluno={aluno} />}
        {aba === "pratica" && <div className="space-y-4"><QuestionarioInteresse alunoId={aluno.id} usuarioId={quem.id} /><TabPratica aluno={aluno} abrirAgenda={acao > 0} modalidade={agendarEm} /></div>}
        {aba === "exames" && <TabExames aluno={aluno} abrirForm={acao > 0} />}
        {aba === "contratado" && (<div className="space-y-4"><CreditosPorModalidade aluno={aluno} onAgendar={(m) => { setAgendarEm(m); setAba("pratica"); setAcao((n) => n + 1); }} onComprar={(b) => { setComprar(b); setAba("comprar"); setAcao(0); }} onFinanceiro={() => { setAba("lancamentos"); setAcao(0); }} /><TabContratado aluno={aluno} /></div>)}
        {aba === "comprar" && <TabComprar aluno={aluno} blocoInicial={comprar} onConcluida={() => { setComprar(undefined); setAba("financeiro"); setAcao(0); }} />}
        {aba === "lancamentos" && <TabLancamentos aluno={aluno} destaque={destaque} onIr={(a) => { setAba(a); setAcao(0); }} onQuitar={(ids) => { setAQuitar(ids); setAba("financeiro"); setAcao(0); }} />}
        {aba === "financeiro" && <TabFinanceiro aluno={aluno} onPago={(vendaId) => { setDestaque(vendaId); setAba("lancamentos"); setAcao(0); }} aQuitar={aQuitar} onSairDaQuitacao={() => setAQuitar([])} onIr={(a) => { setAba(a); setAcao(0); }} />}
      </div>
    </section>
  );
}
