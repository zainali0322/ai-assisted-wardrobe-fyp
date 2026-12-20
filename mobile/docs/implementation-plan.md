# Implementation Plan

Short plan for the mobile UI. The goal is code three beginners can explain line by
line, and an app that always runs with mock data.

## Current state

The `mobile/` folder already has an Expo SDK 58 project with TypeScript and
`expo-router`. It currently contains the default Expo template screens. We will
replace the template routes and components with our own, keeping only useful assets
until we create our own icon/splash artwork.

## Decisions

- **Navigation:** Expo Router with a root `Stack` and a `(tabs)` group. The four tabs
  are Wardrobe, Add, Outfits, Profile. Onboarding, results, garment detail, and the
  component demo are stack screens outside the tabs.
- **Styling:** plain `StyleSheet` plus one theme folder. Screens import tokens; no
  colour or font size is written inside a screen.
- **Theme:** light and dark palettes with one small `ThemeContext` and a
  `useTheme()` hook. Default follows the phone setting. The Profile screen can
  override it to light or dark.
- **State:** plain `useState` / `useEffect`. One context for theme. No Redux, Zustand,
  React Query, or other state library.
- **Data:** `src/api/client.ts` exposes one function per endpoint. A single
  `USE_MOCK_API` flag decides between `src/mocks/` and `fetch`. Hooks
  `useWardrobe()` and `useOutfits()` return `{ data, loading, error, reload }`.
- **Types:** the three types from the brief in `src/types/index.ts`, plus a few small
  helper types for feedback and history.
- **Bottom sheet:** React Native's built-in `Modal` with a simple slide-up panel. No
  gesture or sheet library.
- **Date and time:** a horizontal row of day chips (today + next six days) and
  time-slot chips. This works on iOS, Android, and web with no extra package.
  *(Alternative: `@react-native-community/datetimepicker` gives a native wheel, but
  it is a native dependency and has weak web support. Recommendation: chips.)*
- **Dark-mode persistence:** in memory for now, because saving it needs a storage
  package. *(Alternative: `@react-native-async-storage/async-storage`, which is
  Expo-compatible and small. Recommendation: add it only if the team wants the
  setting to survive an app restart.)*
- **Weather:** mocked. There is no weather endpoint in the agreed backend contract.
  `WeatherStrip` shows mock temperature, rain chance, and city.
- **Images:** `picsum.photos` with stable seeds for mock garments. Every image has a
  neutral fallback tile, so a missing URL never crashes the UI.

## Packages to add (all free and open source)

| Package | Why we need it | Milestone |
| --- | --- | --- |
| `expo-image-picker` | Camera and gallery selection. Official Expo module, included in Expo Go. | 6 |
| `@expo/vector-icons` | Tab and event icons. Ships with Expo, no custom icon files. | 2-3 |
| `expo-haptics` | Optional light tap feedback on like/dislike and save. Works in Expo Go. | 7 |

No other dependencies are planned. Everything else uses Expo/React Native built-ins.

## Folder plan

```text
app/
  _layout.tsx              root stack + theme provider
  (tabs)/
    _layout.tsx            bottom tabs
    wardrobe.tsx
    add.tsx
    outfits.tsx
    profile.tsx
  onboarding.tsx
  garment/[id].tsx
  results.tsx
  history.tsx
  components-demo.tsx
src/
  api/client.ts
  components/              one component per file
  hooks/                   useWardrobe.ts, useOutfits.ts, useTheme.ts
  mocks/                   garments.ts, outfits.ts, weather.ts, mock helpers
  theme/                   colors.ts, spacing.ts, typography.ts, radius.ts, shadows.ts
  types/index.ts
  config.ts
  utils/                   small pure helpers (formatting, filtering)
docs/
  ui-research.md
  implementation-plan.md
README.md
```

## Screen behaviour and states

Every data screen gets four explicit states, built from shared components:

- **Loading:** `LoadingSkeleton` matching the final layout.
- **Empty:** `EmptyState` with one action.
- **Error:** `ErrorBanner` with a retry that calls `reload()`.
- **Success:** the real content.

The Add flow is a small local state machine: `choose -> uploading -> review -> saved`.
It does not need a navigation library or global state.

## Accessibility checklist

- Every icon-only button has an `accessibilityLabel` and `accessibilityRole`.
- Touch targets are at least 44x44 (Android 48x48 where practical).
- Text uses the system font and does not set `allowFontScaling={false}`.
- Colour contrast follows the values verified in `ui-research.md`.
- Selected chips use both colour and a checkmark/label change, not colour alone.
- Loading and error messages are announced with `accessibilityLiveRegion`.
- Decorative images use `accessible={false}`; meaningful garment images get a label.

## Milestones

1. **Research and plan** (this step): `docs/ui-research.md`, this plan, approval.
2. **Setup and design system:** replace template routes with empty tabs, add theme,
   config, types, root layout, tab layout. App runs on phone and web.
3. **Components:** all 20 components plus `/components-demo`.
4. **Data layer:** 20 mock garments, mock outfits per event, client with delay and
   optional error rate, hooks.
5. **Wardrobe and detail:** search, filter chips, grid, empty/loading/error, detail
   sheet with editing, laundry switch, delete confirmation.
6. **Add flow:** camera/gallery picker, photo tips, progress checklist, review/edit
   tags, save.
7. **Outfits:** request form (event, date/time, city, weather, mood), results
   carousel, feedback reasons, "Wear this" history entry.
8. **Onboarding, history, profile:** quiz, privacy note, history list, settings,
   dark mode, delete-all-data, about.
9. **Polish:** all states, accessibility pass, spacing consistency, web check.
10. **Documentation:** final README, supervisor demo guide, mock-data list.

## Open choices to confirm before Milestone 2

1. **Date/time input:** simple day + time-slot chips (recommended, works everywhere)
   or a native date-picker package (more familiar, but native-only and extra
   dependency).
2. **Dark-mode persistence:** in-memory only (recommended for simplicity) or add
   AsyncStorage so the choice survives a restart.
3. **Mock errors:** a low random error rate so error states are visible (recommended:
   10%, easy to set to 0 for demos) or errors only behind a manual flag (safer live
   demo, but error screens are less visible during development).
