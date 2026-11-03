// SPDX-License-Identifier: BSD-3-Clause
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { installCivaGlobal } from './civa-global.js';

const root = document.getElementById('root');
if (!root) throw new Error('#root missing from index.html');

createRoot(root).render(
  <StrictMode>
    <App tracker={installCivaGlobal()} />
  </StrictMode>,
);
