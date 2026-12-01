"use client";

import { Blobatar } from "@blobatar/react";
import type { BlobatarOptions } from "blobatar";
import { cn } from "@/lib/utils";

export type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  status?: string;
  lastSeen?: string;
};

export type UserTableProps = {
  users: User[];
  caption?: string;
  blobatar?: BlobatarOptions;
  onRowClick?: (user: User) => void;
  className?: string;
};

const cell = "px-4 py-3 align-middle";

export function UserTable({
  users,
  caption = "Users",
  blobatar,
  onRowClick,
  className,
}: UserTableProps) {
  return (
    <div
      className={cn(
        "w-full overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-1)]",
        className,
      )}
    >
      <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>

        <thead>
          <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
            <th scope="col" className={cn(cell, "font-medium")}>
              User
            </th>
            <th scope="col" className={cn(cell, "font-medium")}>
              Role
            </th>
            <th scope="col" className={cn(cell, "font-medium")}>
              Status
            </th>
            <th scope="col" className={cn(cell, "text-right font-medium")}>
              Last seen
            </th>
          </tr>
        </thead>

        <tbody>
          {users.map((user) => (
            <tr
              key={user.id}
              onClick={() => onRowClick?.(user)}
              className={cn(
                "border-b border-[var(--border)] transition-colors duration-150 last:border-0 hover:bg-[var(--surface-sunken)]",
                onRowClick && "cursor-pointer",
              )}
            >
              <td className={cell}>
                <div className="flex items-center gap-3">
                  <Blobatar
                    name={user.id}
                    background="squircle"
                    {...blobatar}
                    alt=""
                    className="size-8 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[var(--text)]">
                      {user.name}
                    </div>
                    <div className="truncate text-xs text-[var(--text-muted)]">
                      {user.email}
                    </div>
                  </div>
                </div>
              </td>

              <td className={cn(cell, "text-[var(--text-muted)]")}>{user.role}</td>

              <td className={cell}>
                {user.status ? (
                  <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-sunken)] px-2.5 py-0.5 text-xs text-[var(--text-muted)]">
                    {user.status}
                  </span>
                ) : null}
              </td>

              <td
                className={cn(
                  cell,
                  "text-right font-mono text-xs text-[var(--text-muted)]",
                )}
              >
                {user.lastSeen}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default UserTable;
