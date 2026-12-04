import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';

export async function getActiveStoreId(): Promise<string> {
  const cookieStoreId = cookies().get('mogesca_store')?.value;
  if (cookieStoreId) {
    const found = await prisma.store.findUnique({
      where: { id: cookieStoreId },
      select: { id: true, active: true },
    });
    if (found && found.active) {
      return found.id;
    }
  }

  const fallback = await prisma.store.findFirst({
    where: { active: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });

  return fallback?.id || 'default-store';
}
