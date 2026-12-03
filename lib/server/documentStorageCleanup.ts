import "server-only";

import { deleteStorageFile } from "@/lib/server/neonStorage";
import { prisma } from "@/lib/prisma";

export async function cleanupDocumentStorage(
  _admin: unknown,
  auditId: string,
  bucket: string,
  path: string,
) {
  let deleteError: string | null = null;

  if (bucket && path) {
    try {
      await deleteStorageFile(path, bucket || "c1-document-uploads");
    } catch (neonErr) {
      deleteError = (neonErr instanceof Error ? neonErr.message : String(neonErr)).slice(0, 500);
    }
  }

  if (deleteError) {
    await prisma.c1DocumentDeletionAudit.update({
      where: { auditId },
      data: { storageCleanupStatus: "pending", storageCleanupError: deleteError },
    }).catch(() => {});
    return { complete: false, error: deleteError };
  }

  await prisma.c1DocumentDeletionAudit.update({
    where: { auditId },
    data: { storageCleanupStatus: "complete", storageCleanupError: null },
  }).catch(() => {});

  return { complete: true, error: null };
}
