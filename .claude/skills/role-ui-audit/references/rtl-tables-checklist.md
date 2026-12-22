# Arabic RTL, Tables & Zero-Typing UI Checklist

Use this reference when auditing Arabic copy, icons, data tables, lists, and form inputs.

## 1. RTL & Logical CSS
- Root document/container sets `dir="rtl"` and `lang="ar"`.
- Use CSS logical properties (`margin-inline-start/end`, `padding-inline-start/end`, `inset-inline-start/end`, `text-start/end`) instead of hardcoded `left`/`right`.
- Flip **directional** icons only (back/next arrows, chevrons, side-drawer indicators).
- Do **not** flip non-directional icons (clock, check, bell, settings, search, trash, refresh).

## 2. Arabic Copy & Date Consistency
- Standardize tone and grammatical gender addressing per role across every header, button, empty state, and alert.
- Use one consistent date format and calendar convention per screen (do not mix conflicting week ranges or unexplained dates in the same card).
- Replace vague placeholders like `—` with explicit status labels when needed (e.g., `لم يبدأ`, `بانتظار الرفع`, `0/3`).

## 3. Responsive Tables & Branch/Student Lists
- **Desktop/Tablet:** Use clean data tables with sticky headers, aligned numeric columns, consistent row height, and unified search/filter bar.
- **Mobile (`360px–390px`):** Avoid wide horizontal scrolling for daily tasks; transform rows into compact, tappable or collapsible cards showing:
  1. Primary identifier (e.g., Branch/Student/Circle name)
  2. One clear status indicator / fraction
  3. One primary quick action or drill-down arrow
- Ensure grid/list containers have bottom safe-area padding so the last visible row/card is not abruptly clipped behind a sticky bottom bar.

## 4. Zero-Typing & Form Controls
- Replace open text inputs with chips, toggles, segmented buttons, or searchable pickers wherever options are finite.
- Standardize input height, label placement, and inline Arabic error messages directly beneath the field.
- Keep primary form submit buttons clear, singular per section, and protected against accidental double taps.