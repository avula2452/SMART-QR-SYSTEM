import { TableOrderClient } from '@/components/TableOrderClient';

export default async function TableOrderPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  return <TableOrderClient tableSlug={slug} />;
}
