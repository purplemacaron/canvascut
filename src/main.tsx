import React from 'react';
import ReactDOM from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@fontsource/jua/400.css';
import '@fontsource/do-hyeon/400.css';
import '@fontsource/black-han-sans/400.css';
import '@fontsource/gowun-dodum/400.css';
import '@fontsource/gowun-batang/400.css';
import '@fontsource/gowun-batang/700.css';
import '@fontsource/song-myung/400.css';
import '@fontsource/nanum-pen-script/400.css';
import '@fontsource/nanum-brush-script/400.css';
import '@fontsource/poor-story/400.css';
import '@fontsource/playfair-display/400.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import { App } from './App';
import './styles/tokens.css';
import './styles/global.css';
import './styles/components.css';
import './utils/pwaInstall';

if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
