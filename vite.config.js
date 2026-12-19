import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' مهم: داخل التطبيق تُحمَّل الملفات من نظام الجوال لا من جذر موقع.
export default defineConfig({
  base: './',
  plugins: [react()],
});
