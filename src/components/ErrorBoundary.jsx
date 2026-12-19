import { Component } from 'react';

// يلتقط أخطاء الرسم ويعرض شاشة بسيطة بدل الشاشة البيضاء. لا يعتمد على أي سياق في التطبيق.
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    console.error('UI error', error, info?.componentStack);
    document.getElementById('boot')?.remove();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const dark = document.documentElement.dataset.theme === 'dark';
    const c = dark ? { bg: '#0D1524', card: '#16233A', ink: '#E8EEF8', muted: '#9FB0C8', btn: '#2F7BD8' } : { bg: '#F4F9FF', card: '#FFFFFF', ink: '#10244A', muted: '#5B6B86', btn: '#17407F' };
    const btn = { font: 'inherit', fontWeight: 700, fontSize: '1rem', border: 0, borderRadius: 14, padding: '14px 18px', cursor: 'pointer' };
    return (
      <div dir="rtl" role="alert" style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'grid', placeItems: 'center', padding: 24, background: c.bg, color: c.ink, fontFamily: 'Cairo, system-ui, sans-serif' }}>
        <div style={{ width: '100%', maxWidth: 360, display: 'grid', gap: 14, textAlign: 'center', padding: 24, borderRadius: 22, background: c.card }}>
          <h1 style={{ margin: 0, fontSize: '1.3rem' }}>حدث خطأ</h1>
          <p style={{ margin: 0, color: c.muted, lineHeight: 1.7 }}>تعذّر عرض هذه الشاشة. حاول مرة أخرى، وإن تكرر الخطأ أعد تشغيل التطبيق.</p>
          <button style={{ ...btn, background: c.btn, color: '#fff' }} onClick={() => this.setState({ failed: false })}>أعد المحاولة</button>
          <button style={{ ...btn, background: 'transparent', color: c.ink, border: `1px solid ${c.muted}` }} onClick={() => window.location.reload()}>إعادة تشغيل التطبيق</button>
        </div>
      </div>
    );
  }
}
