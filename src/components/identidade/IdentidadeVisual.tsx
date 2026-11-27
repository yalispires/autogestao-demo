"use client";
// Configurações > Empresa > Identidade visual. Enquanto a pessoa escolhe, o sistema inteiro mostra as cores (nada é
// salvo antes do botão). Sair da tela sem salvar volta ao que estava.
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Palette, Upload } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { Aviso, btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";
import { verPrevia } from "@/components/TemaDaEmpresa";
import { definirEmpresa } from "@/domain/cadastro";
import { CORES_PADRAO, avisosDasCores, coresPrincipais, identidadeDe, normalizarHex, podeEditarIdentidade, salvarIdentidade, variaveisDaIdentidade } from "@/domain/identidade";
import { HOJE } from "@/domain/relogio";
import { coresDaImagem, prepararLogo } from "@/lib/logo";

const rot = "mb-1 block text-sm font-medium text-slate-700";

function CampoCor({ nome, ajuda, valor, onChange, disabled }: { nome: string; ajuda: string; valor: string; onChange: (v: string) => void; disabled: boolean }) {
  const [texto, setTexto] = useState(valor);
  const [anterior, setAnterior] = useState(valor);
  if (anterior !== valor) { setAnterior(valor); if (normalizarHex(texto) !== valor) setTexto(valor); }
  const invalido = !normalizarHex(texto);
  return (
    <fieldset className="min-w-0">
      <legend className={rot}>{nome}</legend>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={`${nome}: seletor visual`} disabled={disabled} value={valor.toLowerCase()} onChange={(e) => { const c = normalizarHex(e.target.value)!; setTexto(c); onChange(c); }} className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-slate-300 bg-white p-1" />
        <input className={`${inputCls} !w-32 font-semibold uppercase tabular-nums`} aria-label={`${nome}: código HEX`} aria-invalid={invalido} disabled={disabled} spellCheck={false} autoComplete="off" maxLength={7} value={texto} onChange={(e) => { setTexto(e.target.value); const c = normalizarHex(e.target.value); if (c && e.target.value.replace("#", "").length === 6) onChange(c); }} onBlur={() => { const c = normalizarHex(texto); if (c) { setTexto(c); onChange(c); } }} />
      </div>
      <p className={`mt-1 text-xs ${invalido ? "text-red-700" : "text-slate-500"}`}>{invalido ? "Use o formato #RRGGBB, como #F97316." : ajuda}</p>
    </fieldset>
  );
}

/** Miniatura do sistema com as cores escolhidas (as de situação ficam iguais de propósito). */
function Miniatura({ cores, nome, logo }: { cores: { primaria: string; secundaria: string }; nome: string; logo?: string }) {
  const vars = useMemo(() => variaveisDaIdentidade(cores) as React.CSSProperties, [cores]);
  return (
    <section aria-label="Pré-visualização" style={vars} className="overflow-hidden rounded-2xl border border-slate-200 bg-[var(--fundo)] text-sm">
      <div className="flex">
        <div aria-hidden className="w-36 shrink-0 space-y-1 border-r border-slate-200 bg-white p-2">
          <div className="mb-2 flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo em base64 (data URL) */}
            {logo ? <img src={logo} alt="" width={28} height={28} className="h-7 w-7 object-contain" /> : <span className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--marca-700)] text-[11px] font-bold text-white">AG</span>}
            <span className="truncate text-xs font-bold text-[var(--apoio-800)]">{nome || "AutoGestão"}</span>
          </div>
          <p className="rounded-lg bg-[var(--marca-100)] px-2 py-1.5 text-xs font-semibold text-[var(--marca-800)]">Visão geral</p>
          <p className="px-2 py-1.5 text-xs text-slate-600">Agenda</p>
          <p className="px-2 py-1.5 text-xs text-slate-600">Financeiro</p>
        </div>
        <div className="min-w-0 flex-1 space-y-3 p-3">
          <p className="rounded-xl bg-[var(--apoio-800)] px-3 py-2 text-sm font-bold text-white">Cartão do aluno</p>
          <p className="text-lg font-bold text-[var(--apoio-800)]">Meu dia</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-xl bg-[var(--marca-700)] px-3 py-1.5 text-xs font-semibold text-white">Novo orçamento</span>
            <span className="border-b-2 border-[var(--marca-600)] px-1 pb-1 text-xs font-semibold text-[var(--marca-700)]">Aba ativa</span>
            <span className="text-xs font-semibold text-[var(--marca-700)] underline">Ver detalhes</span>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <p className="text-xs text-slate-600">Meta de vendas</p>
            <p className="text-2xl font-bold tabular-nums text-slate-900">R$&nbsp;8.300,00</p>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full w-2/3 rounded-full bg-[var(--marca-600)]" /></div>
          </div>
          <p className="flex flex-wrap gap-1.5"><Badge tom="ok">Pago</Badge><Badge tom="media">Aguardando</Badge><Badge tom="alta">Vencido</Badge></p>
        </div>
      </div>
    </section>
  );
}

export function IdentidadeVisual() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const pode = podeEditarIdentidade(state, u.id);
  const atual = identidadeDe(state);
  const empresa = state.cadastro.empresa ?? {};
  const [cores, setCores] = useState({ primaria: atual.primaria, secundaria: atual.secundaria });
  const [nome, setNome] = useState(empresa.nome ?? "");
  const [logo, setLogo] = useState<string | undefined>(empresa.logo);
  const [sugestoes, setSugestoes] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ t: string; ok: boolean }>({ t: "", ok: false });
  const [confirmando, setConfirmando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const coresMudaram = cores.primaria !== atual.primaria || cores.secundaria !== atual.secundaria;
  const mudou = coresMudaram || nome.trim() !== (empresa.nome ?? "") || logo !== empresa.logo;
  const avisos = avisosDasCores(cores.primaria, cores.secundaria);

  useEffect(() => { verPrevia(coresMudaram ? cores : null); return () => verPrevia(null); }, [cores, coresMudaram]);
  useEffect(() => {
    let vivo = true;
    void (logo ? coresDaImagem(logo) : Promise.resolve([] as number[])).then((px) => { if (vivo) setSugestoes(coresPrincipais(px)); }).catch(() => { if (vivo) setSugestoes([]); });
    return () => { vivo = false; };
  }, [logo]);
  useEffect(() => {
    if (!mudou) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [mudou]);

  const escolherLogo = async (f: File | undefined) => {
    if (!f) return;
    try { setLogo(await prepararLogo(f)); setMsg({ t: "Logomarca carregada. Confira a pré-visualização e salve.", ok: true }); }
    catch (e) { setMsg({ t: e instanceof Error ? e.message : "Não consegui usar essa imagem.", ok: false }); }
    if (arquivo.current) arquivo.current.value = "";
  };
  const salvar = () => {
    const r = run((s) => {
      const a = definirEmpresa(s, { nome, logo: logo ?? null, usuarioId: u.id });
      return a.ok ? salvarIdentidade(a.state, { cores, usuarioId: u.id, hoje: HOJE }) : a;
    });
    setMsg(r.ok ? { t: "Personalização salva. Vale para todos os perfis desta empresa.", ok: true } : { t: r.erro, ok: false });
  };
  const restaurar = () => {
    const r = run((s) => salvarIdentidade(s, { cores: null, usuarioId: u.id, hoje: HOJE }));
    if (r.ok) setCores({ ...CORES_PADRAO });
    setConfirmando(false);
    setMsg(r.ok ? { t: "Cores originais do AutoGestão restauradas. A logomarca e o nome foram mantidos.", ok: true } : { t: r.erro, ok: false });
  };

  return (
    <Card title="Identidade visual">
      <p className="mb-4 max-w-2xl text-sm text-slate-600">As cores e a logomarca desta empresa aparecem para todos os perfis dela. Verde, vermelho e âmbar não mudam: continuam indicando confirmação, atraso e atenção.</p>
      {!pode && <p className="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Só o gestor, ou quem ele autorizar, altera a identidade visual.</p>}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start">
        <div className="space-y-5">
          <div>
            <span className={rot}>Logomarca</span>
            <div className="flex flex-wrap items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- logo em base64 (data URL) */}
              {logo ? <img src={logo} alt="Logomarca da empresa" width={200} height={72} className="h-[72px] w-auto max-w-[14rem] rounded-xl border border-slate-200 bg-white object-contain p-2" /> : <span className="rounded-xl border border-dashed border-slate-300 px-5 py-5 text-sm text-slate-500">Sem logomarca</span>}
              <input ref={arquivo} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Arquivo da logomarca" onChange={(e) => void escolherLogo(e.target.files?.[0])} />
              <button type="button" className={btn2Cls} disabled={!pode} onClick={() => arquivo.current?.click()}><Upload className="h-4 w-4" aria-hidden /> {logo ? "Trocar logomarca" : "Enviar logomarca"}</button>
              {logo && <button type="button" className="text-sm font-semibold text-slate-600 underline" disabled={!pode} onClick={() => setLogo(undefined)}>Remover</button>}
            </div>
            {sugestoes.length > 0 && (
              <div className="mt-3">
                <p className="mb-1.5 text-sm font-medium text-slate-700">Cores encontradas na logomarca</p>
                <ul className="flex flex-wrap gap-2">
                  {sugestoes.map((c) => (
                    <li key={c} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1.5 pl-2 pr-1.5">
                      <span aria-hidden className="h-6 w-6 rounded-lg ring-1 ring-inset ring-slate-900/10" style={{ background: c }} />
                      <span className="text-xs font-semibold tabular-nums">{c}</span>
                      {(["primaria", "secundaria"] as const).map((k) => <button key={k} type="button" disabled={!pode} aria-pressed={cores[k] === c} aria-label={`Usar ${c} como cor ${k === "primaria" ? "primária" : "secundária"}`} onClick={() => setCores({ ...cores, [k]: c })} className="min-h-8 rounded-lg border border-slate-200 px-2 text-xs font-semibold text-slate-700 hover:border-orange-400 aria-pressed:border-orange-600 aria-pressed:bg-orange-100 aria-pressed:text-orange-800">{k === "primaria" ? "Primária" : "Secundária"}</button>)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <label className="block max-w-md"><span className={rot}>Nome comercial da empresa</span><input className={inputCls} maxLength={60} autoComplete="organization" disabled={!pode} placeholder="Ex.: Autoescola Pinheirense…" value={nome} onChange={(e) => setNome(e.target.value)} /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoCor nome="Cor primária" ajuda="Botões, menu selecionado, abas e destaques." valor={cores.primaria} disabled={!pode} onChange={(primaria) => setCores((c) => ({ ...c, primaria }))} />
            <CampoCor nome="Cor secundária" ajuda="Títulos e blocos institucionais." valor={cores.secundaria} disabled={!pode} onChange={(secundaria) => setCores((c) => ({ ...c, secundaria }))} />
          </div>
          {avisos.length > 0 && <ul className="space-y-1 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900" aria-live="polite">{avisos.map((a) => <li key={a}>{a}</li>)}</ul>}
          <Aviso msg={msg.t} ok={msg.ok} />
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
            <button type="button" className={btnCls} disabled={!pode || !mudou} onClick={salvar}><Check className="h-4 w-4" aria-hidden /> Salvar personalização</button>
            <button type="button" className={btn2Cls} disabled={!mudou} onClick={() => { setCores({ primaria: atual.primaria, secundaria: atual.secundaria }); setNome(empresa.nome ?? ""); setLogo(empresa.logo); setMsg({ t: "", ok: false }); }}>Descartar mudanças</button>
            {confirmando ? (
              <span className="flex flex-wrap items-center gap-2 text-sm">Voltar às cores originais? <button type="button" className={btn2Cls} onClick={restaurar}>Sim, restaurar</button><button type="button" className="text-sm underline" onClick={() => setConfirmando(false)}>Manter</button></span>
            ) : <button type="button" className="ml-auto text-sm font-semibold text-slate-600 underline underline-offset-4" disabled={!pode || (!atual.personalizada && !coresMudaram)} onClick={() => setConfirmando(true)}>Restaurar padrão AutoGestão</button>}
          </div>
        </div>
        <div className="space-y-2 lg:sticky lg:top-20">
          <p className="flex items-center gap-2 text-sm font-medium text-slate-700"><Palette className="h-4 w-4 text-orange-700" aria-hidden /> Pré-visualização</p>
          <Miniatura cores={cores} nome={nome.trim()} logo={logo} />
          <p className="text-xs text-slate-500">{mudou ? "Ainda não salvo. O sistema inteiro já mostra as cores para você conferir." : atual.personalizada ? "Estas são as cores salvas desta empresa." : "Esta empresa usa as cores originais do AutoGestão."}</p>
        </div>
      </div>
    </Card>
  );
}
