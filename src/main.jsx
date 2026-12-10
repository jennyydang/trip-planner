import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { FluidProvider } from '@fluid-design/fluid-ui';
import './index.css';
import App from './App.jsx';
import { StoreProvider } from './lib/store.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <StoreProvider>
      <FluidProvider>
        <App />
      </FluidProvider>
    </StoreProvider>
  </StrictMode>
);
