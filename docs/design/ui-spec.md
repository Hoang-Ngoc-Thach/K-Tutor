# K-Tutor UI Design Specification

Tài liệu quy ước thiết kế giao diện (Design System & Anti-Slop Guidelines) được áp dụng xuyên suốt ứng dụng React + Tailwind CSS v4.

## 1. Color Tokens

| Role | Tailwind Class / Value | Usage |
| --- | --- | --- |
| Primary Brand | `emerald-600` (`#059669`), `emerald-700` | Primary CTAs, active navigation, progress bars, highlights |
| Primary Surface | `emerald-50`, `emerald-100` | Active badges, subtle callout cards, hover states |
| Neutral Canvas | `gray-50/60`, `white` | Page background (`gray-50/60`), elevated cards (`white`) |
| Neutral Text | `gray-900`, `gray-700`, `gray-500` | Headings (`gray-900`), body (`gray-700`), captions (`gray-500`) |
| Borders | `gray-200`, `gray-300` | Card borders, inputs, dividers |
| Semantic Status | `red-600`/`red-50`, `amber-800`/`amber-50` | Validation errors & delete confirms (`red`), study notes (`amber`) |

## 2. Typography & Spacing

- **Font**: System sans-serif stack with crisp Korean Hangul and Vietnamese diacritic support.
- **Page Header**: Eyebrow uppercase label (`text-xs font-semibold uppercase tracking-wide text-emerald-700`) + `h1` (`text-2xl font-bold text-gray-900`) + concise subtitle (`text-sm text-gray-500`).
- **Card Radius & Elevation**: `rounded-2xl border border-gray-200 bg-white shadow-sm` for content cards; `rounded-3xl` for primary study flashcards.

## 3. Component Patterns (Anti-Slop Rules)

1. **Consistent States**: Every data-fetching view must render three explicit states: loading (`Đang tải...`), error (`role="alert"`), and empty state with clear Vietnamese guidance.
2. **Modals**: Centered `fixed inset-0 z-50 bg-gray-900/30` backdrop; preserve form values on error and display inline `role="alert"` messages inside the modal before action buttons.
3. **Destructive Actions**: Always require an explicit confirmation dialog (`role="dialog" aria-modal="true"`) naming the item being deleted.
4. **Language Discipline**: 100% Vietnamese for user-facing labels, placeholders, buttons, and error messages; no untranslated English placeholders or developer jargon in the UI.
5. **Accessibility**: Interactive icon-only buttons (`Pencil`, `Trash2`, `Volume2`) must include descriptive `aria-label` attributes.
