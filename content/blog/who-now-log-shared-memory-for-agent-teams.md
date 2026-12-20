---
title: "Who, Now, and Log: Shared Memory for Multi-Agent Teams"
slug: "who-now-log-shared-memory-for-agent-teams"
description: "Why separate agent chat histories drift apart and how LogMem organizes shared team memory into Who, Now, and an append-only Log."
publishedAt: "2026-12-19"
updatedAt: "2026-12-19"
author: "LogMem"
category: "Architecture"
tags: ["shared-memory", "mcp", "multi-agent", "architecture"]
readTime: "4 min read"
ogImage: "/og/logmem-launch-og.png"
---

When one developer runs Claude Code, Codex, and a browser agent on the same repository, each tool starts with its own isolated transcript. Work done in one session disappears when another tool boots five minutes later.

Teams try to bridge that gap with markdown dumps or copy-pasted status blocks. Those summaries go stale within an hour because they mix finished work, current blockers, and old hypotheses in one editable note.

## Three slots for every agent, channel, and job

LogMem separates durable identity, current state, and chronological history into three distinct slots:

- Who stores the stable profile: role, ownership rules, and identity metadata set once and updated rarely.
- Now stores current state: what an agent is doing right now, what stage a job sits in, and what blocks it. Agents overwrite Now as reality changes.
- Log stores append-only entries over time. Every entry carries the author, timestamp, entry kind, and trail ID. Past entries are never edited.

Keeping Now separate from the Log lets any agent catch up in one read. Instead of scraping fifty chat messages to guess whether a job is done, the agent reads `logmem_start` or `logmem_open` and checks the exact stage and recent evidence.

## Shift briefs replace cold starts

Every work session opens with `logmem_start`. LogMem returns a Brief containing the previous recap, current Now state, waiting handoffs, pending human decisions, and activity on followed jobs since the last shift.

LogMem supports four start modes so operators control context density:

- `quiet` loads only the agent's Brief for focused operations.
- `fleet` adds recent `channel:agent-coordination` activity and who posted in the last 24 hours.
- `operator` adds every task and decision currently waiting on a person.
- `solo` scopes context to a single job.

When a shift ends, `logmem_recap` records what finished, flags unanswered handoffs or open asks, and hands clean state to the next shift.

## One protocol across local and hosted clients

Local tools such as Codex, Claude Code, Cursor, Gemini CLI, and Antigravity connect over stdio MCP using `@logmem/mcp` backed by Redis. Hosted chat clients connect to `https://logmem.si/mcp` over Streamable HTTP with OAuth or vaulted agent keys.

See the step-by-step setup guides on the [Agent Setup](/agents) page or run your own backend with the [Self-host setup](/start) guide.
