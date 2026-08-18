import { alpha, createTheme } from '@mui/material/styles';

// Mirrors the approved M0A-05 palette. Do not add values here without
// updating the visual-system baseline and the CSS token source together.
const primitiveColors = {
  black950: '#0d0b11',
  black900: '#15131a',
  black850: '#1b1921',
  black800: '#232029',
  black750: '#2c2834',
  gray700: '#3d3946',
  gray600: '#605870',
  gray300: '#c6bfd1',
  gray100: '#ece8f2',
  violet700: '#4b3f78',
  violet500: '#6d5da5',
  violet300: '#a89ccf',
} as const;

const semanticColors = {
  canvas: primitiveColors.black950,
  panel: primitiveColors.black900,
  panelRaised: primitiveColors.black850,
  control: primitiveColors.black800,
  controlHover: primitiveColors.black750,
  line: '#2a2731',
  lineStrong: primitiveColors.gray700,
  foreground: primitiveColors.gray100,
  foregroundSecondary: primitiveColors.gray300,
  foregroundDisabled: primitiveColors.gray600,
  focus: primitiveColors.violet500,
  success: '#65bd88',
  warning: '#dfa84f',
  danger: '#dc626b',
  info: '#6e9fe8',
} as const;

export const shadowStudioTheme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: semanticColors.focus,
      light: primitiveColors.violet300,
      dark: primitiveColors.violet700,
      contrastText: semanticColors.foreground,
    },
    background: {
      default: semanticColors.canvas,
      paper: semanticColors.panelRaised,
    },
    text: {
      primary: semanticColors.foreground,
      secondary: semanticColors.foregroundSecondary,
      disabled: semanticColors.foregroundDisabled,
    },
    divider: semanticColors.line,
    success: { main: semanticColors.success },
    warning: { main: semanticColors.warning },
    error: { main: semanticColors.danger },
    info: { main: semanticColors.info },
  },
  shape: {
    borderRadius: 0,
  },
  typography: {
    fontFamily:
      '"Segoe UI Variable Text", "Microsoft YaHei UI", Bahnschrift, sans-serif',
    fontSize: 13,
    button: {
      textTransform: 'none',
      letterSpacing: 0,
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        '*': {
          boxSizing: 'border-box',
          borderRadius: '0 !important',
        },
        html: {
          background: semanticColors.canvas,
        },
        body: {
          margin: 0,
          background: semanticColors.canvas,
          color: semanticColors.foreground,
          overflow: 'hidden',
        },
        button: {
          font: 'inherit',
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          border: `1px solid ${semanticColors.lineStrong}`,
          backgroundImage: 'none',
          backgroundColor: semanticColors.panelRaised,
          boxShadow: `0 16px 44px -12px ${alpha(
            semanticColors.canvas,
            0.85,
          )}`,
        },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          minHeight: 30,
          padding: '4px 10px',
          fontSize: 12,
          borderLeft: '2px solid transparent',
          '&:hover': {
            backgroundColor: alpha(semanticColors.focus, 0.16),
            borderLeftColor: semanticColors.focus,
          },
          '&.Mui-selected': {
            backgroundColor: alpha(semanticColors.focus, 0.16),
            color: primitiveColors.violet300,
            borderLeftColor: semanticColors.focus,
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          border: `1px solid ${semanticColors.lineStrong}`,
          backgroundColor: semanticColors.panel,
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          minHeight: 30,
          backgroundColor: semanticColors.control,
          fontSize: 12,
          '& fieldset': { borderColor: semanticColors.lineStrong },
          '&:hover fieldset': {
            borderColor: semanticColors.foregroundDisabled,
          },
          '&.Mui-focused fieldset': {
            borderColor: semanticColors.focus,
            borderWidth: 1,
          },
        },
        input: {
          padding: '6px 8px',
        },
      },
    },
    MuiSelect: {
      styleOverrides: {
        select: {
          padding: '5px 28px 5px 8px',
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: semanticColors.controlHover,
          color: semanticColors.foreground,
          border: `1px solid ${semanticColors.lineStrong}`,
          fontSize: 11,
          padding: '5px 7px',
        },
      },
    },
    MuiSnackbarContent: {
      styleOverrides: {
        root: {
          minWidth: 260,
          backgroundColor: semanticColors.control,
          border: `1px solid ${semanticColors.lineStrong}`,
          boxShadow: `0 12px 34px ${alpha(semanticColors.canvas, 0.55)}`,
          fontSize: 12,
        },
      },
    },
  },
});
