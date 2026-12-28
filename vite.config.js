import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync } from 'node:fs';

// يرفض بناء نسخة الإنتاج بدون مفاتيح Supabase، حتى لا يُنشَر تطبيق بلا تسجيل دخول
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (mode === 'production' && (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY)) {
    throw new Error(
      'VITE_SUPABASE_URL و VITE_SUPABASE_PUBLISHABLE_KEY غير موجودين. ضعهما في .env أو في أسرار GitHub/متغيرات الاستضافة.'
    );
  }
  // الإشعارات الفورية تُفعَّل تلقائياً إذا وُجد android/app/google-services.json (لا حاجة لمتغير ولا لتعديل ملفات GitHub).
  // بدونه لا يجوز استدعاء register في الإضافة: يغلق التطبيق.
  const push = existsSync('android/app/google-services.json') ? '1' : '0';
  return { plugins: [react()], define: { 'import.meta.env.VITE_PUSH_ENABLED': JSON.stringify(push) } };
});
