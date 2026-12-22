# Design Tokens & Component State Checklist

Use this reference when auditing visual consistency, contrast, spacing, and interactive states across any role.

## 1. Color & Semantic Status Roles
- Keep one dominant brand palette with neutral surfaces for operational screens.
- Avoid using the same warning/pink wash for unrelated states; distinguish clearly between:
  - **Overdue / Critical:** high-contrast red/maroon indicator + clear text label (never color alone).
  - **Partial / In Progress:** amber/gold indicator + exact fraction (e.g., `4/21`).
  - **Pending / Not Due Yet:** muted neutral surface + subtle text.
  - **Completed / Synced:** calm green indicator + check icon.
- Ensure text-to-background contrast meets readability standards (target WCAG AA: `>= 4.5:1` for normal text, `>= 3:1` for large text/UI components) under bright indoor/daylight mobile screens.

## 2. Touch Targets & Ergonomics (Mobile-First)
- Minimum interactive touch target: `44x44px` (preferred `48x48px` for primary actions and bottom navigation items).
- Keep adequate spacing between destructive/account actions (e.g., Logout) and frequent actions (Refresh, Notifications).
- Keep primary actions reachable within the lower thumb zone on mobile where practical.

## 3. Typography & Spacing Scale
- Enforce a consistent vertical rhythm (e.g., `4 / 8 / 12 / 16 / 24px` spacing scale).
- Distinguish page title, section heading, card title, numeric metric, and helper text consistently across screens.
- Prevent mid-element clipping at the bottom edge above fixed navigation bars (ensure sufficient bottom scroll padding).

## 4. Mandatory Component States
Every interactive or data-driven component must explicitly handle:
- `default` / `active` / `disabled`
- `loading` (skeleton or inline spinner without layout jump)
- `empty` (clear Arabic explanation + direct next action button)
- `error` (clear reason + retry button without losing user input)
- `offline / queued` vs `synced` status badge for actions that persist locally.