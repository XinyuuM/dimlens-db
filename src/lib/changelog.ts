// change_log 留痕（§6.4 规范 5）：所有写 Action 必写；operator=admin 的 Web 操作
import { Prisma, type ChangeAction } from "@prisma/client";

type Tx = Prisma.TransactionClient;

export async function writeChangeLog(
  tx: Tx,
  entry: {
    entityType: string;
    entityId: bigint | number;
    action: ChangeAction;
    diff?: unknown;
    batchId?: bigint | number | null;
    operator?: string | null;
  },
): Promise<void> {
  await tx.changeLog.create({
    data: {
      entityType: entry.entityType,
      entityId: BigInt(entry.entityId),
      action: entry.action,
      diff: (entry.diff ?? Prisma.JsonNull) as Prisma.InputJsonValue | typeof Prisma.JsonNull,
      batchId: entry.batchId != null ? BigInt(entry.batchId) : null,
      operator: entry.operator ?? "admin",
    },
  });
}
