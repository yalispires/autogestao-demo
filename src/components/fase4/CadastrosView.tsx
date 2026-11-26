"use client";
import { Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Badge, Card, Chips, PageHeader, Secao, Simulado, Abas } from "@/components/ui";
import { adicionarCidade, adicionarFuncionario, adicionarLocal, adicionarTipoBloqueio, definirEmpresa, removerTipoBloqueio, tiposBloqueio, alternarUnidade, atualizarFuncionario, cidadesComUnidade, definirDistancia, definirVelocidade, removerCidade, removerLocal, todasCidades } from "@/domain/cadastro";
import { distanciaKm, fmtDuracao, duracaoViagemMin } from "@/domain/frota";
import { prepararLogo } from "@/lib/logo";
import type { Cargo, Cidade, TipoBloqueio, TipoLocal } from "@/domain/types";
import { btn2Cls, btnCls, inputCls, useStore } from "@/components/fase2/store";
import { useUsuarioAtual } from "@/components/fase3/shared";

type Aba = "locais" | "cidades" | "equipe" | "bloqueios" | "empresa" | "dados";
const CARGOS: { id: Cargo; label: string }[] = [{ id: "gestor", label: "Gestor" }, { id: "gerente", label: "Gerente" }, { id: "atendente", label: "Atendente" }, { id: "instrutor", label: "Instrutor" }];

/** Cadastros da empresa. Só gestor e gerente chegam aqui (o menu dos outros perfis não tem esta tela). */
export function CadastrosView() {
  const u = useUsuarioAtual();
  const [aba, setAba] = useState<Aba>("locais");
  const abas = [{ id: "locais" as Aba, label: "Locais de prova", icone: "clipboard-check" }, { id: "cidades" as Aba, label: "Cidades e distâncias", icone: "car" }, { id: "equipe" as Aba, label: "Funcionários", icone: "users" }, { id: "bloqueios" as Aba, label: "Tipos de bloqueio", icone: "lock" }, { id: "empresa" as Aba, label: "Empresa", icone: "landmark" }, ...(u.perfil === "gestor" ? [{ id: "dados" as Aba, label: "Dados e backup", icone: "settings" }] : [])];
  return (
    <div className="space-y-4">
      <PageHeader titulo="Cadastros" subtitulo="Locais de prova, cidades, funcionários, tipos de bloqueio e backup. Só gestor e gerente acessam." />
      <Abas label="Cadastro" value={aba} onChange={setAba} options={abas} />
      {aba === "locais" && <Locais />}
      {aba === "cidades" && <Cidades />}
      {aba === "equipe" && <Equipe />}
      {aba === "bloqueios" && <TiposBloqueio />}
      {aba === "empresa" && <Empresa />}
      {aba === "dados" && u.perfil === "gestor" && <Dados />}
    </div>
  );
}

function useAviso() {
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const out = (r: { ok: boolean; erro?: string }, t: string) => setMsg({ t: r.ok ? t : (r as { erro: string }).erro, ok: r.ok });
  const el = msg && <p role="status" className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.t}</p>;
  return { out, el };
}

function Locais() {
  const { state, run } = useStore();
  const { out, el } = useAviso();
  const [f, setF] = useState<{ tipo: TipoLocal; cidade: Cidade; nome: string }>({ tipo: "pratica", cidade: "", nome: "" });
  const cidades = todasCidades(state);
  const grupo = (tipo: TipoLocal, titulo: string) => {
    const lista = state.cadastro.locais.filter((l) => l.tipo === tipo);
    const porCidade = cidades.map((c) => ({ c, itens: lista.filter((l) => l.cidade === c) })).filter((g) => g.itens.length > 0);
    return (
      <Card title={titulo}>
        {porCidade.length === 0 && <p className="text-sm text-slate-500">Nenhum local cadastrado.</p>}
        <div className="space-y-3">
          {porCidade.map((g) => (
            <div key={g.c}>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{g.c}</p>
              <ul className="mt-1 divide-y divide-slate-100">
                {g.itens.map((l) => (
                  <li key={l.id} className="flex items-center justify-between py-1.5 text-sm">
                    <span>{l.nome}</span>
                    <button type="button" aria-label={`Remover ${l.nome}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => out(run((s) => removerLocal(s, l.id)), "Local removido.")}><Trash2 className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>
    );
  };
  return (
    <div className="space-y-4">
      {el}
      <Card title="Novo local">
        <div className="space-y-4">
          <Secao n={1} titulo="Que tipo de local?"><Chips small label="Tipo" value={f.tipo} onChange={(tipo) => setF({ ...f, tipo })} options={[{ id: "teorica", label: "Prova escrita (UAI)" }, { id: "pratica", label: "Banca prática" }]} /></Secao>
          <Secao n={2} titulo="Em qual cidade?"><Chips small label="Cidade" value={f.cidade || null} onChange={(cidade) => setF({ ...f, cidade })} options={cidades.map((c) => ({ id: c, label: c }))} /></Secao>
          <Secao n={3} titulo="Nome do local"><input className={inputCls} maxLength={60} placeholder={f.tipo === "teorica" ? "Ex.: UAI Paracatu" : "Ex.: Motopista"} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></Secao>
          <button className={btnCls} disabled={!f.cidade || f.nome.trim().length < 2} onClick={() => { const r = run((s) => adicionarLocal(s, f)); out(r, "Local cadastrado."); if (r.ok) setF({ ...f, nome: "" }); }}>Cadastrar local</button>
        </div>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">{grupo("teorica", "Provas escritas (UAI)")}{grupo("pratica", "Bancas práticas")}</div>
      <Simulado>Depois podemos reorganizar esta lista. Os locais cadastrados aparecem como botões ao marcar exame.</Simulado>
    </div>
  );
}

function Cidades() {
  const { state, run } = useStore();
  const { out, el } = useAviso();
  const [nova, setNova] = useState({ nome: "", unidade: true });
  const [vel, setVel] = useState(String(state.cadastro.velocidadeMediaKmH));
  const nomes = todasCidades(state);
  const pares = nomes.flatMap((a, i) => nomes.slice(i + 1).map((b) => ({ a, b })));
  return (
    <div className="space-y-4">
      {el}
      <Card title="Cidades">
        <ul className="divide-y divide-slate-100">
          {state.cadastro.cidades.map((c) => (
            <li key={c.nome} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="flex items-center gap-2 font-medium">{c.nome} <Badge tom={c.unidade ? "ok" : "info"}>{c.unidade ? "Tem unidade" : "Só destino"}</Badge></span>
              <span className="flex gap-2">
                <button className={btn2Cls} onClick={() => out(run((s) => alternarUnidade(s, c.nome)), c.unidade ? "Agora é só destino." : "Agora tem unidade.")}>{c.unidade ? "Não tem unidade" : "Tem unidade"}</button>
                <button className="rounded-xl border border-red-200 px-3 py-2 text-sm text-red-700 hover:bg-red-50" onClick={() => out(run((s) => removerCidade(s, c.nome)), "Cidade removida.")}>Remover</button>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4">
          <input className={`${inputCls} !w-64`} maxLength={50} placeholder="Nome da nova cidade" aria-label="Nome da nova cidade" value={nova.nome} onChange={(e) => setNova({ ...nova, nome: e.target.value })} />
          <Chips small label="Tem unidade?" value={nova.unidade ? "s" : "n"} onChange={(v) => setNova({ ...nova, unidade: v === "s" })} options={[{ id: "s", label: "Tem unidade" }, { id: "n", label: "Só destino" }]} />
          <button className={btnCls} disabled={nova.nome.trim().length < 2} onClick={() => { const r = run((s) => adicionarCidade(s, nova.nome, nova.unidade)); out(r, "Cidade cadastrada."); if (r.ok) setNova({ ...nova, nome: "" }); }}>Adicionar</button>
        </div>
      </Card>
      <Card title="Distância entre as cidades (km)">
        <p className="mb-3 text-xs text-slate-500">Digite os km de cada trecho e saia do campo (ou aperte Enter). Ida e volta valem igual. Com isso o sistema calcula o tempo médio das viagens e confere o deslocamento dos instrutores.</p>
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <label htmlFor="vel">Velocidade média</label>
          <input id="vel" className={`${inputCls} !w-20`} inputMode="numeric" value={vel} onChange={(e) => setVel(e.target.value.replace(/\D/g, "").slice(0, 3))} />
          <span>km/h</span>
          <button className={btn2Cls} onClick={() => out(run((s) => definirVelocidade(s, Number(vel))), "Velocidade média salva.")}>Salvar</button>
        </div>
        <div className="divide-y divide-slate-100">
          {pares.map(({ a, b }) => {
            const km = distanciaKm(state, a, b);
            const min = duracaoViagemMin(state, a, b);
            return (
              <div key={a + b} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>{a} ↔ {b}</span>
                <span className="flex items-center gap-2">
                  <input key={`${a}${b}${km}`} className={`${inputCls} !w-24`} inputMode="numeric" placeholder="km" aria-label={`Distância ${a} a ${b} em km`} defaultValue={km ?? ""}
                    onChange={(e) => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4); }}
                    onBlur={(e) => { const v = e.target.value ? Number(e.target.value) : null; if (v !== km) out(run((s) => definirDistancia(s, a, b, v)), "Distância salva."); }}
                    onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
                  <span className="w-28 text-xs text-slate-500">{min === null ? "não informada" : `≈ ${fmtDuracao(min)}`}</span>
                </span>
              </div>
            );
          })}
          {pares.length === 0 && <p className="py-2 text-sm text-slate-500">Cadastre ao menos duas cidades.</p>}
        </div>
      </Card>
    </div>
  );
}

function Equipe() {
  const eu = useUsuarioAtual();
  const { state, run } = useStore();
  const { out, el } = useAviso();
  const unidades = cidadesComUnidade(state);
  const [n, setN] = useState<{ nome: string; cargo: Cargo; cidade: Cidade }>({ nome: "", cargo: "instrutor", cidade: "" });
  return (
    <div className="space-y-4">
      {el}
      <Card title="Novo funcionário">
        <div className="space-y-4">
          <Secao n={1} titulo="Nome"><input className={inputCls} maxLength={60} value={n.nome} onChange={(e) => setN({ ...n, nome: e.target.value })} /></Secao>
          <Secao n={2} titulo="Cargo"><Chips small label="Cargo" value={n.cargo} onChange={(cargo) => setN({ ...n, cargo })} options={CARGOS} /></Secao>
          <Secao n={3} titulo="Unidade (cidade)"><Chips small label="Unidade" value={n.cidade || null} onChange={(cidade) => setN({ ...n, cidade })} options={unidades.map((c) => ({ id: c, label: c }))} /></Secao>
          <button className={btnCls} disabled={n.nome.trim().length < 2 || !n.cidade} onClick={() => { const r = run((s) => adicionarFuncionario(s, { ...n, usuarioId: eu.id })); out(r, "Funcionário cadastrado."); if (r.ok) setN({ ...n, nome: "" }); }}>Cadastrar</button>
        </div>
      </Card>
      {CARGOS.map((cg) => {
        const lista = state.funcionarios.filter((f) => f.cargo === cg.id);
        if (lista.length === 0) return null;
        return (
          <Card key={cg.id} title={`${cg.label}${lista.length > 1 ? "s" : ""} (${lista.length})`}>
            <ul className="divide-y divide-slate-100">
              {lista.map((f) => (
                <li key={f.id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input key={f.nome} className={`${inputCls} !w-56 ${f.ativo ? "" : "opacity-60"}`} maxLength={60} aria-label={`Nome de ${f.nome}`} defaultValue={f.nome}
                      onBlur={(e) => { if (e.target.value.trim() !== f.nome) out(run((s) => atualizarFuncionario(s, f.id, { nome: e.target.value }, eu.id)), "Nome atualizado."); }} />
                    <span className="text-xs text-slate-500">{f.unidade.replace("Unidade ", "")}</span>
                    {!f.ativo && <Badge tom="info">Inativo</Badge>}
                    <button className={btn2Cls} onClick={() => out(run((s) => atualizarFuncionario(s, f.id, { ativo: !f.ativo }, eu.id)), f.ativo ? "Funcionário desativado (histórico mantido)." : "Funcionário reativado.")}>{f.ativo ? "Desativar" : "Reativar"}</button>
                  </div>
                  {f.cargo === "instrutor" && (
                    <div>
                      <p className="mb-1 text-xs text-slate-500">Cidades onde atende (toque para marcar/desmarcar):</p>
                      <div className="flex flex-wrap gap-2">
                        {todasCidades(state).map((c) => {
                          const on = (f.cidades ?? []).includes(c);
                          return <button key={c} type="button" aria-pressed={on} className={`rounded-full border px-3 py-1 text-xs ${on ? "border-orange-600 bg-orange-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}
                            onClick={() => out(run((s) => atualizarFuncionario(s, f.id, { cidades: on ? (f.cidades ?? []).filter((x) => x !== c) : [...(f.cidades ?? []), c] }, eu.id)), "Cidades do instrutor atualizadas.")}>{c}</button>;
                        })}
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}

function Dados() {
  const { state, reset, carregarDemo, importar, exportar } = useStore();
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [confirma, setConfirma] = useState<"" | "reset" | "demo">("");
  const arq = useRef<HTMLInputElement>(null);
  const baixar = () => {
    const blob = new Blob([exportar()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `autogestao-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    URL.revokeObjectURL(url);
    setMsg({ t: "Backup baixado. Guarde o arquivo em local seguro.", ok: true });
  };
  const restaurar = async (file: File | undefined) => {
    if (!file) return;
    const erro = importar(await file.text());
    setMsg(erro ? { t: erro, ok: false } : { t: "Backup restaurado.", ok: true });
    if (arq.current) arq.current.value = "";
  };
  return (
    <div className="space-y-4">
      {msg && <p role="status" className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.t}</p>}
      <Card title="Onde ficam os dados">
        <p className="text-sm text-slate-700">Tudo que você cadastra é <strong>salvo automaticamente neste navegador</strong>, neste computador. Se limpar os dados do navegador ou trocar de computador, perde. Por isso baixe um backup de vez em quando. O banco de dados na nuvem (acesso de qualquer lugar) vem na Fase 7. Os arquivos enviados na aba Documentos da ficha ficam à parte (também neste navegador) e <strong>não entram</strong> no backup.</p>
        <p className="mt-2 text-xs text-slate-500">Hoje: {state.alunos.length} alunos · {state.funcionarios.length} funcionários · {state.cadastro.cidades.length} cidades · {state.cadastro.locais.length} locais de prova.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className={btnCls} onClick={baixar}>Baixar backup</button>
          <button className={btn2Cls} onClick={() => arq.current?.click()}>Restaurar de um backup…</button>
          <input ref={arq} type="file" accept="application/json,.json" className="hidden" aria-label="Arquivo de backup" onChange={(e) => void restaurar(e.target.files?.[0])} />
        </div>
      </Card>
      <Card title="Recomeçar">
        <p className="text-sm text-slate-600">Apaga o que está salvo e volta para uma base pronta. Faça um backup antes.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {confirma === "" && (<>
            <button className="rounded-xl border border-red-200 px-3 py-2 text-sm text-red-700 hover:bg-red-50" onClick={() => setConfirma("reset")}>Voltar à base inicial…</button>
            <button className={btn2Cls} onClick={() => setConfirma("demo")}>Carregar dados de exemplo…</button>
          </>)}
          {confirma !== "" && (<>
            <span className="self-center text-sm text-red-700">Isso apaga tudo que está salvo. Confirmar?</span>
            <button className="rounded-xl bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700" onClick={() => { if (confirma === "reset") reset(); else carregarDemo(); setConfirma(""); setMsg({ t: confirma === "reset" ? "Base inicial restaurada." : "Dados de exemplo carregados.", ok: true }); }}>Sim, apagar e recomeçar</button>
            <button className={btn2Cls} onClick={() => setConfirma("")}>Cancelar</button>
          </>)}
        </div>
      </Card>
    </div>
  );
}

const ALCANCE: { id: TipoBloqueio["alcance"]; label: string }[] = [{ id: "ambos", label: "Veículo e instrutor" }, { id: "veiculo", label: "Só veículo" }, { id: "instrutor", label: "Só instrutor" }];

/** Tipos de bloqueio usados na grade (Feriado, Manutenção, Aula em VJ...). O nome aparece dentro do horário bloqueado. */
function TiposBloqueio() {
  const { state, run } = useStore();
  const { out, el } = useAviso();
  const [f, setF] = useState<{ nome: string; alcance: TipoBloqueio["alcance"] }>({ nome: "", alcance: "ambos" });
  const lista = tiposBloqueio(state);
  const sugestoes = [...todasCidades(state).slice(1).map((c) => `Aula em ${c}`), "Reunião", "Curso do instrutor"].filter((n) => n.length <= 24 && !lista.some((x) => x.nome.toLowerCase() === n.toLowerCase())).slice(0, 6);
  return (
    <div className="space-y-4">
      {el}
      <Card title="Novo tipo de bloqueio">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
            <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Nome (aparece dentro da grade)</span><input className={inputCls} maxLength={24} placeholder="Ex.: Aula em VJ" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Vale para</span>
              <select className={inputCls} value={f.alcance} onChange={(e) => setF({ ...f, alcance: e.target.value as TipoBloqueio["alcance"] })}>{ALCANCE.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
            </label>
          </div>
          {sugestoes.length > 0 && <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">Sugestões: {sugestoes.map((s) => <button key={s} type="button" className="rounded-full border border-slate-200 px-2.5 py-1 text-slate-700 hover:bg-slate-50" onClick={() => setF({ ...f, nome: s })}>{s}</button>)}</div>}
          <button className={btnCls} disabled={f.nome.trim().length < 2} onClick={() => { const r = run((s) => adicionarTipoBloqueio(s, f)); out(r, "Tipo de bloqueio cadastrado."); if (r.ok) setF({ ...f, nome: "" }); }}>Cadastrar tipo</button>
        </div>
      </Card>
      <Card title="Tipos cadastrados">
        <ul className="divide-y divide-slate-100">
          {lista.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span><span className="font-medium uppercase text-red-600">{x.nome}</span> <span className="ml-2 text-xs text-slate-500">{ALCANCE.find((a) => a.id === x.alcance)?.label}</span></span>
              <button type="button" aria-label={`Remover ${x.nome}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => out(run((s) => removerTipoBloqueio(s, x.id)), "Tipo removido. Os horários já bloqueados continuam como estão.")}><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
          {lista.length === 0 && <li className="py-2 text-sm text-slate-500">Nenhum tipo cadastrado.</li>}
        </ul>
      </Card>
      <Simulado>Na agenda, em “Ao clicar → Bloquear / liberar”, escolha o tipo e se o bloqueio é do veículo ou do instrutor. Clicar no nome do dia bloqueia o dia inteiro (ex.: Feriado).</Simulado>
    </div>
  );
}

/** Nome e logo da empresa: aparecem no cabeçalho dos relatórios impressos (logo à esquerda, nome do sistema à direita). */
function Empresa() {
  const { state, run } = useStore();
  const u = useUsuarioAtual();
  const { out, el } = useAviso();
  const emp = state.cadastro.empresa ?? {};
  const [nome, setNome] = useState(emp.nome ?? "");
  const arq = useRef<HTMLInputElement>(null);
  const escolher = async (file: File | undefined) => {
    if (!file) return;
    try { const logo = await prepararLogo(file); out(run((s) => definirEmpresa(s, { logo, usuarioId: u.id })), "Logo salva."); } catch (e) { out({ ok: false, erro: e instanceof Error ? e.message : "Não consegui usar essa imagem." }, ""); }
    if (arq.current) arq.current.value = "";
  };
  return (
    <div className="space-y-4">
      {el}
      <Card title="Dados da empresa">
        <div className="space-y-4">
          <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Nome da empresa (aparece se não houver logo)</span><input className={inputCls} maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} onBlur={() => { if (nome.trim() !== (emp.nome ?? "")) out(run((s) => definirEmpresa(s, { nome, usuarioId: u.id })), "Nome salvo."); }} /></label>
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-600">Logo (canto esquerdo dos relatórios impressos)</span>
            <div className="flex flex-wrap items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- logo em base64 (data URL) */}
              {emp.logo ? <img src={emp.logo} alt="Logo da empresa" className="max-h-20 max-w-[16rem] rounded-lg border border-slate-200 bg-white p-2" /> : <span className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500">Nenhuma logo</span>}
              <input ref={arq} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void escolher(e.target.files?.[0])} />
              <div className="flex gap-2"><button type="button" className={btnCls} onClick={() => arq.current?.click()}>{emp.logo ? "Trocar logo" : "Enviar logo"}</button>{emp.logo && <button type="button" className={btn2Cls} onClick={() => out(run((s) => definirEmpresa(s, { logo: null, usuarioId: u.id })), "Logo removida.")}>Remover</button>}</div>
            </div>
          </div>
        </div>
      </Card>
      <Simulado>No relatório de exames, ao clicar em Imprimir abre uma nova guia com a logo no canto esquerdo e o nome do sistema no direito.</Simulado>
    </div>
  );
}
