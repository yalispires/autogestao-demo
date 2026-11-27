import { TemaDaEmpresa } from "@/components/TemaDaEmpresa";
import { notFound } from "next/navigation";
import { StoreProvider } from "@/components/fase2/store";
import { AppShell } from "@/components/AppShell";
import { isPerfil, perfis } from "@/lib/profiles";

export function generateStaticParams() {
  return Object.keys(perfis).map((perfil) => ({ perfil }));
}

export default async function PerfilLayout({ children, params }: LayoutProps<"/[perfil]">) {
  const { perfil } = await params;
  if (!isPerfil(perfil)) notFound();
  return (
    <StoreProvider>
      <TemaDaEmpresa />
      <AppShell perfil={perfis[perfil]}>{children}</AppShell>
    </StoreProvider>
  );
}
