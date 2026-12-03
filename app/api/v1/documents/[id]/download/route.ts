import { NextResponse } from "next/server";
import { requireSession } from "@/lib/server/http";
import { canUseCcr, getCcrProfile } from "@/lib/server/authorization";
import { prisma } from "@/lib/prisma";
import { getSignedStorageUrl } from "@/lib/server/neonStorage";

function response(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store, max-age=0" } });
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (session.error) return session.error;
  const profile = await getCcrProfile(null, session.user!.id, { includeOrgDetails: false });
  if (!canUseCcr(profile)) return response(403, "FORBIDDEN", "CCR access is required.");

  const { id } = await context.params;
  let doc: {
    storageBucket: string;
    storagePath: string;
    validationStatus: string;
    errorSummary: string | null;
  } | null = null;

  try {
    doc = await prisma.c1DocumentUpload.findUnique({
      where: { id },
      select: {
        storageBucket: true,
        storagePath: true,
        validationStatus: true,
        errorSummary: true,
      },
    });
  } catch {
    return response(500, "DATABASE_ERROR", "Unable to load the original document.");
  }

  if (!doc) return response(404, "NOT_FOUND", "Document not found.");
  if (doc.validationStatus === "rejected") {
    const reason = doc.errorSummary ? ` Failure reason: ${doc.errorSummary}` : "";
    return response(409, "ORIGINAL_FILE_UNAVAILABLE", `The original file was not saved because this document was rejected.${reason}`);
  }

  try {
    const signedUrl = await getSignedStorageUrl(doc.storagePath, 300, doc.storageBucket || "c1-document-uploads");
    const redirect = NextResponse.redirect(signedUrl, 302);
    redirect.headers.set("Cache-Control", "no-store, max-age=0");
    return redirect;
  } catch (storageError: unknown) {
    const err = storageError as { message?: string; statusCode?: string };
    const storageMessage = String(err?.message ?? "").toLowerCase();
    const missingObject = err?.statusCode === "404" || storageMessage.includes("not found") || storageMessage.includes("nosuchkey");
    if (missingObject) return response(404, "ORIGINAL_FILE_NOT_FOUND", "The original file is not available in storage.");
    return response(500, "STORAGE_ERROR", "Unable to open the original document right now. Please try again later.");
  }
}
