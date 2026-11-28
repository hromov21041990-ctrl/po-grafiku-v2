import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { AdminPage } from '../features/admin/AdminPage.jsx';
import { initializeServiceAdmin } from '../features/admin/serviceAdmin.js';
import '../features/admin/admin.css';
import '../features/support/support.css';

const root = createRoot(document.getElementById('root'));
flushSync(() => root.render(<AdminPage />));
initializeServiceAdmin();
