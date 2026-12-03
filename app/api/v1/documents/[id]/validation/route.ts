import { NextResponse } from "next/server";
import { requireSession } from "@/lib/server/http";
import { canUseCcr, getCcrProfile } from "@/lib/server/authorization";
import { prisma } from "@/lib/prisma";

function timed(response: NextResponse, startedAt: number, phases: Record<string, number>) {
  const total = Math.round(performance.now() - startedAt);
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set(
    "Server-Timing",
    [...Object.entries(phases).map(([name, value]) => `${name};dur=${Math.round(value)}`), `total;dur=${total}`].join(", ")
  );
  return response;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const startedAt = performance.now();
  const authStarted = performance.now();
  const session = await requireSession();
  if (session.error) return timed(session.error, startedAt, { auth: performance.now() - authStarted });

  const profile = await getCcrProfile(null, session.user!.id, { includeOrgDetails: false });
  const authDuration = performance.now() - authStarted;
  if (!canUseCcr(profile)) {
    return timed(NextResponse.json({ error: { code: "FORBIDDEN", message: "CCR access is required." } }, { status: 403 }), startedAt, {
      auth: authDuration,
    });
  }

  const { id } = await context.params;
  const databaseStarted = performance.now();
  try {
    const doc = await prisma.c1DocumentUpload.findUnique({ where: { id } });
    if (!doc) {
      return timed(NextResponse.json({ error: { code: "NOT_FOUND", message: "Document not found." } }, { status: 404 }), startedAt, {
        auth: authDuration,
        db: performance.now() - databaseStarted,
      });
    }

    const errorsRaw = await prisma.c1DocumentValidationError.findMany({
      where: { documentId: id },
      select: { rowNumber: true, fieldName: true, errorCode: true, errorMessage: true },
      orderBy: { rowNumber: "asc" },
    });

    const databaseDuration = performance.now() - databaseStarted;
    return timed(
      NextResponse.json({
        data: {
          id: doc.id,
          file_name: doc.fileName,
          document_type: doc.documentType,
          validation_status: doc.validationStatus,
          row_count: doc.rowCount,
          valid_row_count: doc.validRowCount,
          invalid_row_count: doc.invalidRowCount,
          error_summary: doc.errorSummary,
          uploaded_at: doc.uploadedAt.toISOString(),
          processed_at: doc.processedAt ? doc.processedAt.toISOString() : null,
          errors: errorsRaw.map((e) => ({
            row_number: e.rowNumber,
            field_name: e.fieldName,
            error_code: e.errorCode,
            error_message: e.errorMessage,
          })),
        },
      }),
      startedAt,
      { auth: authDuration, db: databaseDuration }
    );
  } catch {
    return timed(NextResponse.json({ error: { code: "DATABASE_ERROR", message: "Unable to load validation result." } }, { status: 500 }), startedAt, {
      auth: authDuration,
      db: performance.now() - databaseStarted,
    });
  }
}
