import { Component } from 'react';

// يلتقط أي خطأ أثناء العرض (ومنه فشل تحميل ملف lazy) بدل ترك الصفحة فارغة.
// التنسيق مضمّن حتى تظهر الرسالة ولو تعذّر تحميل ملفات CSS.
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error('App crashed:', error, info?.componentStack);
    window.__appUp = true;
    document.getElementById('boot')?.remove(); // شاشة البداية كانت ستغطي الرسالة
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        dir="rtl"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
          padding: 24,
          textAlign: 'center',
          background: '#eef3f1',
          color: '#17302a',
        }}
      >
        <h2 style={{ margin: 0 }}>حدث خطأ غير متوقع</h2>
        <p style={{ margin: 0 }}>أعد تحميل التطبيق. إذا تكرّر الخطأ فأبلغنا.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            font: 'inherit',
            padding: '12px 28px',
            border: 0,
            borderRadius: 12,
            background: '#1f4d43',
            color: '#fff',
          }}
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }
}
