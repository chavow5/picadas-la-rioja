import { Suspense } from "react";
import { PublicPortal } from "@/components/PublicPortal";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] text-slate-500 text-sm">
          Cargando Picadas La Rioja...
        </div>
      }
    >
      <PublicPortal />
    </Suspense>
  );
}
