import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { hydrateDevModeStyles } from './components/DevModePanel.tsx';
import { I18nProvider } from './i18n.tsx';
import './index.css';

hydrateDevModeStyles();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
