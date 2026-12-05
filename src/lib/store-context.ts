import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export async function getActiveStoreId(): Promise<string> {
  const user = await getCurrentUser();
  const isPlatformAdmin = user?.role === 'ADMIN';

  if (user && !isPlatformAdmin && !user.organizationId) {
    return 'no-store';
  }

  const orgFilter =
    user && !isPlatformAdmin && user.organizationId
      ? { organizationId: user.organizationId }
      : {};

  const cookieStoreId = cookies().get('mogesca_store')?.value;
  if (cookieStoreId) {
    const found = await prisma.store.findFirst({
      where: { id: cookieStoreId, active: true, ...orgFilter },
      select: { id: true },
    });
    if (found) {
      return found.id;
    }
  }

  const fallback = await prisma.store.findFirst({
    where: { active: true, ...orgFilter },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });

  return fallback?.id || 'no-store';
}
