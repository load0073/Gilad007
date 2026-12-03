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

  function classifyWriteError(code) {
    if (code === 'server_unavailable' || code === 'upstream_error' || code === 'cancelled') return 'unknown';
    return 'failed';
  }

  function safeUrl(u) {
    return typeof u === 'string' && u.startsWith('https://') ? u : null;
  }

  return { ACTIONS, requiresApproval, isActiveTime, jerusalemParts, makeApproval, classifyWriteError, safeUrl };
});
