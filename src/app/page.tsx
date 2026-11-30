import { TopNav } from '@/components/TopNav';
import { HomeClient } from '@/components/HomeClient';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-zinc-900">
      <TopNav activePath="/" />
      <HomeClient />
    </div>
  );
}
