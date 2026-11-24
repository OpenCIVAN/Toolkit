// SPDX-License-Identifier: BSD-3-Clause
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installCivaGlobal } from '../../civa-global.js';
import { E2eApp } from './E2eApp.js';

const tracker = installCivaGlobal();
const root = document.getElementById('root');
if (!root) throw new Error('#root missing from spike-e2e.html');

createRoot(root).render(
  <StrictMode>
    <E2eApp tracker={tracker} />
  </StrictMode>,
);
