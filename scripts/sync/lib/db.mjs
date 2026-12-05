// 脚本专用 Prisma client：与 Web 共用同一库与 .env 中的 DATABASE_URL
import { PrismaClient } from '@prisma/client'

export function createDb() {
  return new PrismaClient({ log: ['error'] })
}
