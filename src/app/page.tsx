import { AdminHome } from "@/components/home/admin-home";
import { KelompokHome } from "@/components/home/kelompok-home";
import { DesaHome } from "@/components/home/desa-home";
import { requireViewer } from "@/lib/auth/current";

export default async function HomePage() {
  const viewer = await requireViewer();
  if (viewer.level === "admin") return <AdminHome viewer={viewer} />;
  return viewer.level === "kelompok" ? <KelompokHome viewer={viewer} /> : <DesaHome viewer={viewer} />;
}
