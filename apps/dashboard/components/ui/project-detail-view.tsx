"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  FileText,
  Layers,
  Calendar,
  Tag,
  Paperclip,
  Users,
  MoreHorizontal,
  Download,
  Plus,
  ArrowRight,
  Edit2,
  X,
  Share2,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/shadcn-button";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type Assignee = {
  name: string;
  avatarUrl?: string;
};

export type ProjectTag = {
  label: string;
  variant: "default" | "secondary" | "destructive" | "outline";
};

export type Attachment = {
  name: string;
  size: string;
  type: "pdf" | "figma" | "other";
};

export type SubTask = {
  id: number | string;
  task: string;
  category: string;
  status: "Completed" | "In Progress" | "Pending" | "Blocked";
  blockerNote?: string;
  dueDate: string;
};

export type ProjectDetailViewProps = {
  breadcrumbs: { label: string; href: string }[];
  title: string;
  status: string;
  assignees: Assignee[];
  dateRange: {
    start: string;
    end: string;
  };
  tags: ProjectTag[];
  description: string;
  attachments: Attachment[];
  subTasks: SubTask[];
  onUnblockTask?: (taskId: SubTask["id"]) => void;
};

const StatusBadge = ({ status }: { status: SubTask["status"] }) => {
  const statusStyles: Record<SubTask["status"], string> = {
    Completed:
      "border-[var(--success)]/40 bg-[var(--success-subtle)] text-[var(--success)]",
    "In Progress":
      "border-[var(--warning)]/40 bg-[var(--warning-subtle)] text-[var(--warning)]",
    Pending:
      "border-[var(--border)] bg-[var(--surface-sunken)] text-[var(--text-muted)]",
    Blocked:
      "border-[var(--danger)]/40 bg-[var(--danger-subtle)] text-[var(--danger)]",
  };
  return (
    <Badge variant="outline" className={cn("font-medium", statusStyles[status])}>
      {status}
    </Badge>
  );
};

const FileIcon = ({ type }: { type: Attachment["type"] }) => {
  if (type === "pdf") return <FileText className="h-5 w-5 text-[var(--danger)]" />;
  if (type === "figma") return <Layers className="h-5 w-5 text-[var(--decision)]" />;
  return <Paperclip className="h-5 w-5 text-[var(--text-muted)]" />;
};

export function ProjectDetailView({
  breadcrumbs,
  title,
  status,
  assignees,
  dateRange,
  tags,
  description,
  attachments,
  subTasks,
  onUnblockTask,
}: ProjectDetailViewProps) {
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.06 },
    },
  };

  const itemVariants = {
    hidden: { y: 12, opacity: 0 },
    visible: {
      y: 0,
      opacity: 1,
      transition: { type: "spring" as const, stiffness: 120, damping: 18 },
    },
  };

  return (
    <Card className="w-full overflow-hidden">
      <motion.div initial="hidden" animate="visible" variants={containerVariants}>
        <CardHeader className="border-b border-[var(--border)] bg-[var(--surface-sunken)] px-5 py-3.5">
          <motion.div variants={itemVariants} className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono text-xs text-[var(--text-muted)]">
              {breadcrumbs.map((breadcrumb, index) => (
                <React.Fragment key={breadcrumb.label}>
                  <span>{breadcrumb.label}</span>
                  {index < breadcrumbs.length - 1 && <span className="mx-2">/</span>}
                </React.Fragment>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" aria-label="Share plan">
                <Share2 className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Edit plan">
                <Edit2 className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Close">
                <X className="h-4 w-4" />
              </Button>
            </div>
          </motion.div>
        </CardHeader>

        <CardContent className="space-y-8 p-6 md:p-8">
          <motion.h2
            variants={itemVariants}
            className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight text-[var(--text)] md:text-3xl"
          >
            {title}
          </motion.h2>

          <motion.div
            variants={itemVariants}
            className="grid grid-cols-1 gap-6 text-sm md:grid-cols-2 lg:grid-cols-3"
          >
            <div className="flex items-start gap-3">
              <MoreHorizontal className="mt-0.5 h-5 w-5 text-[var(--text-muted)]" />
              <div>
                <p className="text-[var(--text-muted)]">Status</p>
                <Badge
                  variant="outline"
                  className="mt-1 border-[var(--warning)]/40 bg-[var(--warning-subtle)] font-semibold text-[var(--warning)]"
                >
                  <span className="mr-2 h-2 w-2 animate-pulse rounded-full bg-[var(--warning)]" />
                  {status}
                </Badge>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Users className="mt-0.5 h-5 w-5 text-[var(--text-muted)]" />
              <div>
                <p className="text-[var(--text-muted)]">Assignees</p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  {assignees.map((assignee) => (
                    <div key={assignee.name} className="flex items-center gap-2">
                      <Avatar className="h-6 w-6">
                        {assignee.avatarUrl ? (
                          <AvatarImage src={assignee.avatarUrl} alt={assignee.name} />
                        ) : null}
                        <AvatarFallback className="bg-[var(--brand-subtle)] text-[11px] font-semibold text-[var(--brand)]">
                          {assignee.name.slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="font-medium text-[var(--text)]">{assignee.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Calendar className="mt-0.5 h-5 w-5 text-[var(--text-muted)]" />
              <div>
                <p className="text-[var(--text-muted)]">Milestone Window</p>
                <p className="mt-1 flex items-center gap-2 font-medium text-[var(--text)]">
                  {dateRange.start} <ArrowRight className="h-4 w-4 text-[var(--text-muted)]" /> {dateRange.end}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Tag className="mt-0.5 h-5 w-5 text-[var(--text-muted)]" />
              <div>
                <p className="text-[var(--text-muted)]">Tags</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {tags.map((tag) => (
                    <Badge key={tag.label} variant={tag.variant}>
                      {tag.label}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>

            <div className="col-span-1 flex items-start gap-3 md:col-span-2">
              <FileText className="mt-0.5 h-5 w-5 text-[var(--text-muted)]" />
              <div>
                <p className="text-[var(--text-muted)]">Plan &amp; Blocker Summary</p>
                <p className="mt-1 leading-relaxed text-[var(--text-muted)]">{description}</p>
              </div>
            </div>
          </motion.div>

          <motion.div variants={itemVariants} className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-semibold text-[var(--text)]">
                <Paperclip className="h-4 w-4 text-[var(--text-muted)]" />
                Specs &amp; Artifacts
                <Badge variant="secondary">{attachments.length}</Badge>
              </h3>
              <Button variant="ghost" size="sm" className="text-[var(--brand)]">
                <Download className="mr-2 h-4 w-4" />
                Download All
              </Button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {attachments.map((file) => (
                <div
                  key={file.name}
                  className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-sunken)] p-3"
                >
                  <FileIcon type={file.type} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[var(--text)]">{file.name}</p>
                    <p className="text-xs text-[var(--text-muted)]">{file.size}</p>
                  </div>
                </div>
              ))}
              <div className="flex cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] p-3 transition-colors hover:bg-[var(--surface-sunken)]">
                <Plus className="h-5 w-5 text-[var(--text-muted)]" />
              </div>
            </div>
          </motion.div>

          <motion.div variants={itemVariants} className="space-y-3">
            <h3 className="font-semibold text-[var(--text)]">Milestone Tasks &amp; Blockers</h3>
            <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)]">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[56px]">No</TableHead>
                    <TableHead>Task</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Due Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {subTasks.map((task) => (
                    <motion.tr
                      variants={itemVariants}
                      key={task.id}
                      className="border-b border-[var(--border)] transition-colors hover:bg-[var(--surface-sunken)]"
                    >
                      <TableCell className="font-mono text-xs text-[var(--text-muted)]">
                        {task.id}
                      </TableCell>
                      <TableCell className="font-medium text-[var(--text)]">
                        <div>{task.task}</div>
                        {task.blockerNote && (
                          <div className="mt-0.5 text-xs text-[var(--danger)]">
                            {task.blockerNote}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-[var(--text-muted)]">{task.category}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={task.status} />
                          {task.status === "Blocked" && onUnblockTask && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => onUnblockTask(task.id)}
                              className="h-6 px-2 text-[11px]"
                            >
                              Unblock
                            </Button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-[var(--text-muted)]">
                        {task.dueDate}
                      </TableCell>
                    </motion.tr>
                  ))}
                </TableBody>
              </Table>
            </div>
          </motion.div>
        </CardContent>
      </motion.div>
    </Card>
  );
}

export default ProjectDetailView;
