import { TopNav } from '@/components/TopNav';
import { KitchenBoardClient } from '@/components/KitchenBoardClient';

export default function KitchenPage() {
  return (
    <div className="min-h-screen bg-[#FAF9F6] text-zinc-900">
      <TopNav activePath="/kitchen" />
      <main>
        <KitchenBoardClient />
      </main>
    </div>
  );
}
