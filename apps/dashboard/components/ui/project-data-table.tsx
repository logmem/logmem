"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { cva } from "class-variance-authority";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ExternalLink } from "lucide-react";

export interface Contributor {
  src?: string;
  alt: string;
  fallback: string;
}

export type StatusVariant = "active" | "inProgress" | "onHold";

export interface Project {
  id: string;
  name: string;
  repository: string;
  team: string;
  tech: string;
  createdAt: string;
  contributors: Contributor[];
  status: {
    text: string;
    variant: StatusVariant;
  };
}

export interface ProjectDataTableProps {
  projects: Project[];
  visibleColumns: Set<keyof Project>;
  onSelectProject?: (project: Project) => void;
}

const badgeVariants = cva("capitalize border", {
  variants: {
    variant: {
      active:
        "border-[var(--success)]/40 bg-[var(--success-subtle)] text-[var(--success)]",
      inProgress:
        "border-[var(--warning)]/40 bg-[var(--warning-subtle)] text-[var(--warning)]",
      onHold:
        "border-[var(--danger)]/40 bg-[var(--danger-subtle)] text-[var(--danger)]",
    },
  },
  defaultVariants: {
    variant: "active",
  },
});

export const ProjectDataTable = ({
  projects,
  visibleColumns,
  onSelectProject,
}: ProjectDataTableProps) => {
  const rowVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: (i: number) => ({
      opacity: 1,
      y: 0,
      transition: {
        delay: i * 0.04,
        duration: 0.24,
        ease: "easeInOut" as const,
      },
    }),
  };

  const tableHeaders: { key: keyof Project; label: string }[] = [
    { key: "name", label: "Project" },
    { key: "repository", label: "Repository" },
    { key: "team", label: "Team" },
    { key: "tech", label: "Tech" },
    { key: "createdAt", label: "Created At" },
    { key: "contributors", label: "Contributors" },
    { key: "status", label: "Status" },
  ];

  return (
    <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-1)]">
      <div className="relative w-full overflow-x-auto">
        <Table className="min-w-[44rem]">
          <TableHeader>
            <TableRow>
              {tableHeaders
                .filter((header) => visibleColumns.has(header.key))
                .map((header) => (
                  <TableHead key={header.key}>{header.label}</TableHead>
                ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.length > 0 ? (
              projects.map((project, index) => (
                <motion.tr
                  key={project.id}
                  custom={index}
                  initial="hidden"
                  animate="visible"
                  variants={rowVariants}
                  onClick={() => onSelectProject?.(project)}
                  className={cn(
                    "border-b border-[var(--border)] transition-colors hover:bg-[var(--surface-sunken)] data-[state=selected]:bg-[var(--surface-sunken)]",
                    onSelectProject && "cursor-pointer",
                  )}
                >
                  {visibleColumns.has("name") && (
                    <TableCell className="min-w-[200px] font-medium text-[var(--text)]">
                      {project.name}
                    </TableCell>
                  )}

                  {visibleColumns.has("repository") && (
                    <TableCell>
                      <a
                        href={project.repository}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-2 text-[var(--text-muted)] transition-colors hover:text-[var(--brand)]"
                      >
                        <span className="max-w-xs truncate font-mono text-xs">
                          {project.repository.replace("https://", "")}
                        </span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    </TableCell>
                  )}

                  {visibleColumns.has("team") && (
                    <TableCell className="whitespace-nowrap text-[var(--text-muted)]">{project.team}</TableCell>
                  )}
                  {visibleColumns.has("tech") && (
                    <TableCell className="whitespace-nowrap font-mono text-xs text-[var(--text-muted)]">
                      {project.tech}
                    </TableCell>
                  )}
                  {visibleColumns.has("createdAt") && (
                    <TableCell className="whitespace-nowrap font-mono text-xs text-[var(--text-muted)]">
                      {project.createdAt}
                    </TableCell>
                  )}

                  {visibleColumns.has("contributors") && (
                    <TableCell>
                      <div className="flex -space-x-2">
                        {project.contributors.map((contributor, idx) => (
                          <Avatar
                            key={`${project.id}-c-${idx}`}
                            className="h-7 w-7 border-2 border-[var(--surface)]"
                          >
                            {contributor.src ? (
                              <AvatarImage src={contributor.src} alt={contributor.alt} />
                            ) : null}
                            <AvatarFallback className="bg-[var(--brand-subtle)] text-[10px] font-semibold text-[var(--brand)]">
                              {contributor.fallback}
                            </AvatarFallback>
                          </Avatar>
                        ))}
                      </div>
                    </TableCell>
                  )}

                  {visibleColumns.has("status") && (
                    <TableCell className="whitespace-nowrap">
                      <Badge
                        variant="outline"
                        className={cn("whitespace-nowrap", badgeVariants({ variant: project.status.variant }))}
                      >
                        {project.status.text}
                      </Badge>
                    </TableCell>
                  )}
                </motion.tr>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={visibleColumns.size} className="h-24 text-center">
                  No results.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};

export default ProjectDataTable;
