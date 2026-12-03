import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const indonesianTranslations = fs.readFileSync(path.join(rootDir, "lib/i18n/id.ts"), "utf8");

test("Indonesian logout label is Keluar", () => {
  assert.match(indonesianTranslations, /"logout": "Keluar"/);
});

test("Header component implements unified tribe navbar layout and burger button", () => {
  const headerContent = fs.readFileSync(path.join(rootDir, "components/Header.tsx"), "utf8");

  // 1. Burger button compartment and styling
  assert.match(headerContent, /id="burgerBtn"/);
  assert.match(headerContent, /bg-\[#3B6FF5\]/);
  assert.match(headerContent, /toggleSidebar/);

  // 2. Title and breadcrumb
  assert.match(headerContent, /Andima CCR/);
  assert.match(headerContent, /id="breadcrumbLabel"/);

  // 3. Language switcher and notification compartment
  assert.match(headerContent, /switchToEnglish/);
  assert.match(headerContent, /switchToIndonesian/);
  assert.match(headerContent, /id="notifBtn"/);
  assert.match(headerContent, /id="notifBadge"/);
  assert.match(headerContent, /id="notifDropdown"/);

  // 4. HeaderAccount integration
  assert.match(headerContent, /<HeaderAccount \/>/);
});

test("HeaderAccount implements tribe profile avatar and role typography", () => {
  const accountContent = fs.readFileSync(path.join(rootDir, "components/headeraccount.tsx"), "utf8");

  // Avatar with #DBEAFE
  assert.match(accountContent, /bg-\[#DBEAFE\]/);
  assert.match(accountContent, /border-\[#BFDBFE\]/);

  // Typography for name and role
  assert.match(accountContent, /text-\[#121B2E\]/);
  assert.match(accountContent, /text-\[#64748B\]/);
});

test("Sidebar implements tribe color scheme, ANDIMA logo image, active state, and collapse", () => {
  const sidebarContent = fs.readFileSync(path.join(rootDir, "components/sidebar.tsx"), "utf8");

  // 1. Dark Navy background & collapse transition
  assert.match(sidebarContent, /bg-\[#0F2342\]/);
  assert.match(sidebarContent, /isCollapsed/);
  assert.match(sidebarContent, /md:w-0/);

  // 2. ANDIMA Logo Image linking to landing page /
  assert.match(sidebarContent, /\/images\/Logo ANDIMA\.png/);
  assert.match(sidebarContent, /alt="Logo ANDIMA"/);
  assert.match(sidebarContent, /href="\/"/);

  // 3. CCR Menu button and submenu styling (without Position / Role badge pill)
  assert.match(sidebarContent, /id="ccrToggleBtn"/);
  assert.match(sidebarContent, /bg-\[#0550D7\]/);
  assert.match(sidebarContent, /bg-\[#263B5E\]/);
  assert.match(sidebarContent, /bg-\[#B0C6D4\]/);
  assert.match(sidebarContent, /bg-\[#14B8A6\]/);
  assert.doesNotMatch(sidebarContent, /A1 CRM Position \/ Role Badge Pill/);

  // 4. Red pill logout button with direct signout
  assert.match(sidebarContent, /id="logoutBtn"/);
  assert.match(sidebarContent, /border-\[#D92D43\]/);
  assert.match(sidebarContent, /text-\[#D92D43\]/);
  assert.match(sidebarContent, /handleSignOut/);
  assert.doesNotMatch(sidebarContent, /requestLogout/);

  // 5. All CCR navigation items present
  assert.match(sidebarContent, /\/sales-overview/);
  assert.match(sidebarContent, /\/uploaded-documents/);
  assert.match(sidebarContent, /\/customer-analytics/);
  assert.match(sidebarContent, /\/overdue-alert/);
});

test("AppShell integrates SidebarProvider and responsive drawer/collapse padding", () => {
  const appshellContent = fs.readFileSync(path.join(rootDir, "components/appshell.tsx"), "utf8");

  assert.match(appshellContent, /<SidebarProvider>/);
  assert.match(appshellContent, /md:pl-0/);
  assert.match(appshellContent, /md:pl-\[250px\]/);
  assert.match(appshellContent, /closeMobileSidebar/);
});

test("FollowUpFormSkeleton is used in create and edit routes and views to eliminate blank screens", () => {
  // 1. Skeleton component exists and has rich structure
  const skeletonContent = fs.readFileSync(path.join(rootDir, "components/FollowUpFormSkeleton.tsx"), "utf8");
  assert.match(skeletonContent, /FollowUpFormSkeleton/);
  assert.match(skeletonContent, /Invoice Overview Card Skeleton/);
  assert.match(skeletonContent, /Follow-Up Form Card Skeleton/);

  // 2. Route loading.tsx files exist and import the skeleton
  const createLoading = fs.readFileSync(path.join(rootDir, "app/overdue-alert/[invoiceId]/create/loading.tsx"), "utf8");
  assert.match(createLoading, /FollowUpFormSkeleton/);

  const editLoading = fs.readFileSync(path.join(rootDir, "app/overdue-alert/[invoiceId]/edit/loading.tsx"), "utf8");
  assert.match(editLoading, /FollowUpFormSkeleton/);

  // 3. Create and Edit views use FollowUpFormSkeleton isInnerOnly
  const createView = fs.readFileSync(path.join(rootDir, "components/OverdueInvoiceCreateView.tsx"), "utf8");
  assert.match(createView, /<FollowUpFormSkeleton isInnerOnly \/>/);

  const editView = fs.readFileSync(path.join(rootDir, "components/OverdueInvoiceEditView.tsx"), "utf8");
  assert.match(editView, /<FollowUpFormSkeleton\s+isInnerOnly(?:\s+mode="edit")?\s*\/>/);
});

test("OverdueInvoicePreviewSkeleton and ActivityHistorySkeleton provide loading skeleton for preview follow up", () => {
  // 1. Preview skeleton file exists and exports components
  const previewSkeleton = fs.readFileSync(path.join(rootDir, "components/OverdueInvoicePreviewSkeleton.tsx"), "utf8");
  assert.match(previewSkeleton, /export function ActivityHistorySkeleton/);
  assert.match(previewSkeleton, /export function OverdueInvoicePreviewSkeleton/);
  assert.match(previewSkeleton, /Loading activity history/);
  assert.match(previewSkeleton, /Loading invoice preview/);

  // 2. OverdueInvoicePreviewModal uses the skeleton
  const modalContent = fs.readFileSync(path.join(rootDir, "components/OverdueInvoicePreviewModal.tsx"), "utf8");
  assert.match(modalContent, /OverdueInvoicePreviewSkeleton/);
  assert.match(modalContent, /ActivityHistorySkeleton/);
  assert.match(modalContent, /historyLoading/);
  assert.match(modalContent, /isLoading/);

  // 3. OverdueAlertView manages historyLoading state and passes it to preview modal
  const overdueView = fs.readFileSync(path.join(rootDir, "components/OverdueAlertView.tsx"), "utf8");
  assert.match(overdueView, /historyLoading/);
  assert.match(overdueView, /setHistoryLoading/);
  assert.match(overdueView, /historyLoading=\{historyLoading\}/);
});

test("SalesOverview and DocumentsPanel render full header and section title skeletons while loading", () => {
  const sales = fs.readFileSync(path.join(rootDir, "components/Sales Overview/SalesOverview.tsx"), "utf8");
  assert.match(sales, /isLoading \?[\s\S]*animate-pulse[\s\S]*QuickPeriodFilters/);
  assert.doesNotMatch(sales, /function AlertPanel/);
  assert.ok(
    sales.indexOf('aria-label="Sales Overview Charts"') < sales.indexOf("<MetricSkeleton />"),
    "SalesOverview loading skeleton must place chart skeleton above MetricSkeleton"
  );

  const panel = fs.readFileSync(path.join(rootDir, "components/Sales Overview/DocumentsPanel.tsx"), "utf8");
  assert.match(panel, /loading \?[\s\S]*animate-pulse[\s\S]*salesOverview\.recentDocuments/);
});

test("UploadedDocuments, CustomerAnalytics, OverdueAlertView, and CustomerAnalyticsDetail render full header and filter skeletons while loading", () => {
  const uploads = fs.readFileSync(path.join(rootDir, "app/uploaded-documents/page.tsx"), "utf8");
  assert.match(uploads, /loading \?[\s\S]*animate-pulse[\s\S]*upload\.title/);
  assert.match(uploads, /loading \?[\s\S]*animate-pulse[\s\S]*CustomDropdown/);

  const analytics = fs.readFileSync(path.join(rootDir, "app/customer-analytics/page.tsx"), "utf8");
  assert.match(analytics, /isLoading \?[\s\S]*animate-pulse[\s\S]*customerAnalytics\.subtitle/);
  assert.match(analytics, /isLoading \?[\s\S]*animate-pulse[\s\S]*sortByOptions/);

  const overdue = fs.readFileSync(path.join(rootDir, "components/OverdueAlertView.tsx"), "utf8");
  assert.match(overdue, /loading \?[\s\S]*animate-pulse[\s\S]*overdue\.subtitle/);
  assert.match(overdue, /loading \?[\s\S]*animate-pulse[\s\S]*agingBucket/);
  assert.match(overdue, /loading \?[\s\S]*animate-pulse[\s\S]*overdue\.tableTitle/);

  const detail = fs.readFileSync(path.join(rootDir, "components/CustomerAnalyticsDetail.tsx"), "utf8");
  assert.match(detail, /DetailShell returnTo=\{returnTo\} loading=\{loading\}/);
});
