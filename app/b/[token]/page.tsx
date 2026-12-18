import { TableOrderClient } from '@/components/TableOrderClient';

export default async function TablePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <TableOrderClient token={token} initialTab="menu" />;
}
