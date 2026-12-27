import { Prisma } from "../generated/prisma/client.js";

const SERIALIZABLE_CONFLICT_CODE = ["P2034", "P2039"];

function isSerializableConflict(error: unknown): boolean {
  if (error instanceof Error && error.name === "DriverAdapterError") {
    return (error.cause as { kind?: string } | undefined)?.kind === "TransactionWriteConflict";
  }
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    SERIALIZABLE_CONFLICT_CODE.includes(error.code)
  );
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withSerializableRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let attempt = 0;

  for (;;) {
    try {
      return await fn();
    } catch (error) {
      if (!isSerializableConflict(error) || attempt >= retries) {
        throw error;
      }
      attempt += 1;
      const backoff = 50 + Math.floor(Math.random() * 50);
      await delay(backoff);
    }
  }
}
