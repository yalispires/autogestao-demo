import { Briefcase, ChevronRight, GraduationCap, ShieldCheck, UserCog, Users } from "lucide-react";
import Link from "next/link";
import { perfis, type PerfilId } from "@/lib/profiles";

const ICONES: Record<PerfilId, typeof Users> = { gestor: ShieldCheck, gerente: Briefcase, atendente: Users, instrutor: UserCog, aluno: GraduationCap };

export default function Home() {
  return (
    <div className="min-h-screen">
      <section className="relative overflow-hidden bg-slate-900 px-5 pb-28 pt-12 text-white">
        <div className="relative mx-auto max-w-4xl">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-600 text-base font-bold">AG</span>
            <span className="text-xl font-bold tracking-tight">Auto<span className="text-orange-300">Gestão</span></span>
          </div>
          <h1 className="mt-10 max-w-xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Sua autoescola, <span className="text-orange-300">simples de gerir.</span></h1>
          <p className="mt-4 max-w-lg text-base text-orange-100/80">Matrículas, agenda, financeiro, exames e frota em um só lugar, com poucos cliques.</p>
        </div>
      </section>

      <main className="relative z-10 mx-auto -mt-16 max-w-4xl px-5 pb-16">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-orange-200">Entrar como</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.values(perfis).map((p) => {
            const I = ICONES[p.id];
            return (
              <Link key={p.id} href={`/${p.id}/painel`} className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-900/[0.04] transition hover:-translate-y-1 hover:shadow-xl hover:ring-orange-300/60">
                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-orange-700`}><I className="h-6 w-6" aria-hidden /></span>
                <span className="min-w-0 flex-1"><span className="block font-semibold text-slate-900">{p.nome}</span><span className="mt-0.5 block text-sm leading-snug text-slate-500">{p.descricao}</span></span>
                <ChevronRight className="h-5 w-5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-orange-500" aria-hidden />
              </Link>
            );
          })}
        </div>
        <p className="mt-6 rounded-2xl bg-amber-50/80 px-4 py-3 text-xs leading-relaxed text-amber-900 ring-1 ring-amber-200/70">Este seletor existe <strong>só na versão de testes</strong>. No sistema real não haverá seletor: o login identificará usuário, empresa, unidade e perfil automaticamente.</p>
      </main>
    </div>
  );
}
