import { createRoot } from 'react-dom/client';
import { App } from './App';
import { init } from './core/store';

createRoot(document.getElementById('root')!).render(<App />);
init();
// offline support for the installed app (only when served from our own files)
if (document.documentElement.dataset.pwa && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
