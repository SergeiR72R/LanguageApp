import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { lang } from './lib/lang';

// Hebrew course: fonts for print (with nikud) and handwriting; only downloaded when Hebrew letters are shown
import '@fontsource/noto-sans-hebrew/hebrew-400.css';
import '@fontsource/noto-sans-hebrew/hebrew-700.css';
import '@fontsource/gveret-levin/hebrew-400.css';

const L = lang();
document.documentElement.classList.add(`lang-${L.code}`);
document.title = L.title;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
