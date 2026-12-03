import { NextRequest, NextResponse } from "next/server";
import { checkOrigin, requireSession } from "@/lib/server/http";
import { canUpload, getCcrProfile } from "@/lib/server/authorization";
import { cleanupDocumentStorage } from "@/lib/server/documentStorageCleanup";
import { prisma } from "@/lib/prisma";

function response(status: number, body: unknown) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store, max-age=0" } });
}

async function authorize() {
  const session = await requireSession();
  if (session.error) return { error: session.error };
  const profile = await getCcrProfile(null, session.user!.id, { includeOrgDetails: false });
  if (!canUpload(profile)) {
    return { error: response(403, { error: { code: "FORBIDDEN", message: "Only Staff users can retry document cleanup." } }) };
  }
  return { error: null };
}

export async function GET() {
  const access = await authorize();
  if (access.error) return access.error;
  try {
    const rows = await prisma.c1DocumentDeletionAudit.findMany({
      where: { storageCleanupStatus: "pending" },
      select: { auditId: true, documentId: true, fileName: true, documentType: true, deletedAt: true },
      orderBy: { deletedAt: "desc" },
      take: 25,
    });
    return response(200, {
      data: rows.map((r) => ({
        audit_id: r.auditId,
        document_id: r.documentId,
        file_name: r.fileName,
        document_type: r.documentType,
        deleted_at: r.deletedAt.toISOString(),
      })),
    });
  } catch {
    return response(500, { error: { code: "CLEANUP_LIST_FAILED", message: "Unable to load pending cleanup tasks." } });
  }
}

export async function POST(request: NextRequest) {
  const originError = checkOrigin(request);
  if (originError) return originError;
  const access = await authorize();
  if (access.error) return access.error;
  let auditId = "";
  try {
    const body = (await request.json()) as { auditId?: unknown };
    auditId = typeof body.auditId === "string" ? body.auditId : "";
  } catch {
    return response(400, { error: { code: "INVALID_REQUEST", message: "A cleanup task id is required." } });
  }
  if (!auditId) return response(400, { error: { code: "INVALID_REQUEST", message: "A cleanup task id is required." } });

  try {
    const pending = await prisma.c1DocumentDeletionAudit.findFirst({
      where: { auditId, storageCleanupStatus: "pending" },
      select: { auditId: true, storageBucket: true, storagePath: true },
    });
    if (!pending) return response(404, { error: { code: "CLEANUP_NOT_FOUND", message: "Pending cleanup task not found." } });

    const result = await cleanupDocumentStorage(null, pending.auditId, pending.storageBucket, pending.storagePath);
    return response(200, { data: { auditId, status: result.complete ? "complete" : "pending", error: result.error } });
  } catch {
    return response(500, { error: { code: "CLEANUP_LOOKUP_FAILED", message: "Unable to load cleanup task." } });
  }
}
