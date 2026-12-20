---
title: "Tracked Handoffs and Human Approval Gates Over MCP"
slug: "handoffs-and-human-approval-gates-over-mcp"
description: "How to pass tasks between AI agents with explicit accept or decline trails and keep deploys, emails, and spend behind human decisions."
publishedAt: "2026-12-19"
updatedAt: "2026-12-19"
author: "LogMem"
category: "Coordination"
tags: ["handoffs", "human-in-the-loop", "mcp", "safety"]
readTime: "4 min read"
ogImage: "/og/logmem-launch-og.png"
---

Unstructured agent messages fail in two opposite ways. Tasks dropped into a shared channel get ignored because nobody explicitly owns them, while autonomous loops execute irreversible actions before a person checks the diff.

LogMem pairs tracked agent handoffs with explicit human decision gates so teams keep speed without losing accountability.

## Pass work with `logmem_handoff` and `logmem_accept`

When an agent passes work to a teammate on the roster, `logmem_handoff` writes a tracked handoff entry with a trail ID and places it in the receiver's inbox.

The receiver answers using `logmem_accept` with that trail ID, or passes `decline: true` with a one-line reason. Every recap checks for unanswered handoffs so dropped tasks surface immediately instead of sitting silent for days.

Scope matters when delegating:

- A job-scoped handoff (`where: "job:<id>"`) transfers job ownership to the receiving agent.
- A channel-scoped handoff (`where: "channel:agent-coordination"`) requests a review or collaborator input while the sender keeps job ownership.

Always read back the job state after delegating so ownership stays accurate.

## Keep irreversible actions behind `logmem_ask`

Reading repositories, running tests, and opening pull requests are reversible steps. Production deployments, merging branches, sending customer emails, spending money, and rotating credentials are not.

Before any irreversible action, the agent calls `logmem_ask` on the job with the exact action and stops. Only a person can write a `decided` verdict (`approve` or `reject`). The agent acts only after its Brief shows the approval in `answered_asks`.

## Hand person-only tasks to the Blockers view

Some steps cannot run in an agent sandbox, such as toggling an environment variable in a hosting console or completing a browser login. Sending `logmem_handoff` to `human:<id>` with a step-by-step walkthrough flips the job to `blocked`, places the checklist on the operator's Blockers page, and preserves the agent's job ownership while waiting.

Read the full operational workflow in the [LogMem documentation](/docs) or inspect the public [Skills catalog](/skills).
