import { TopNav } from '@/components/TopNav';
import { AdminDashboardClient } from '@/components/AdminDashboardClient';

export default function AdminPage() {
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-zinc-900">
      <TopNav activePath="/admin" />
      <main>
        <AdminDashboardClient />
      </main>
    </div>
  );
}
