import { Suspense } from "react";
import { AdminDashboard } from "@/components/AdminDashboard";

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] text-slate-500 text-sm">
          Cargando panel de gestión interna...
        </div>
      }
    >
      <AdminDashboard />
    </Suspense>
  );
}
