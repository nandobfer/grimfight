import React from 'react';
import '@fontsource/poppins/latin-400.css'
import '@fontsource/poppins/latin-500.css'
import '@fontsource/poppins/latin-600.css'
import '@fontsource/poppins/latin-700.css'
import '@fontsource/poppins/latin-800.css'
import '@fontsource/poppins/latin-900.css'
import { startPwa } from './pwa/PwaRegistration'
import { migrateLocalStorage } from './platform/gameStorage'
import ReactDOM from 'react-dom/client';
import App from './App.tsx';

migrateLocalStorage()
startPwa()
ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
)
