# Personal Agent ("הסוכן שלי") Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Duet-style personal agent: a Hebrew RTL claude.ai Artifact page (chat, channels, tasks, approvals, briefs, settings, shopping) plus scheduled cloud tasks for the morning brief and proactive checks.

**Architecture:** One Artifact page (`agent/index.html`) with a pure-logic module (`agent/logic.js`, served as a supporting file and unit-tested in Node). The page uses `db` for state, `mcp` for Gmail/Calendar/Drive, `sample` for the chat agent (with page tools), and `host:claude_browser` for shopping. Two scheduled tasks (fresh session per fire) read Google data and write briefs/tasks into the Artifact db via `ArtifactData`, then push-notify.

**Tech Stack:** Vanilla HTML/CSS/JS (no build), Node 20 `node:test` for logic tests, Artifact runtime contract 0.2.100.

**Spec:** `docs/superpowers/specs/2026-12-03-personal-agent-design.md`

## Global Constraints

- All UI text Hebrew; `<html dir="rtl" lang="he">`; mobile-first, 16px side gutter, light + dark tokens.
- No outward action (send mail, reply, create/update/delete/respond to event, share, final booking submit, save to `profile`) runs without an approved card in `approvals`.
- Agent never clicks a payment button; never stores card numbers or ID numbers.
- Active days: Sun–Thu full; Fri until 12:00; Sat nothing. Time zone `Asia/Jerusalem`.
- Brief Sun–Fri 07:13. Checks Sun–Thu 09:00/12:00/15:00/18:00/21:00, Fri 09:00/12:00 (crons jittered to :57 of the previous hour).
- Connector/agent/user text is rendered with `textContent` only; links only if `https://`.
- Default channels: עבודה, בית, נסיעות, קניות.

## Review Focus

1. Saturday / Friday after 12:00 — scheduled prompts must exit silently; `isActiveTime()` returns false.
2. Agent tool call that writes (send/delete) — must create a pending approval, never call the connector directly.
3. Ambiguous write failure (`server_unavailable`/`upstream_error`) on approve — mark `unknown`, never auto-retry.
4. Connector not connected / needs reauth — show per-section Hebrew message, page still renders.
5. Page opened in browser/phone (no `host:claude_browser`) — shopping tab shows "זמין רק באפליקציית Claude למחשב".

---

### Task 1: Pure logic module

**Files:** Create `agent/logic.js`, `agent/tests/logic.test.js`

**Produces (UMD: `window.AgentLogic` in browser, `module.exports` in Node):**
- `ACTIONS` — map of action type → `{tool: [server, toolName], outward: boolean, label: string}` for: `read_mail, search_mail, list_events, search_files, read_file, create_draft` (outward false) and `send_mail, reply_mail, create_event, update_event, delete_event, respond_event, submit_booking, remember_fact` (outward true).
- `requiresApproval(type: string): boolean` — true for outward or unknown types.
- `isActiveTime(date: Date): boolean` — evaluated in Asia/Jerusalem.
- `makeApproval(type, params, summary, channel): {type, params, summary, channel, status:"pending", createdAt}`.
- `classifyWriteError(code): "retry_safe"|"unknown"|"failed"` — `server_unavailable`,`upstream_error`,`cancelled` → `unknown`; `needs_reauth`,`server_not_connected`,`not_in_manifest`,`blocked_by_policy`,`tool_error` → `failed`.
- `safeUrl(u): string|null` — returns u only if starts with `https://`.

- [ ] Write tests: `requiresApproval("send_mail")===true`, `("list_events")===false`, `("unknown_x")===true`; `isActiveTime` for Sat 2026-12-05T10:00+02:00 → false, Fri 2026-12-04T11:59+02:00 → true, Fri 12:01 → false, Sun 2026-12-06T08:00+02:00 → true; `classifyWriteError("server_unavailable")==="unknown"`, `("tool_error")==="failed"`; `safeUrl("javascript:x")===null`; `makeApproval(...).status==="pending"`.
- [ ] Run `node --test agent/tests/` → FAIL.
- [ ] Implement; use `Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jerusalem', weekday:'short', hour:'2-digit', minute:'2-digit', hourCycle:'h23'})`.
- [ ] Run → PASS. Commit.

### Task 2: Page shell and data views

**Files:** Create `agent/index.html`

**Consumes:** `AgentLogic` via `<script src="logic.js">`.

- [ ] Tabs: ראשי · ערוצים · משימות · אישורים (count badge) · תדריך · קניות · הגדרות. Bottom nav on phone.
- [ ] `db` subscriptions (one `onSnapshot` per collection, 10 s loading timer): `briefs` (orderBy createdAt desc, limit 10), `tasks`, `approvals` (status pending first), `channels`, `settings/main`, `profile`.
- [ ] Empty states in Hebrew for each collection; `db === null` → banner "הנתונים אינם זמינים בתצוגה זו".
- [ ] Home card "היום": next event via `watchTool("Google Calendar","list_events",{pageSize:5, orderBy:"startTime"})`, pending approvals count, open tasks count.
- [ ] Verify: open file in Playwright at 390px, screenshot, no horizontal scroll, RTL. Commit.

### Task 3: Chat agent with approval-gated tools

**Files:** Modify `agent/index.html`

- [ ] Chat per channel; messages stored in `messages` (`{channel, role, text, at}`), last 20 turns sent.
- [ ] `sample(turns, {cache:false, tools, onText, signal})`; leading instructions turn: Hebrew admin-assistant persona, today's date, `profile` facts, rule "for any outward action call `propose_action`".
- [ ] Page tools: `search_mail{query}` → Gmail `search_threads`; `read_thread{threadId}` → `get_thread`; `list_events{startTime,endTime}`; `search_files{query}`; `read_file{fileId}`; `create_draft{to,subject,body,replyToMessageId?}`; `add_task{title,owner,due?}`; `propose_action{type,params,summary}` → writes `makeApproval` to `approvals`, returns "נשלח לאישור". Results trimmed to ≤ 30 KB.
- [ ] Stop button; error copy per code. Commit.

### Task 4: Approvals execution

**Files:** Modify `agent/index.html`

- [ ] Card shows summary + params (textContent); buttons אשר / ערוך (edit JSON params in textarea) / דחה.
- [ ] Approve → `callTool(ACTIONS[type].tool…)`; on success status `done` + result link (safeUrl); on error status per `classifyWriteError` (`unknown` shows "לא ידוע אם בוצע — בדוק ב-Gmail/ביומן"). `remember_fact` writes to `profile`. `submit_booking` → hands to shopping flow.
- [ ] Commit.

### Task 5: Shopping tab

**Files:** Modify `agent/index.html`

- [ ] If `listTools()` lacks `host:claude_browser` → message "זמין רק באפליקציית Claude למחשב".
- [ ] Flow: request text → `sample` with page tools wrapping `navigate`, `get_page_text`, `find`, `computer`, `form_input`; instructions: compare ≤ 3 options, fill cart/form, STOP before any payment or final submit, never type ID/card numbers; final submit goes through `propose_action("submit_booking")`.
- [ ] Commit.

### Task 6: Publish and seed

- [ ] Publish `agent/index.html` with `files: {"logic.js": "agent/logic.js"}`, capabilities: `db` (default rules, owner-only page), `user`, `sample`, `mcp` servers Gmail [search_threads,get_thread,create_draft,send_message,reply], Google Calendar [list_events,create_event,update_event,delete_event,respond_to_event], Google Drive [search_files,read_file_content], `host:claude_browser` [navigate,get_page_text,find,computer,form_input,read_page].
- [ ] Seed via ArtifactData batch: 4 channels, `settings/main` (schedule, vipList:[], urgentTopics:[], shops:[]).
- [ ] Verify: `list` of each collection. Commit.

### Task 7: Scheduled tasks

**Files:** Create `agent/prompts/morning-brief.md`, `agent/prompts/proactive-check.md`

- [ ] Prompts (Hebrew output, standalone): include artifact URL; read `settings/main` and `profile` via ArtifactData; exit silently if not active (Sat / Fri ≥ 12:00); brief = today's events with attendee/email/Drive context, unanswered mail 24 h, drafts (never send), tasks; write `briefs` + `tasks`; check = VIP mail, meeting < 60 min without brief, replies waiting > 48 h, overdue tasks; write only if found.
- [ ] `create_trigger` ×3 with `create_new_session_on_fire:true`, `notifications:{push:true}`, connectors [Gmail, Google Calendar, Google Drive]: brief `CRON_TZ=Asia/Jerusalem 13 7 * * 0-5`; checks `CRON_TZ=Asia/Jerusalem 57 8,11,14,17,20 * * 0-4` and `CRON_TZ=Asia/Jerusalem 57 8,11 * * 5`.
- [ ] Fire brief once manually; verify a `briefs` row. Commit and push.
