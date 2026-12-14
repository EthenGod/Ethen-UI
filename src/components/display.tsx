import { Chip } from "@heroui/react/chip";
import { CircleAlert, CircleCheck, Info, Inbox, TriangleAlert } from "lucide-react";
import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { cn } from "../lib/cn.js";

export interface PanelProps extends Omit<ComponentPropsWithRef<"section">, "title"> {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  headingLevel?: 2 | 3 | 4;
}

/** A surface for related content. A title gives the section an accessible name. */
export function Panel({
  title,
  description,
  action,
  headingLevel = 2,
  children,
  className,
  "aria-labelledby": labelledBy,
  ...props
}: PanelProps) {
  const titleId = useId();
  const Heading = `h${headingLevel}` as "h2" | "h3" | "h4";
  return (
    <section
      {...props}
      className={cn("eu-panel", className)}
      aria-labelledby={labelledBy ?? (title ? titleId : undefined)}
    >
      {title || description || action ? (
        <div className="eu-panel__header">
          <div className="eu-panel__heading">
            {title ? <Heading id={titleId} className="eu-panel__title">{title}</Heading> : null}
            {description ? <p className="eu-panel__description">{description}</p> : null}
          </div>
          {action ? <div className="eu-panel__action">{action}</div> : null}
        </div>
      ) : null}
      <div className="eu-panel__body">{children}</div>
    </section>
  );
}

export interface SettingRowLabels {
  labelId: string;
  descriptionId?: string;
}

export interface SettingRowProps
  extends Omit<ComponentPropsWithRef<"div">, "title" | "children"> {
  title: ReactNode;
  description?: ReactNode;
  /** A render function can associate a control with the row's title and description. */
  children: ReactNode | ((labels: SettingRowLabels) => ReactNode);
}

export function SettingRow({ title, description, children, className, ...props }: SettingRowProps) {
  const id = useId();
  const labels = { labelId: `${id}-label`, descriptionId: description ? `${id}-description` : undefined };
  return (
    <div {...props} className={cn("eu-setting-row", className)}>
      <div className="eu-setting-row__copy">
        <p id={labels.labelId} className="eu-setting-row__title">{title}</p>
        {description ? <p id={labels.descriptionId} className="eu-setting-row__description">{description}</p> : null}
      </div>
      <div className="eu-setting-row__control">
        {typeof children === "function" ? children(labels) : children}
      </div>
    </div>
  );
}

export type StatusTone = "neutral" | "success" | "warning" | "danger" | "info";

export interface StatusBadgeProps extends ComponentPropsWithRef<"span"> {
  tone?: StatusTone;
}

const chipColor = {
  neutral: "default",
  info: "accent",
  success: "success",
  warning: "warning",
  danger: "danger",
} as const;

/** A visible textual status; color is supplementary, never the sole label. */
export function StatusBadge({ tone = "neutral", children, className, ...props }: StatusBadgeProps) {
  return (
    <Chip {...props} color={chipColor[tone]} size="sm" variant="soft" className={cn("eu-status-badge", className)} data-tone={tone}>
      <span className="eu-status-badge__dot" aria-hidden="true" />
      <Chip.Label>{children}</Chip.Label>
    </Chip>
  );
}

export type NoticeTone = Exclude<StatusTone, "neutral">;

export interface NoticeProps extends Omit<ComponentPropsWithRef<"div">, "title"> {
  tone?: NoticeTone;
  title?: ReactNode;
  action?: ReactNode;
}

const noticeIcon = { info: Info, success: CircleCheck, warning: TriangleAlert, danger: CircleAlert };

/** Inline feedback. Errors are alerts; other changes use a polite status region. */
export function Notice({
  tone = "info",
  title,
  children,
  action,
  role,
  className,
  ...props
}: NoticeProps) {
  const Icon = noticeIcon[tone];
  return (
    <div
      {...props}
      role={role ?? (tone === "danger" ? "alert" : "status")}
      aria-atomic="true"
      data-tone={tone}
      className={cn("eu-notice", className)}
    >
      <Icon key={tone} data-eu-icon-entry={tone} className="eu-notice__icon" size={18} aria-hidden="true" />
      <div className="eu-notice__content">
        <div className="eu-notice__copy">
          {title ? <p className="eu-notice__title">{title}</p> : null}
          {children ? <div className="eu-notice__description">{children}</div> : null}
        </div>
        {action ? <div className="eu-notice__action">{action}</div> : null}
      </div>
    </div>
  );
}

export interface EmptyStateProps extends Omit<ComponentPropsWithRef<"div">, "title" | "children"> {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ title, description, icon, action, className, ...props }: EmptyStateProps) {
  return (
    <div {...props} className={cn("eu-empty-state", className)}>
      <div className="eu-empty-state__icon" aria-hidden="true">{icon ?? <Inbox data-eu-icon-entry="empty-inbox" size={24} />}</div>
      <p className="eu-empty-state__title">{title}</p>
      {description ? <p className="eu-empty-state__description">{description}</p> : null}
      {action ? <div className="eu-empty-state__action">{action}</div> : null}
    </div>
  );
}

export interface PageHeaderProps extends Omit<ComponentPropsWithRef<"header">, "title" | "children"> {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, actions, className, ...props }: PageHeaderProps) {
  return (
    <header {...props} className={cn("eu-page-header", className)}>
      <div className="eu-page-header__copy">
        {eyebrow ? <p className="eu-page-header__eyebrow">{eyebrow}</p> : null}
        <h1 className="eu-page-header__title">{title}</h1>
        {description ? <p className="eu-page-header__description">{description}</p> : null}
      </div>
      {actions ? <div className="eu-page-header__actions">{actions}</div> : null}
    </header>
  );
}
