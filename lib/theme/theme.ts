import { createTheme } from "@mui/material/styles";
import type {} from "@mui/material/themeCssVarsAugmentation";

/**
 * Nascard Material theme. DESIGN.md documents the roles; keep the two in sync.
 *
 * `primary` is the color for text, icons, outlines and focus rings, so in light
 * mode it is near black and in dark mode near white. Yellow lives in `brand` and
 * is used for fills that carry Ink on top.
 */
const YELLOW = "#FFD21F";
const INK = "#191919";
const PAPER = "#FAF9F6";
const GRAPHITE = "#111113";

interface BrandColor {
  main: string;
  hover: string;
  contrastText: string;
}

interface SurfaceColor {
  container: string;
  containerHigh: string;
  /** The current place or item: a quiet yellow, never the brand fill */
  selected: string;
  outline: string;
}

interface ChartColor {
  main: string;
  neutral: string;
  heat1: string;
  heat2: string;
  heat3: string;
  heat4: string;
}

declare module "@mui/material/styles" {
  interface Palette {
    brand: BrandColor;
    surface: SurfaceColor;
    chart: ChartColor;
  }
  interface PaletteOptions {
    brand: BrandColor;
    surface: SurfaceColor;
    chart: ChartColor;
  }
}

declare module "@mui/material/Button" {
  interface ButtonPropsVariantOverrides {
    tonal: true;
  }
}

const brand: BrandColor = { main: YELLOW, hover: "#F2C510", contrastText: INK };

const PILL = 999;
const CONTROL_RADIUS = 8;
const INSET_FOCUS_RING = { "&.Mui-focusVisible": { outlineOffset: -2 } };

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: "class" },
  // Match Tailwind's breakpoints so both systems switch layout together
  breakpoints: { values: { xs: 0, sm: 640, md: 768, lg: 1024, xl: 1280 } },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: INK, contrastText: "#FFFFFF" },
        secondary: { main: "#65635D", contrastText: "#FFFFFF" },
        error: { main: "#B3261E", contrastText: "#FFFFFF" },
        warning: { main: "#8F4E00", contrastText: "#FFFFFF" },
        success: { main: "#1E6B3A", contrastText: "#FFFFFF" },
        info: { main: "#1F5FA8", contrastText: "#FFFFFF" },
        background: { default: PAPER, paper: "#FFFFFF" },
        text: { primary: "#18181B", secondary: "#65635D" },
        action: { active: "#65635D" },
        divider: "#E5E3DC",
        brand,
        surface: {
          container: "#F2F1EB",
          containerHigh: "#E9E7E0",
          selected: "#FFF0B3",
          outline: "#85827A",
        },
        chart: {
          main: "#DDAA0C",
          neutral: "#8A8C96",
          heat1: "#FFEDAD",
          heat2: "#FFDC5C",
          heat3: "#E0AE10",
          heat4: "#A67A00",
        },
      },
    },
    dark: {
      palette: {
        primary: { main: "#F4F4F5", contrastText: INK },
        secondary: { main: "#A9A9B2", contrastText: INK },
        error: { main: "#FFB4AB", contrastText: INK },
        warning: { main: "#FFB870", contrastText: INK },
        success: { main: "#86D89B", contrastText: INK },
        info: { main: "#A3C9FF", contrastText: INK },
        background: { default: GRAPHITE, paper: "#1C1C1F" },
        text: { primary: "#F4F4F5", secondary: "#A9A9B2" },
        action: { active: "#A9A9B2" },
        divider: "#2F2F35",
        brand,
        surface: {
          container: "#19191C",
          containerHigh: "#2A2A2F",
          selected: "#3B3315",
          outline: "#74747E",
        },
        chart: {
          main: "#E3B416",
          neutral: "#80828D",
          heat1: "#4B3F12",
          heat2: "#7F6714",
          heat3: "#BF9818",
          heat4: "#FFD21F",
        },
      },
    },
  },
  // rem, not px: app zoom scales the root font size and spacing has to follow
  spacing: "0.5rem",
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: '"Inter Variable", Inter, system-ui, sans-serif',
    h1: { fontSize: "1.75rem", lineHeight: 1.25, fontWeight: 600, letterSpacing: "-0.02em" },
    h2: { fontSize: "1.25rem", lineHeight: 1.35, fontWeight: 600, letterSpacing: "-0.012em" },
    h3: { fontSize: "1rem", lineHeight: 1.5, fontWeight: 600, letterSpacing: "-0.006em" },
    // Dialog titles
    h6: { fontSize: "1.25rem", lineHeight: 1.35, fontWeight: 600, letterSpacing: "-0.012em" },
    subtitle2: { fontWeight: 500 },
    button: { textTransform: "none", fontWeight: 500, letterSpacing: 0 },
  },
  components: {
    MuiButtonBase: {
      styleOverrides: {
        root: ({ theme }) => ({
          "&.Mui-focusVisible": {
            outline: `2px solid ${theme.vars.palette.primary.main}`,
            outlineOffset: 2,
          },
          // MUI also pulses a dark circle on the focused button. The ring is enough.
          "& .MuiTouchRipple-ripplePulsate": { display: "none" },
        }),
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: CONTROL_RADIUS,
          whiteSpace: "nowrap",
          paddingInline: "1rem",
          variants: [
            {
              props: { variant: "contained", color: "primary" },
              style: {
                backgroundColor: theme.vars.palette.brand.main,
                color: theme.vars.palette.brand.contrastText,
                "&:hover": { backgroundColor: theme.vars.palette.brand.hover },
              },
            },
            {
              props: { variant: "tonal" },
              style: {
                backgroundColor: theme.vars.palette.surface.containerHigh,
                color: theme.vars.palette.text.primary,
                "&:hover": { backgroundColor: theme.vars.palette.divider },
              },
            },
            {
              props: { variant: "outlined", color: "primary" },
              style: {
                borderColor: theme.vars.palette.divider,
                backgroundColor: theme.vars.palette.background.paper,
                "&:hover": {
                  borderColor: theme.vars.palette.surface.outline,
                  backgroundColor: theme.vars.palette.background.paper,
                },
              },
            },
            { props: { variant: "text" }, style: { paddingInline: "0.75rem" } },
            { props: { size: "small" }, style: { paddingInline: "0.875rem" } },
          ],
        }),
      },
    },
    // Lists and menus scroll, which would cut off a ring drawn outside the item
    MuiListItemButton: { styleOverrides: { root: INSET_FOCUS_RING } },
    MuiMenuItem: { styleOverrides: { root: INSET_FOCUS_RING } },
    MuiFab: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: 12,
          boxShadow: theme.vars.shadows[2],
          variants: [
            {
              props: { color: "primary" },
              style: {
                backgroundColor: theme.vars.palette.brand.main,
                color: theme.vars.palette.brand.contrastText,
                "&:hover": { backgroundColor: theme.vars.palette.brand.hover },
              },
            },
          ],
        }),
      },
    },
    MuiPaper: {
      styleOverrides: {
        // Dark surfaces use explicit tonal colors instead of MUI's elevation overlay
        root: { backgroundImage: "none" },
        outlined: ({ theme }) => ({ borderColor: theme.vars.palette.divider }),
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: ({ theme }) => ({
          borderRadius: 12,
          boxShadow: theme.vars.shadows[6],
          "&.MuiDialog-paperFullScreen": { borderRadius: 0 },
        }),
      },
    },
    MuiDialogActions: { styleOverrides: { root: { padding: "1rem 1.5rem 1.25rem" } } },
    MuiMenu: { styleOverrides: { paper: ({ theme }) => ({ boxShadow: theme.vars.shadows[3] }) } },
    MuiTextField: { defaultProps: { size: "small", fullWidth: true } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: CONTROL_RADIUS,
          backgroundColor: theme.vars.palette.background.paper,
        }),
        notchedOutline: ({ theme }) => ({ borderColor: theme.vars.palette.surface.outline }),
      },
    },
    MuiChip: { styleOverrides: { root: { borderRadius: 6, fontWeight: 500 } } },
    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderColor: theme.vars.palette.divider,
          borderRadius: CONTROL_RADIUS,
          color: theme.vars.palette.text.primary,
          paddingInline: "0.875rem",
          paddingBlock: "0.3125rem",
          "&.Mui-selected, &.Mui-selected:hover": {
            backgroundColor: theme.vars.palette.surface.selected,
            color: theme.vars.palette.text.primary,
          },
        }),
      },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: ({ theme }) => ({
          height: 6,
          borderRadius: PILL,
          backgroundColor: theme.vars.palette.surface.containerHigh,
        }),
        bar: ({ theme }) => ({
          borderRadius: PILL,
          backgroundColor: theme.vars.palette.brand.main,
        }),
      },
    },
    MuiTooltip: { defaultProps: { enterDelay: 400 } },
    MuiTableCell: {
      styleOverrides: {
        root: ({ theme }) => ({ borderColor: theme.vars.palette.divider }),
        head: ({ theme }) => ({
          backgroundColor: theme.vars.palette.surface.container,
          color: theme.vars.palette.text.secondary,
          fontWeight: 500,
        }),
      },
    },
  },
});
