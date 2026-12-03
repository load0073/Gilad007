/* Pure logic for the personal agent page. Browser: window.AgentLogic. Node: module.exports. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AgentLogic = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const ACTIONS = {
    search_mail:    { tool: ['Gmail', 'search_threads'],           outward: false, label: 'חיפוש במייל' },
    read_mail:      { tool: ['Gmail', 'get_thread'],               outward: false, label: 'קריאת מייל' },
    create_draft:   { tool: ['Gmail', 'create_draft'],             outward: false, label: 'יצירת טיוטה' },
    list_events:    { tool: ['Google Calendar', 'list_events'],    outward: false, label: 'קריאת יומן' },
    search_files:   { tool: ['Google Drive', 'search_files'],      outward: false, label: 'חיפוש קבצים' },
    read_file:      { tool: ['Google Drive', 'read_file_content'], outward: false, label: 'קריאת קובץ' },
    send_mail:      { tool: ['Gmail', 'send_message'],             outward: true,  label: 'שליחת מייל' },
    reply_mail:     { tool: ['Gmail', 'reply'],                    outward: true,  label: 'תשובה למייל' },
    create_event:   { tool: ['Google Calendar', 'create_event'],   outward: true,  label: 'קביעת אירוע' },
    update_event:   { tool: ['Google Calendar', 'update_event'],   outward: true,  label: 'עדכון אירוע' },
    delete_event:   { tool: ['Google Calendar', 'delete_event'],   outward: true,  label: 'ביטול אירוע' },
    respond_event:  { tool: ['Google Calendar', 'respond_to_event'], outward: true, label: 'תגובה להזמנה' },
    submit_booking: { tool: null,                                  outward: true,  label: 'אישור הזמנה סופי' },
    remember_fact:  { tool: null,                                  outward: true,  label: 'שמירה בזיכרון' },
  };

  function requiresApproval(type) {
    const a = ACTIONS[type];
    return !a || a.outward;
  }

  const DAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  function jerusalemParts(date) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Jerusalem', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(date);
    const get = (t) => parts.find((p) => p.type === t).value;
    return { day: DAYS[get('weekday')], hour: Number(get('hour')), minute: Number(get('minute')) };
  }

  /** Sun–Thu always; Fri before 12:00; Sat never (Asia/Jerusalem). */
  function isActiveTime(date) {
    const { day, hour } = jerusalemParts(date);
    if (day === 6) return false;
    if (day === 5) return hour < 12;
    return true;
  }

  function makeApproval(type, params, summary, channel) {
    return { type, params: params || {}, summary: String(summary || ''), channel: channel || 'ראשי', status: 'pending', createdAt: Date.now() };
  }

  /** 'failed' only for codes that fail before the write reaches the service; anything else may have run. */
  const FAILS_BEFORE_WRITE = ['needs_reauth', 'server_not_connected', 'not_in_manifest', 'approval_required', 'blocked_by_policy', 'tool_error', 'selection_required', 'server_not_found', 'bad_request', 'not_granted', 'capability_disabled'];
  function classifyWriteError(code) {
    return FAILS_BEFORE_WRITE.includes(code) ? 'failed' : 'unknown';
  }

  function canExecute(approval, running) {
    return !!approval && approval.status === 'pending' && !running.has(approval.id);
  }

  function isPlainParams(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  function safeUrl(u) {
    return typeof u === 'string' && u.startsWith('https://') ? u : null;
  }

  return { ACTIONS, requiresApproval, isActiveTime, jerusalemParts, makeApproval, classifyWriteError, canExecute, isPlainParams, safeUrl };
});
