import React from 'react';
import ReactDOM from 'react-dom/client';
import { MainApp } from './App';
import { MockStoreProvider } from './store/mockStore';
import { LanguageProvider } from './context/LanguageContext';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <MockStoreProvider>
      <LanguageProvider>
        <MainApp />
      </LanguageProvider>
    </MockStoreProvider>
  </React.StrictMode>
);
