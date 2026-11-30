import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { describeSupabaseError } from "@/lib/supabaseOverdueApi";
import { deleteStorageFile } from "@/lib/server/neonStorage";
import { prisma } from "@/lib/prisma";

export async function cleanupDocumentStorage(
  admin: SupabaseClient | any,
  auditId: string,
  bucket: string,
  path: string,
) {
  let deleteError: string | null = null;

  if (bucket && path) {
    try {
      await deleteStorageFile(path, bucket || "c1-document-uploads");
    } catch (neonErr) {
      // Fallback to Supabase storage if admin client is available
      if (admin?.storage?.from) {
        const { error } = await admin.storage.from(bucket).remove([path]);
        if (error) {
          deleteError = describeSupabaseError(error).slice(0, 500);
        }
      } else {
        deleteError = (neonErr instanceof Error ? neonErr.message : String(neonErr)).slice(0, 500);
      }
    }
  }

  if (deleteError) {
    try {
      await prisma.c1DocumentDeletionAudit.update({
        where: { auditId },
        data: { storageCleanupStatus: "pending", storageCleanupError: deleteError },
      });
    } catch {
      if (admin?.from) {
        await admin
          .from("c1_document_deletion_audit")
          .update({ storage_cleanup_status: "pending", storage_cleanup_error: deleteError })
          .eq("audit_id", auditId);
      }
    }
    return { complete: false, error: deleteError };
  }

  try {
    await prisma.c1DocumentDeletionAudit.update({
      where: { auditId },
      data: { storageCleanupStatus: "complete", storageCleanupError: null },
    });
  } catch {
    if (admin?.from) {
      await admin
        .from("c1_document_deletion_audit")
        .update({ storage_cleanup_status: "complete", storage_cleanup_error: null })
        .eq("audit_id", auditId);
    }
  }

  return { complete: true, error: null };
}
