import React from 'react';
import ReactDOM from 'react-dom/client';
import { CssBaseline, ThemeProvider } from '@mui/material';
import App from './App';
import { AssetProjectionProvider } from './projection/AssetProjectionProvider';
import { shadowStudioTheme } from './theme';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider theme={shadowStudioTheme}>
      <CssBaseline />
      <AssetProjectionProvider>
        <App />
      </AssetProjectionProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
