"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/shadcn-button";

export interface IntegrationItem {
  title: string;
  description: string;
  url: string;
  status?: "connected" | "pending";
}

const DEFAULT_INTEGRATIONS: IntegrationItem[] = [
  {
    title: "Claude Code",
    description: "Anthropic CLI & MCP client connected to your workspace.",
    url: "https://claude.ai/",
    status: "connected",
  },
  {
    title: "Cursor",
    description: "AI editor connected via hosted MCP server.",
    url: "https://cursor.com/",
    status: "connected",
  },
  {
    title: "GitHub",
    description: "PR status, branch handoffs, and merge approvals.",
    url: "https://github.com/",
    status: "connected",
  },
  {
    title: "Vercel",
    description: "Preview deployments and production build telemetry.",
    url: "https://vercel.com/",
    status: "pending",
  },
  {
    title: "PostHog",
    description: "Product analytics and self-driving funnel signals.",
    url: "https://posthog.com/",
    status: "pending",
  },
  {
    title: "Stripe",
    description: "Subscription metering and billing webhooks.",
    url: "https://stripe.com/",
    status: "pending",
  },
];

export default function Integrations({
  items = DEFAULT_INTEGRATIONS,
}: {
  items?: IntegrationItem[];
}) {
  const [list, setList] = useState<IntegrationItem[]>(items);

  const toggleConnect = (title: string) => {
    setList((prev) =>
      prev.map((item) =>
        item.title === title
          ? {
              ...item,
              status: item.status === "connected" ? "pending" : "connected",
            }
          : item,
      ),
    );
  };

  return (
    <div className="flex w-full flex-col rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface-sunken)] p-1 shadow-[var(--shadow-1)]">
      <div className="rounded-[calc(var(--radius-lg)-4px)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold tracking-tight text-[var(--text)]">
          Connected Integrations &amp; MCP Clients
        </h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Connect your AI clients and platform services to share one LogMem
          workspace.
        </p>
        <div className="mt-5 flex w-full flex-col gap-2.5">
          {list.map((integration) => (
            <div
              className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-sunken)] px-3.5 py-2.5"
              key={integration.title}
            >
              <img
                alt={integration.title}
                width={32}
                height={32}
                className="size-8 rounded bg-[var(--surface)] p-0.5"
                src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(integration.url)}&sz=64`}
              />
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-medium text-[var(--text)]">
                  {integration.title}
                </h3>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  {integration.description}
                </p>
              </div>

              {integration.status === "connected" ? (
                <button
                  type="button"
                  onClick={() => toggleConnect(integration.title)}
                  className="ms-auto cursor-pointer"
                  title="Click to disconnect"
                >
                  <Badge
                    variant="outline"
                    className="h-7 min-w-24 justify-center rounded-md border-[var(--success)]/40 bg-[var(--success-subtle)] px-3 text-xs text-[var(--success)]"
                  >
                    Connected
                  </Badge>
                </button>
              ) : (
                <Button
                  type="button"
                  onClick={() => toggleConnect(integration.title)}
                  className="ms-auto h-7 min-w-24 gap-1 text-xs"
                  size="sm"
                  variant="outline"
                >
                  Connect <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
