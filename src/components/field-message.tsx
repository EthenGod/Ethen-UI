import { CircleAlert } from "../vendor/icons/index.js";
import type { ReactNode } from "react";

/** Preserve rich messages and the empty slot used by native validation. */
export function fieldMessage(error: ReactNode) {
  if (typeof error !== "string" || !error.trim()) return error;
  return (
    <span className="eu-field-message">
      <CircleAlert aria-hidden="true" data-eu-icon-entry="danger" size={14} />
      <span>{error}</span>
    </span>
  );
}
