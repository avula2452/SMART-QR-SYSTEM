import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

function resolveDatabaseUrl(): string {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }

  const candidatePaths = [
    path.join(process.cwd(), 'prisma', 'dev.db'),
    path.resolve('prisma', 'dev.db'),
  ];
  const bundledDbPath =
    candidatePaths.find((candidate) => fs.existsSync(candidate)) ?? candidatePaths[0];

  const isVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
  let isWritable = false;

  if (!isVercel) {
    try {
      fs.accessSync(path.dirname(bundledDbPath), fs.constants.W_OK);
      if (fs.existsSync(bundledDbPath)) {
        fs.accessSync(bundledDbPath, fs.constants.W_OK);
      }
      isWritable = true;
    } catch {
      isWritable = false;
    }
  }

  if (isWritable) {
    return `file:${bundledDbPath}`;
  }

  const tmpDbPath = '/tmp/dev.db';
  if (!fs.existsSync(tmpDbPath) && fs.existsSync(bundledDbPath)) {
    fs.copyFileSync(bundledDbPath, tmpDbPath);
  }
  return `file:${tmpDbPath}`;
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: {
      db: {
        url: resolveDatabaseUrl(),
      },
    },
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
