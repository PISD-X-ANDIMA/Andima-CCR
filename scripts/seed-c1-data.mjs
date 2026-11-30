import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("=== STARTING C1 SEEDING (NEON SERVERLESS POSTGRES) ===");

  // 1. Ensure position, department, and seed author exist
  let position = await prisma.d3Position.findFirst();
  if (!position) {
    position = await prisma.d3Position.create({
      data: {
        code: "STAFF-CCR",
        title: "Staff Credit & Collection",
      },
    });
  }

  let department = await prisma.d3Department.findFirst();
  if (!department) {
    department = await prisma.d3Department.create({
      data: {
        code: "FIN-CCR",
        name: "Finance & Collection",
      },
    });
  }

  let seedAuthor = await prisma.b2Register.findFirst({
    where: { email: "ccr.seeder@andima.co.id" },
  });

  if (!seedAuthor) {
    seedAuthor = await prisma.b2Register.create({
      data: {
        email: "ccr.seeder@andima.co.id",
        fullName: "CCR System Seeder",
        employeeId: "CCR-SEED-01",
        positionId: position.id,
        departmentId: department.id,
        resolvedRole: "STAFF",
        registrationStatus: "APPROVED",
        isActive: true,
      },
    });
    console.log("Created seed author in b2_register:", seedAuthor.id);
  } else {
    console.log("Seed author exists in b2_register:", seedAuthor.id);
  }

  // Ensure internal auth user exists for foreign key references
  const seedAuthUser = await prisma.user.upsert({
    where: { email: "ccr.seeder@andima.co.id" },
    update: {
      role: "STAFF",
      isActive: true,
    },
    create: {
      email: "ccr.seeder@andima.co.id",
      passwordHash: "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy",
      role: "STAFF",
      isActive: true,
    },
  });
  console.log("Seed auth user in users table:", seedAuthUser.id);

  // 2. Ensure baseline customers exist in a1_customers
  const customer1 = await prisma.a1Customer.upsert({
    where: { id: "00000000-0000-4000-8000-000000000001" },
    update: {
      companyName: "PT SEED INDONESIA SEJAHTERA",
      companyCode: "SEED-CUST-001",
      deletedAt: null,
    },
    create: {
      id: "00000000-0000-4000-8000-000000000001",
      companyName: "PT SEED INDONESIA SEJAHTERA",
      companyCode: "SEED-CUST-001",
      picName: "Budi Santoso",
      picPhone: "081234567890",
      createdBy: seedAuthor.id,
    },
  });

  const customer2 = await prisma.a1Customer.upsert({
    where: { id: "00000000-0000-4000-8000-000000000002" },
    update: {
      companyName: "PT SEED LOGISTIK NUSANTARA",
      companyCode: "SEED-CUST-002",
      deletedAt: null,
    },
    create: {
      id: "00000000-0000-4000-8000-000000000002",
      companyName: "PT SEED LOGISTIK NUSANTARA",
      companyCode: "SEED-CUST-002",
      picName: "Siti Rahma",
      picPhone: "081298765432",
      createdBy: seedAuthor.id,
    },
  });

  console.log("Seeded customers:", [customer1.companyCode, customer2.companyCode]);

  // 3. Seed Company Sales Report document in c1_document_uploads
  const salesDoc = await prisma.c1DocumentUpload.upsert({
    where: { storagePath: "seed/sales_report_2026.xlsx" },
    update: {
      validationStatus: "validated",
      rowCount: 3,
      validRowCount: 3,
      invalidRowCount: 0,
      processedAt: new Date(),
    },
    create: {
      fileName: "seed_sales_report_2026.xlsx",
      documentType: "COMPANY_SALES_REPORT",
      storageBucket: "c1-document-uploads",
      storagePath: "seed/sales_report_2026.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      fileSizeBytes: BigInt(2048),
      uploaderUserId: seedAuthUser.id,
      validationStatus: "validated",
      rowCount: 3,
      validRowCount: 3,
      invalidRowCount: 0,
      processedAt: new Date(),
    },
  });

  // Re-seed sales staging rows idempotently
  await prisma.c1CompanySalesStagingRow.deleteMany({
    where: { documentId: salesDoc.id },
  });

  await prisma.c1CompanySalesStagingRow.createMany({
    data: [
      {
        documentId: salesDoc.id,
        rowNumber: 1,
        periodMonth: new Date("2026-10-01"),
        customerName: customer1.companyName,
        customerId: customer1.id,
        c1CustomerId: customer1.id,
        revenue: 15000000,
        truckingCost: 8000000,
        handlingCost: 1500000,
        storageCost: 500000,
        otherOperationalCost: 200000,
        totalCost: 10200000,
      },
      {
        documentId: salesDoc.id,
        rowNumber: 2,
        periodMonth: new Date("2026-11-01"),
        customerName: customer1.companyName,
        customerId: customer1.id,
        c1CustomerId: customer1.id,
        revenue: 22000000,
        truckingCost: 11000000,
        handlingCost: 2000000,
        storageCost: 600000,
        otherOperationalCost: 400000,
        totalCost: 14000000,
      },
      {
        documentId: salesDoc.id,
        rowNumber: 3,
        periodMonth: new Date("2026-11-01"),
        customerName: customer2.companyName,
        customerId: customer2.id,
        c1CustomerId: customer2.id,
        revenue: 18500000,
        truckingCost: 9500000,
        handlingCost: 1800000,
        storageCost: 700000,
        otherOperationalCost: 500000,
        totalCost: 12500000,
      },
    ],
  });

  console.log("Seeded sales document & staging rows:", salesDoc.id);

  // 4. Seed Outstanding Report document in c1_document_uploads
  const outstandingDoc = await prisma.c1DocumentUpload.upsert({
    where: { storagePath: "seed/outstanding_report_2026.xlsx" },
    update: {
      validationStatus: "validated",
      rowCount: 2,
      validRowCount: 2,
      invalidRowCount: 0,
      processedAt: new Date(),
    },
    create: {
      fileName: "seed_outstanding_report_2026.xlsx",
      documentType: "OUTSTANDING_REPORT",
      storageBucket: "c1-document-uploads",
      storagePath: "seed/outstanding_report_2026.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      fileSizeBytes: BigInt(2048),
      uploaderUserId: seedAuthUser.id,
      validationStatus: "validated",
      rowCount: 2,
      validRowCount: 2,
      invalidRowCount: 0,
      processedAt: new Date(),
    },
  });

  // Re-seed outstanding staging rows idempotently
  await prisma.c1OutstandingStagingRow.deleteMany({
    where: { documentId: outstandingDoc.id },
  });

  await prisma.c1OutstandingStagingRow.createMany({
    data: [
      {
        documentId: outstandingDoc.id,
        rowNumber: 1,
        createDate: new Date("2026-10-01"),
        invoiceNumber: "INV-SEED-2026-001",
        customerName: customer1.companyName,
        customerId: customer1.id,
        c1CustomerId: customer1.id,
        jobNumber: "JOB-SEED-01",
        mawb: "MAWB-SEED-01",
        outstandingAmount: 5500000,
        dueDate: new Date("2026-10-31"), // overdue > 30 days
      },
      {
        documentId: outstandingDoc.id,
        rowNumber: 2,
        createDate: new Date("2026-11-01"),
        invoiceNumber: "INV-SEED-2026-002",
        customerName: customer2.companyName,
        customerId: customer2.id,
        c1CustomerId: customer2.id,
        jobNumber: "JOB-SEED-02",
        mawb: "MAWB-SEED-02",
        outstandingAmount: 8200000,
        dueDate: new Date("2026-11-20"), // overdue
      },
    ],
  });

  console.log("Seeded outstanding document & staging rows:", outstandingDoc.id);

  // 5. Refresh overdue alerts via database stored routine
  await prisma.$queryRawUnsafe("SELECT public.c1_refresh_overdue_alerts(current_date)");
  console.log("Triggered c1_refresh_overdue_alerts on Neon.");

  // 6. Seed sample follow-up log idempotently
  const existingLog = await prisma.c1FollowUpLog.findFirst({
    where: { invoiceId: "INV-SEED-2026-001" },
  });

  if (!existingLog) {
    await prisma.c1FollowUpLog.create({
      data: {
        invoiceId: "INV-SEED-2026-001",
        assignedTo: "STAFF",
        assignedBy: seedAuthor.id,
        followUpStatus: "IN_PROGRESS",
        followUpAction: "WHATSAPP_CONFIRMATION",
        notes: "Konfirmasi janji bayar via WhatsApp dengan PIC Budi Santoso.",
        promiseDate: new Date("2026-12-05"),
        updatedBy: seedAuthor.id,
      },
    });
    console.log("Seeded follow-up log for invoice INV-SEED-2026-001.");
  }

  console.log("=== SEEDING COMPLETE ===");
}

main()
  .catch((err) => {
    console.error("Seeding failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
