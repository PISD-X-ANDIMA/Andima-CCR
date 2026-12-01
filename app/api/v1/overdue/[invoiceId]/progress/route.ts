import { NextRequest, NextResponse } from "next/server";
import { apiError, checkOrigin, requireSession } from "@/lib/server/http";
import { getCcrProfile, canUseCcr } from "@/lib/server/authorization";
import { createAdminClient } from "@/lib/server/admin";
import { uploadStorageFile, getSignedStorageUrl } from "@/lib/server/neonStorage";
import {
  recordFollowUpProgressInSupabase,
  updateFollowUpProgressInSupabase,
  deleteFollowUpProgressInSupabase,
} from "@/lib/supabaseOverdueApi";

export async function POST(req: NextRequest, context: { params: Promise<{ invoiceId: string }> }) {
  const session = await requireSession();
  if (session.error) return session.error;
  const originError = checkOrigin(req);
  if (originError) return originError;

  const profile = await getCcrProfile(session.client, session.user!.id);
  if (!canUseCcr(profile)) {
    return apiError("You are not allowed to update overdue follow-up progress.", 403, "FORBIDDEN");
  }
  if (profile?.resolved_role === "MANAGEMENT") {
    return apiError("Management role cannot create follow-up logs. Only assigned Staff can submit follow-up progress.", 403, "FORBIDDEN");
  }

  try {
    const { invoiceId } = await context.params;
    const cleanInvoiceId = invoiceId.trim();

    let followUpStatus = "in_progress";
    let followUpAction: string | null = null;
    let promiseDate: string | null = null;
    let notes: string | null = null;
    let attachmentUrl: string | null = null;
    let paymentAmount: number | null = null;

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      followUpStatus = ((formData.get("followUpStatus") as string) || "in_progress").trim().toLowerCase();
      followUpAction = (formData.get("followUpAction") as string) || null;
      promiseDate = (formData.get("promiseDate") as string) || null;
      notes = (formData.get("notes") as string) || null;
      const rawPayment = formData.get("paymentAmount") || formData.get("payment_amount");
      if (rawPayment) {
        const parsed = Number(rawPayment);
        if (!Number.isNaN(parsed)) paymentAmount = parsed;
      }

      const file = formData.get("file") as File | null;
      if (file && file.size > 0) {
        if (file.size > 5 * 1024 * 1024) {
          return apiError("Lampiran bukti maksimal 5MB.", 422, "FILE_TOO_LARGE");
        }
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const storagePath = `evidence/${cleanInvoiceId}/${crypto.randomUUID()}-${safeName}`;
        const buffer = Buffer.from(await file.arrayBuffer());

        try {
          await uploadStorageFile(storagePath, buffer, file.type || "application/octet-stream", "c1-document-uploads");
          attachmentUrl = await getSignedStorageUrl(storagePath, 60 * 60 * 24 * 30, "c1-document-uploads");
        } catch (storageErr) {
          // Fallback to Supabase Storage if configured
          try {
            const admin = createAdminClient();
            const { error: uploadError } = await admin.storage
              .from("c1-document-uploads")
              .upload(storagePath, buffer, {
                contentType: file.type || "application/octet-stream",
                upsert: false,
              });

            if (uploadError) {
              console.error("Failed to upload evidence file", uploadError);
              return apiError("Gagal mengunggah bukti progress.", 500, "UPLOAD_FAILED");
            }

            const { data: signedData } = await admin.storage
              .from("c1-document-uploads")
              .createSignedUrl(storagePath, 60 * 60 * 24 * 30);

            attachmentUrl = signedData?.signedUrl ?? storagePath;
          } catch {
            return apiError("Gagal mengunggah bukti progress.", 500, "UPLOAD_FAILED");
          }
        }
      }
    } else {
      const body = (await req.json()) as {
        followUpStatus?: string;
        followUpAction?: string;
        promiseDate?: string;
        notes?: string;
        attachmentUrl?: string;
        paymentAmount?: number | string;
        payment_amount?: number | string;
      };
      followUpStatus = (body.followUpStatus || "in_progress").trim().toLowerCase();
      followUpAction = body.followUpAction || null;
      promiseDate = body.promiseDate || null;
      notes = body.notes || null;
      attachmentUrl = body.attachmentUrl || null;
      const rawPayment = body.paymentAmount ?? body.payment_amount;
      if (rawPayment !== undefined && rawPayment !== null) {
        const parsed = Number(rawPayment);
        if (!Number.isNaN(parsed)) paymentAmount = parsed;
      }
    }

    const assignedTo = profile?.full_name || profile?.employee_id || "STAFF";

    const result = await recordFollowUpProgressInSupabase({
      invoiceId: cleanInvoiceId,
      followUpStatus,
      followUpAction,
      promiseDate,
      notes,
      attachmentUrl,
      paymentAmount,
      updatedBy: session.user!.id,
      assignedTo,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error) {
    console.error("Failed to record follow-up progress", error);
    return apiError("Unable to save follow-up progress.", 500, "FOLLOW_UP_FAILED");
  }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ invoiceId: string }> }) {
  const session = await requireSession();
  if (session.error) return session.error;
  const originError = checkOrigin(req);
  if (originError) return originError;

  const profile = await getCcrProfile(session.client, session.user!.id);
  if (!canUseCcr(profile)) {
    return apiError("You are not allowed to update overdue follow-up progress.", 403, "FORBIDDEN");
  }
  if (profile?.resolved_role === "MANAGEMENT") {
    return apiError("Management role cannot edit follow-up logs. Management may only reassign PIC.", 403, "FORBIDDEN");
  }

  try {
    const { invoiceId } = await context.params;
    const cleanInvoiceId = invoiceId.trim();

    let assignmentId = "";
    let followUpStatus: string | undefined = undefined;
    let followUpAction: string | null | undefined = undefined;
    let promiseDate: string | null | undefined = undefined;
    let notes: string | null | undefined = undefined;
    let attachmentUrl: string | null | undefined = undefined;
    let paymentAmount: number | null | undefined = undefined;

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      assignmentId = (formData.get("assignmentId") as string) || (formData.get("assignment_id") as string) || "";
      if (formData.has("followUpStatus")) followUpStatus = String(formData.get("followUpStatus") || "").trim().toLowerCase();
      if (formData.has("followUpAction")) followUpAction = (formData.get("followUpAction") as string) || null;
      if (formData.has("promiseDate")) promiseDate = (formData.get("promiseDate") as string) || null;
      if (formData.has("notes")) notes = (formData.get("notes") as string) || null;
      if (formData.has("paymentAmount") || formData.has("payment_amount")) {
        const raw = formData.get("paymentAmount") || formData.get("payment_amount");
        const parsed = Number(raw);
        paymentAmount = !Number.isNaN(parsed) ? parsed : 0;
      }

      const file = formData.get("file") as File | null;
      if (file && file.size > 0) {
        if (file.size > 5 * 1024 * 1024) {
          return apiError("Lampiran bukti maksimal 5MB.", 422, "FILE_TOO_LARGE");
        }
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const storagePath = `evidence/${cleanInvoiceId}/${crypto.randomUUID()}-${safeName}`;
        const buffer = Buffer.from(await file.arrayBuffer());

        try {
          await uploadStorageFile(storagePath, buffer, file.type || "application/octet-stream", "c1-document-uploads");
          attachmentUrl = await getSignedStorageUrl(storagePath, 60 * 60 * 24 * 30, "c1-document-uploads");
        } catch (storageErr) {
          // Fallback to Supabase Storage if configured
          try {
            const admin = createAdminClient();
            const { error: uploadError } = await admin.storage
              .from("c1-document-uploads")
              .upload(storagePath, buffer, {
                contentType: file.type || "application/octet-stream",
                upsert: false,
              });

            if (uploadError) {
              console.error("Failed to upload evidence file", uploadError);
              return apiError("Gagal mengunggah bukti progress.", 500, "UPLOAD_FAILED");
            }

            const { data: signedData } = await admin.storage
              .from("c1-document-uploads")
              .createSignedUrl(storagePath, 60 * 60 * 24 * 30);

            attachmentUrl = signedData?.signedUrl ?? storagePath;
          } catch {
            return apiError("Gagal mengunggah bukti progress.", 500, "UPLOAD_FAILED");
          }
        }
      }
    } else {
      const body = (await req.json()) as {
        assignmentId?: string;
        assignment_id?: string;
        followUpStatus?: string;
        followUpAction?: string;
        promiseDate?: string;
        notes?: string;
        attachmentUrl?: string;
        paymentAmount?: number | string;
        payment_amount?: number | string;
      };
      assignmentId = body.assignmentId || body.assignment_id || "";
      if (body.followUpStatus !== undefined) followUpStatus = String(body.followUpStatus || "").trim().toLowerCase();
      if (body.followUpAction !== undefined) followUpAction = body.followUpAction || null;
      if (body.promiseDate !== undefined) promiseDate = body.promiseDate || null;
      if (body.notes !== undefined) notes = body.notes || null;
      if (body.attachmentUrl !== undefined) attachmentUrl = body.attachmentUrl || null;
      const rawPayment = body.paymentAmount ?? body.payment_amount;
      if (rawPayment !== undefined && rawPayment !== null) {
        const parsed = Number(rawPayment);
        paymentAmount = !Number.isNaN(parsed) ? parsed : 0;
      }
    }

    if (!assignmentId) {
      return apiError("Assignment ID wajib disertakan untuk update.", 400, "MISSING_ASSIGNMENT_ID");
    }

    const admin = createAdminClient();
    const { data: existingAsg } = await admin
      .from("c1_follow_up_logs")
      .select("assigned_by")
      .eq("log_id", assignmentId)
      .maybeSingle();

    if (!existingAsg) return apiError("Follow-up log not found.", 404, "NOT_FOUND");
    if (existingAsg.assigned_by !== session.user!.id) {
      return apiError("Anda hanya dapat mengedit log yang Anda buat sendiri.", 403, "FORBIDDEN");
    }

    const result = await updateFollowUpProgressInSupabase({
      assignmentId,
      invoiceId: cleanInvoiceId,
      followUpStatus,
      followUpAction,
      promiseDate,
      notes,
      attachmentUrl,
      paymentAmount,
      updatedBy: session.user!.id,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error) {
    console.error("Failed to update follow-up progress", error);
    return apiError("Unable to update follow-up progress.", 500, "UPDATE_FAILED");
  }
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ invoiceId: string }> }) {
  const session = await requireSession();
  if (session.error) return session.error;
  const originError = checkOrigin(req);
  if (originError) return originError;

  const profile = await getCcrProfile(session.client, session.user!.id);
  if (!canUseCcr(profile)) {
    return apiError("You are not allowed to delete overdue follow-up progress.", 403, "FORBIDDEN");
  }
  if (profile?.resolved_role === "MANAGEMENT") {
    return apiError("Management role cannot delete follow-up logs.", 403, "FORBIDDEN");
  }

  try {
    const { invoiceId } = await context.params;
    const cleanInvoiceId = invoiceId.trim();

    let assignmentId = req.nextUrl.searchParams.get("assignmentId") || req.nextUrl.searchParams.get("assignment_id") || "";

    if (!assignmentId) {
      try {
        const body = await req.json();
        assignmentId = body?.assignmentId || body?.assignment_id || "";
      } catch {
        // body may be empty if passed as query parameter
      }
    }

    if (!assignmentId) {
      return apiError("Assignment ID is required to delete.", 400, "MISSING_ASSIGNMENT_ID");
    }

    const admin = createAdminClient();
    const { data: existingAsg } = await admin
      .from("c1_follow_up_logs")
      .select("assigned_by")
      .eq("log_id", assignmentId)
      .maybeSingle();

    if (!existingAsg) return apiError("Follow-up log not found.", 404, "NOT_FOUND");
    if (existingAsg.assigned_by !== session.user!.id) {
      return apiError("Anda hanya dapat menghapus log yang Anda buat sendiri.", 403, "FORBIDDEN");
    }

    const result = await deleteFollowUpProgressInSupabase({
      assignmentId,
      invoiceId: cleanInvoiceId,
      updatedBy: session.user!.id,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error) {
    console.error("Failed to delete follow-up progress", error);
    return apiError("Unable to delete follow-up progress.", 500, "DELETE_FAILED");
  }
}

