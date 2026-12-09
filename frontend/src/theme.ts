import { createTheme } from '@mui/material/styles';

declare module '@mui/material/styles' {
  interface Palette {
    cost: Palette['primary'];
    earning: Palette['primary'];
  }
  interface PaletteOptions {
    cost?: PaletteOptions['primary'];
    earning?: PaletteOptions['primary'];
  }
}

declare module '@mui/material/Chip' {
  interface ChipPropsColorOverrides {
    cost: true;
    earning: true;
  }
}

const COST = '#b42318';
const EARNING = '#067647';

// Custom colours aren't augmented automatically, so fill in light/dark/contrastText.
const { augmentColor } = createTheme().palette;

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#2563eb' },
    // Negative balances use error.main, which is the same red as costs.
    error: { main: COST },
    success: { main: EARNING },
    cost: augmentColor({ color: { main: COST }, name: 'cost' }),
    earning: augmentColor({ color: { main: EARNING }, name: 'earning' }),
    background: { default: '#f6f7f9', paper: '#ffffff' },
    text: { primary: '#1f2933', secondary: '#616e7c' },
    divider: '#d9dee4',
  },
  typography: {
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    button: { textTransform: 'none' },
  },
});

/** Hides content visually but keeps it for screen readers (the same rules as MUI's `visuallyHidden`). */
export const visuallyHidden = {
  border: 0,
  clip: 'rect(0 0 0 0)',
  height: '1px',
  margin: '-1px',
  overflow: 'hidden',
  padding: 0,
  position: 'absolute',
  whiteSpace: 'nowrap',
  width: '1px',
} as const;
