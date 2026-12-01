import * as React from "react";

import { cn } from "@/lib/utils";

type UsageDashboardProps = React.ComponentProps<"div">;

const UsageDashboard = ({ className, ...props }: UsageDashboardProps) => {
  return (
    <div
      data-slot="usage-dashboard"
      className={cn(
        "flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-1)]",
        className,
      )}
      {...props}
    />
  );
};

type UsageDashboardHeaderProps = React.ComponentProps<"div">;

const UsageDashboardHeader = ({
  className,
  ...props
}: UsageDashboardHeaderProps) => {
  return (
    <div
      data-slot="usage-dashboard-header"
      className={cn(
        "flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3",
        className,
      )}
      {...props}
    />
  );
};

type UsageDashboardTitleProps = React.ComponentProps<"h3">;

const UsageDashboardTitle = ({
  className,
  ...props
}: UsageDashboardTitleProps) => {
  return (
    <h3
      data-slot="usage-dashboard-title"
      className={cn(
        "font-[family-name:var(--font-display)] text-sm font-semibold text-[var(--text)]",
        className,
      )}
      {...props}
    />
  );
};

type UsageListProps = React.ComponentProps<"div">;

const UsageList = ({ className, ...props }: UsageListProps) => {
  return (
    <div
      data-slot="usage-list"
      className={cn("flex flex-col gap-4 p-4", className)}
      {...props}
    />
  );
};

interface UsageItemProps extends React.ComponentProps<"div"> {
  label: React.ReactNode;
  value: number;
  max: number;
  caption?: React.ReactNode;
  unit?: React.ReactNode;
}

const UsageItem = ({
  label,
  value,
  max,
  caption,
  unit,
  className,
  ...props
}: UsageItemProps) => {
  const pct = Math.max(0, Math.min(100, max ? (value / max) * 100 : 0));
  const tone =
    pct >= 100
      ? "bg-[var(--danger)]"
      : pct >= 90
        ? "bg-[var(--warning)]"
        : "bg-[var(--brand)]";

  return (
    <div
      data-slot="usage-item"
      className={cn("flex flex-col gap-1.5", className)}
      {...props}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm text-[var(--text)]">{label}</span>
        <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
          {caption ?? `${value} / ${max}`}
          {unit != null ? <> {unit}</> : null}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-sunken)]"
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-300",
            tone,
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

export {
  UsageDashboard,
  UsageDashboardHeader,
  UsageDashboardTitle,
  UsageList,
  UsageItem,
};

export default UsageDashboard;
