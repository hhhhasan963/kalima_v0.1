import Icon from './Icon.jsx';

export const TABS = [
  { id: 'home', label: 'الرئيسية', icon: 'home' },
  { id: 'grades', label: 'علاماتي', icon: 'chart' },
  { id: 'profile', label: 'الملف الشخصي', icon: 'user' },
  { id: 'settings', label: 'الإعدادات', icon: 'gear' },
];

// شريط التنقل السفلي (جوال وتابلت)
export function TabBar({ tab, onTab }) {
  return (
    <nav className="tabbar" aria-label="التنقل الرئيسي">
      {TABS.map((t) => (
        <button key={t.id} className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => onTab(t.id)}>
          <Icon name={t.icon} size={24} />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}

// قائمة التنقل في اللوحة الجانبية (شاشات كبيرة)
export function SideNav({ tab, onTab }) {
  return (
    <nav className="sidenav" aria-label="التنقل الرئيسي">
      {TABS.map((t) => (
        <button key={t.id} className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => onTab(t.id)}>
          <Icon name={t.icon} size={20} />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
