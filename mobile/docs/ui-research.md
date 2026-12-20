# UI Research: Smart Wardrobe Assistant

This document records the design research behind the mobile UI. It is meant for the
team and the supervisor: it explains which existing patterns we learned from, which
ones we deliberately skipped, and the visual direction we chose.

## How this research was done

I reviewed public product pages, app store listings, reviews, and design-system
guidance for the apps below. I could read text and feature descriptions, but I could
not view every screenshot directly. The patterns are therefore based on documented
features, common mobile conventions, and well-known design-system rules. Where a
detail was uncertain, I kept the pattern general instead of guessing.

Apps and sources reviewed: Whering, Stylebook, Cladwell, Acloset, Indyx, Pinterest,
Instagram, Airbnb, Spotify, Notion, Apple Health / Apple Weather, ASOS, Zara, Nike,
Material Design 3 (bottom sheets, skeletons, motion), Carbon Design System (empty
states), and Apple/Android accessibility guidance (44pt / 48dp tap targets).

We are copying **patterns only**. We will not use any brand's logo, icon set, photos,
illustrations, fonts, colour palette, or a pixel-for-pixel copy of a screen.

## 15 UI patterns worth using

| # | Pattern | Where it is used well | Why it works | Our screen(s) |
| --- | --- | --- | --- | --- |
| 1 | Two-column grid of background-removed garment photos | Whering, Acloset, Stylebook | A plain background around each item makes the wardrobe feel like a clean catalogue. Two columns are large enough to recognise a garment but still let users scan many items. | Wardrobe, Add review |
| 2 | Horizontal row of filter chips | Pinterest, ASOS, Airbnb | Filters stay visible instead of hiding in a menu. One tap changes the result, and the selected pill makes the current filter obvious. | Wardrobe, Outfit request (mood chips) |
| 3 | Persistent bottom tab bar | Instagram, ASOS, Airbnb | Four destinations are always one thumb-tap away. It gives beginners a simple, stable map of the app. | All four main tabs |
| 4 | Bottom sheet for item details | Airbnb, Apple Maps | The wardrobe stays visible behind the details, so users do not lose their place. Sheets sit in the thumb zone and are easy to dismiss. | Garment detail |
| 5 | Outfit collage / lookbook card | Whering, Stylebook, Acloset | People judge an outfit as a whole before reading the individual items. A collage communicates the look in one glance. | Outfit results, History |
| 6 | Swipeable carousel with page dots | Instagram, App Store | Three suggestions feel like a small, finishable set rather than an endless feed. Dots show position and how many are left. | Outfit results |
| 7 | Confidence badge with a plain-language label | Shopping fit indicators, Apple Health rings | A number alone is vague. Pairing "82%" with "Good match" sets expectations and makes the AI feel honest rather than mysterious. | Outfit card |
| 8 | Category tile grid with icons and labels | Airbnb, Spotify | Large targets with an icon plus a word are fast to recognise. It works better than a dropdown for six fixed events. | Event picker, Onboarding |
| 9 | Onboarding quiz cards with progress dots | Duolingo, Acloset | One decision per screen keeps the quiz light. Progress dots reduce drop-off because users can see the end. | Onboarding |
| 10 | Compact weather strip | Apple Weather, Cladwell | Temperature, rain, and city in one row give the context that explains why an outfit was suggested. | Outfit request, Outfit card |
| 11 | Upload progress checklist | Google Photos, Dropbox uploads | AI work takes time. Naming each step ("Removing background…", "Tagging…") makes the wait feel honest and shows where a failure happened. | Add clothes |
| 12 | Skeleton placeholders that match the final layout | Instagram, Notion | Skeletons preserve the layout while data loads, so the screen does not jump. They feel calmer than a spinner. | Wardrobe, Outfit results, History |
| 13 | Empty state with one clear call to action | Notion, Airbnb | A blank screen looks broken. A short explanation plus one button tells the user exactly what to do next. | Wardrobe, Outfits, History |
| 14 | Inline error banner with retry | Spotify, utility apps | The user stays on the screen and can retry immediately. It avoids a full-screen dead end. | All data screens |
| 15 | Reason picker after a dislike | Acloset, Spotify "not interested" | A dislike becomes useful learning data instead of a dead end. Short, fixed reasons are easier to analyse than free text. | Outfit results |

Also useful, but implemented as small details rather than separate patterns: photo
tips before upload, a toast after saving, and a confirmation dialog before deleting.

## 3 patterns we deliberately did NOT use

1. **Masonry / variable-height Pinterest grid.** It looks lively, but garments are
   easier to compare in equal tiles, the layout jumps while images load, and the
   implementation is more complex than a beginner team needs. We use a fixed
   two-column grid.
2. **A social feed with friends' wardrobes.** Whering does this well, but it needs
   accounts, moderation, privacy work, and a much larger backend. Our app is a
   personal wardrobe assistant, so we stay focused.
3. **Swipe-to-delete on garment cards.** Hidden swipe actions are hard to discover,
   conflict with carousel swipes, and are awkward for screen-reader users. We use an
   explicit delete button inside the garment detail sheet, followed by confirmation.

## Chosen visual direction

**Mood: "warm editorial utility."** The app should feel like a calm, well-made
wardrobe catalogue: warm, quiet, and trustworthy, with the clothes providing the
colour. The background is a warm off-white (`#FAF7F2`) like paper, text is a
near-black ink (`#1C1B19`), and the single accent is a deep clay/terracotta
(`#A64B2A`). Clay is used for primary buttons, selected chips, and links; it is warm
enough for fashion without looking playful, and it is distinct from the green used
for success. All text/background pairs below pass WCAG AA:

- Ink on off-white: 16.1:1
- Muted text on off-white: 5.5:1
- Clay on off-white: 5.4:1
- White on clay: 5.7:1

Typography uses the system font (San Francisco on iOS, Roboto on Android), so
nothing is downloaded and text scales with the OS setting. Five styles only: title,
heading, body, caption, button. Spacing follows a 4/8/12/16/24/32 scale, with 16px
screen gutters. Cards use a 20px radius, chips are fully rounded pills, and shadows
are very soft and low-opacity. Borders are hairlines, not heavy outlines. Photos are
the main decoration: cutouts on neutral tiles, no gradients, no stock illustrations,
no brand assets.

Dark mode is a warm charcoal (`#171614`) rather than pure black, with an off-white
text colour and a lighter clay accent (`#E08A63`) so contrast stays strong. The same
spacing, type, and components are reused; only the palette changes.

Motion is limited to short fades, press feedback, and a light haptic tap. It should
never be required to understand the interface, and reduced-motion settings should
disable non-essential animation.
