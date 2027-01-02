/**
 * Royal blue and gold theme for /presentation.
 *
 * Colours and type sizes are defined here once. Royal slides and the royal parts of the
 * control bar and grid read these values and never hardcode a colour.
 */

export const ROYAL = {
  bg: "#FFFFFF",
  text: "#14213D",
  textMuted: "#526079",
  primary: "#1D4ED8",
  accent: "#F5B301",
  panel: "#F1F5FD",
  line: "#DCE3F0",
  success: "#15803D",
  error: "#B91C1C",
  chrome: "#0B1B3A",
  chromeText: "#FFFFFF",
  font: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
} as const;

/**
 * The brief gives sizes for a 1920x1080 slide. The deck stage is 1280x720 design px, so each
 * spec value is multiplied by 2/3 to get the px used in code (60px becomes 40px).
 */
const onStage = (specPx: number) => Math.round(((specPx * 2) / 3) * 100) / 100;

export const ROYAL_SIZE = {
  title: onStage(60), // 40: slide titles, weight 700, at most two lines
  keyNumber: onStage(140), // 93.33: key numbers, weight 700
  body: onStage(30), // 20: body text
  label: onStage(22), // 14.67: labels and footer (22px on a 1920 slide)
  topBar: onStage(12), // 8: solid bar across the top of each royal slide
  margin: onStage(96), // 64: page margin on every side
} as const;
