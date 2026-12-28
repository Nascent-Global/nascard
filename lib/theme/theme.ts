import { createTheme } from "@mui/material/styles";
import type {} from "@mui/material/themeCssVarsAugmentation";

/**
 * Nascard Material theme. DESIGN.md documents the roles; keep the two in sync.
 *
 * `primary` is the color for text, icons, outlines and focus rings, so in light
 * mode it is Ink: yellow on ivory is only 1.37:1. Yellow lives in `brand` and is
 * used for fills that carry Ink on top.
 */
const YELLOW = "#FFD21A";
const INK = "#25231F";
const IVORY = "#FAF8F2";
const DARK = "#181818";

interface BrandColor {
  main: string;
  hover: string;
  contrastText: string;
}

interface SurfaceColor {
  container: string;
  containerHigh: string;
  outline: string;
}

declare module "@mui/material/styles" {
  interface Palette {
    brand: BrandColor;
    surface: SurfaceColor;
  }
  interface PaletteOptions {
    brand: BrandColor;
    surface: SurfaceColor;
  }
}

declare module "@mui/material/Button" {
  interface ButtonPropsVariantOverrides {
    tonal: true;
  }
}

const brand: BrandColor = { main: YELLOW, hover: "#F2C400", contrastText: INK };

const PILL = 999;
const INSET_FOCUS_RING = { "&.Mui-focusVisible": { outlineOffset: -2 } };

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: "class" },
  // Match Tailwind's breakpoints so both systems switch layout together
  breakpoints: { values: { xs: 0, sm: 640, md: 768, lg: 1024, xl: 1280 } },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: INK, contrastText: IVORY },
        secondary: { main: "#625E54", contrastText: IVORY },
        error: { main: "#B3261E", contrastText: IVORY },
        warning: { main: "#8F4E00", contrastText: IVORY },
        success: { main: "#1E6B3A", contrastText: IVORY },
        info: { main: "#1F5FA8", contrastText: IVORY },
        background: { default: IVORY, paper: "#FFFEFB" },
        text: { primary: INK, secondary: "#625E54" },
        divider: "#DDD8C9",
        brand,
        surface: { container: "#F3F0E6", containerHigh: "#EBE7DA", outline: "#7B776C" },
      },
    },
    dark: {
      palette: {
        primary: { main: YELLOW, contrastText: INK },
        secondary: { main: "#CBC6BA", contrastText: INK },
        error: { main: "#FFB4AB", contrastText: INK },
        warning: { main: "#FFB870", contrastText: INK },
        success: { main: "#86D89B", contrastText: INK },
        info: { main: "#A3C9FF", contrastText: INK },
        background: { default: DARK, paper: "#212120" },
        text: { primary: IVORY, secondary: "#CBC6BA" },
        divider: "#3B3A37",
        brand,
        surface: { container: "#282826", containerHigh: "#323230", outline: "#969083" },
      },
    },
  },
  // rem, not px: app zoom scales the root font size and spacing has to follow
  spacing: "0.5rem",
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: '"Roboto Variable", Roboto, system-ui, sans-serif',
    h1: { fontSize: "1.75rem", lineHeight: 1.29, fontWeight: 500, letterSpacing: 0 },
    h2: { fontSize: "1.375rem", lineHeight: 1.27, fontWeight: 500, letterSpacing: 0 },
    h3: { fontSize: "1rem", lineHeight: 1.5, fontWeight: 500, letterSpacing: "0.009em" },
    subtitle2: { fontWeight: 500 },
    button: { textTransform: "none", fontWeight: 500, letterSpacing: "0.007em" },
  },
  components: {
    MuiButtonBase: {
      styleOverrides: {
        root: ({ theme }) => ({
          "&.Mui-focusVisible": {
            outline: `2px solid ${theme.vars.palette.primary.main}`,
            outlineOffset: 2,
          },
        }),
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: ({ theme }) => ({
          borderRadius: PILL,
          whiteSpace: "nowrap",
          paddingInline: "1.25rem",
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
              style: { borderColor: theme.vars.palette.surface.outline },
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
          borderRadius: 16,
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
          borderRadius: 28,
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
        root: { borderRadius: 8 },
        notchedOutline: ({ theme }) => ({ borderColor: theme.vars.palette.surface.outline }),
      },
    },
    MuiChip: { styleOverrides: { root: { borderRadius: 8, fontWeight: 500 } } },
    MuiToggleButton: {
      styleOverrides: {
        root: ({ theme }) => ({
          borderColor: theme.vars.palette.surface.outline,
          borderRadius: PILL,
          color: theme.vars.palette.text.primary,
          paddingInline: "0.875rem",
          paddingBlock: "0.3125rem",
          "&.Mui-selected, &.Mui-selected:hover": {
            backgroundColor: theme.vars.palette.brand.main,
            color: theme.vars.palette.brand.contrastText,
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
        bar: { borderRadius: PILL },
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
