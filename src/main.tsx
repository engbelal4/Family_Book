import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/cairo';
import './styles.css';
import App from './App';

const container = document.getElementById('root');
const splash = document.getElementById('splash');
if (splash) splash.remove();
if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

/* خدمة الأوفلاين — بعد أول زيارة التطبيق يشتغل من غير إنترنت */
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* أوفلاين مش هيشتغل في المتصفح ده — التطبيق نفسه شغال */
    });
  });
}
