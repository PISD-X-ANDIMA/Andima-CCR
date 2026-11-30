/**
 * Global UI Feedback Configuration.
 * 
 * Controls visibility of modal alerts (confirmations, success popups)
 * and toast notifications across the web application.
 * 
 * Set to `true` to enable modal popups and toasts for CRUD operations.
 */
export const UI_FEEDBACK_CONFIG = {
  /** Enable modal alert dialogs for CRUD operations (delete confirmation, success alert modals) */
  ENABLE_POPUP_ALERTS: true,
  /** Enable toast banner notifications */
  ENABLE_NOTIFICATIONS: true,
} as const;
