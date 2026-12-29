# Study2Earn — Official Brand Logo System

Complete production logo, icon, and print/CAD asset package built from the official Study2Earn rebrand artwork.

## Color Palette
| Role | Light Surface | Dark Surface |
| :--- | :--- | :--- |
| **Study** (Primary Navy / White) | `#011230` | `#FFFFFF` |
| **2** (Vivid Growth Orange) | `#FF7A00` | `#FF8C1A` |
| **Earn** (Electric Royal Blue) | `#005BFF` | `#3B8BFF` |
| **App Icon Background** | `#0A48C8` → `#021C72` | `#0A48C8` → `#021C72` |

## Asset Inventory

### Print / CAD Pure Outlined-Path SVGs (Zero Font Dependency)
- `study2earn-wordmark-outlined-light.svg` — Pure vector `<path>` outlines (`#011230` / `#FF7A00` / `#005BFF`)
- `study2earn-wordmark-outlined-dark.svg` — Pure vector `<path>` outlines (`#FFFFFF` / `#FF8C1A` / `#3B8BFF`)
- `study2earn-wordmark-outlined-mono.svg` — Pure vector `<path>` single-color outlines (`#011230`)

### Scalable SVG Assets (`public/brand/`)
- `study2earn-symbol-color.svg` / `study2earn-symbol-dark.svg` — Primary full-color emblems
- `study2earn-symbol-mono-dark.svg` / `study2earn-symbol-mono-light.svg` — Monochrome emblems
- `study2earn-lockup-horizontal-light.svg` / `study2earn-lockup-horizontal-dark.svg` — Primary horizontal lockups
- `study2earn-lockup-stacked-mono-dark.svg` / `study2earn-lockup-stacked-mono-light.svg` — Monochrome stacked lockups
- `study2earn-app-icon-dark.svg` / `study2earn-app-icon-light.svg` / `study2earn-app-icon-maskable.svg` — App icons
- `study2earn-favicon.svg` — Browser tab favicon (`public/favicon.svg` updated)

### High-Resolution PNG Exports (`public/brand/png/`)
- `symbol-color-256.png`, `symbol-color-512.png`, `symbol-color-1024.png`
- `symbol-dark-256.png`, `symbol-dark-512.png`
- `symbol-mono-dark-512.png`, `symbol-mono-light-512.png`
- `wordmark-light.png`, `wordmark-dark.png`
- `lockup-horizontal-light.png`, `lockup-horizontal-light-1200.png`
- `lockup-horizontal-dark.png`, `lockup-horizontal-dark-1200.png`
- `lockup-stacked-mono-dark.png`, `lockup-stacked-mono-light.png`
- `app-icon-192.png`, `app-icon-512.png`, `app-icon-dark-1024.png`, `app-icon-light-1024.png`
- `social-avatar-1080.png`
- `favicon-16.png`, `favicon-32.png`, `favicon-48.png`, `apple-touch-icon-180.png`

### Active App Icons Replaced
- `public/favicon.svg`
- `public/icons/apple-touch-icon.png` (180×180)
- `public/icons/icon-192.png`
- `public/icons/icon-512.png`
- `public/icons/icon-maskable-512.png`

### Shared React Component
- `src/components/brand-logo.tsx` exports `<BrandMark />`, `<BrandWordmark />`, and `<BrandLogo />`.
