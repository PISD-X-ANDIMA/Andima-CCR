type Translate = (key: string, fallback?: string) => string;

const STATUS_TRANSLATIONS: Record<string, [string, string]> = {
  pending: ["overdue.statusPending", "Pending"],
  in_progress: ["overdue.statusInProgress", "In Progress"],
  promise_to_pay: ["overdue.statusPromiseToPay", "Promise to Pay"],
  completed: ["overdue.statusCompleted", "Completed"],
};

const ACTION_TRANSLATIONS: Record<string, [string, string]> = {
  "chat (whatsapp / others)": ["overdue.chatWhatsapp", "Chat (WhatsApp / Others)"],
  chat: ["overdue.chatWhatsapp", "Chat (WhatsApp / Others)"],
  whatsapp: ["overdue.actionWhatsapp", "WhatsApp"],
  call: ["overdue.actionCall", "Call"],
  email: ["overdue.actionEmail", "Email"],
  "direct visit": ["overdue.directVisit", "Direct Visit"],
  visit: ["overdue.directVisit", "Direct Visit"],
  "online meeting": ["overdue.onlineMeeting", "Online Meeting"],
  negotiation: ["overdue.actionNegotiation", "Negotiation"],
};

function humanizeUnknownValue(value: string) {
  return value
    .trim()
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export function normalizeFollowUpStatus(status?: string | null): "pending" | "in_progress" | "promise_to_pay" | "completed" {
  const s = String(status ?? "").trim().toLowerCase();
  if (s === "completed" || s === "done" || s === "settled") return "completed";
  if (s === "promise_to_pay") return "promise_to_pay";
  if (s === "pending") return "pending";
  return "in_progress";
}

export function followUpStatusLabel(status: string, t: Translate): string | null {
  const normalized = status.trim().toLowerCase();
  if (!normalized || normalized === "assigned") return null;

  const translation = STATUS_TRANSLATIONS[normalized];
  return translation ? t(translation[0], translation[1]) : humanizeUnknownValue(status);
}

export function followUpActionLabel(action: string, t: Translate): string {
  const normalized = action.trim().toLowerCase();
  if (!normalized) return "";

  const translation = ACTION_TRANSLATIONS[normalized];
  return translation ? t(translation[0], translation[1]) : humanizeUnknownValue(action);
}
