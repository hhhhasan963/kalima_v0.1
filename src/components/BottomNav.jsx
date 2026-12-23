import { useEffect, useRef } from 'react';
import { useStore } from '../hooks/useStore.jsx';
import { useFx } from '../hooks/useFx.jsx';
import { useContext } from 'react';
import { Icon, Ico } from './Icons.jsx';
import { UiContext } from './Hero.jsx';
import { setTabsSlot, useHeroState } from '../lib/heroBus.js';

const ITEMS = [
  ['home', 'الرئيسية'],
  ['words', 'كلماتي'],
  ['lesson', 'درسي'],
  ['ach', 'الإنجازات'],
  ['me', 'الملف الشخصي'],
];

// عرض الشريط الجانبي (على الحاسوب): من 76px (أيقونات فقط) إلى ربع الشاشة
const sbMax = () => Math.max(120, Math.floor(document.documentElement.clientWidth * 0.25));
function sbSet(w) {
  w = Math.max(76, Math.min(sbMax(), Math.round(w)));
  document.body.style.setProperty('--sbw', w + 'px');
  document.body.classList.toggle('sbm', w < 150);
  return w;
}
const sbCur = () => parseInt(document.body.style.getPropertyValue('--sbw')) || 260;

// رأس الشريط الجانبي (الشاشة العريضة فقط): رجوع + الوضع المظلم + عنوان الصفحة عندما يخرج الهيرو من الشاشة
function SideHeader() {
  const { goBack, dark, toggleTheme } = useContext(UiContext);
  const hero = useHeroState();
  return (
    <div id="sbh">
      <div className="sbr2">
        {hero?.back && (
          <button type="button" className="sbc" aria-label="رجوع" onClick={goBack}>
            <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        )}
        {hero?.bell && (
          <button type="button" className={'sbc sbb ' + (dark ? 'sun' : 'moon')} aria-label="الإشعارات" onClick={hero.bell.onClick}>
            <svg viewBox="0 0 24 24"><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 19a2 2 0 0 0 4 0" /></svg>
            {hero.bell.count > 0 && <i className="bdg">{hero.bell.count > 9 ? '9+' : hero.bell.count}</i>}
          </button>
        )}
        <button type="button" className="sbc" aria-label="الوضع المظلم" onClick={toggleTheme}>
          <Ico n={dark ? 'sun' : 'moon'} />
        </button>
      </div>
      <b className="sbtt" style={{ opacity: hero ? hero.p : 0 }} aria-hidden={!hero || hero.p < 0.5}>{hero?.title}</b>
    </div>
  );
}

export default function BottomNav({ selected, onGo, items = ITEMS }) {
  const { S, patch, dueList } = useStore();
  const { tick } = useFx();
  const n = dueList.length;
  const dragging = useRef(false);

  // تطبيق العرض المحفوظ (أو الافتراضي) وإعادة تطبيقه عند تغيّر حجم النافذة
  useEffect(() => {
    const apply = () => sbSet(S.sbw !== undefined ? S.sbw : innerWidth < 1200 ? 76 : 260);
    apply();
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, [S.sbw]);

  const toggle = (e) => {
    e.stopPropagation();
    const c = sbCur();
    if (c >= 150) patch({ sbl: c, sbw: sbSet(76) });
    else patch({ sbw: sbSet(S.sbl || 260) });
  };

  const endDrag = () => {
    if (!dragging.current) return;
    dragging.current = false;
    document.body.classList.remove('dg');
    patch({ sbw: sbSet(sbCur()) });
  };

  return (
    <div id="bn">
      <SideHeader />
      <div id="sbtabs" ref={setTabsSlot} />
      {items.map(([k, label]) => {
        const badge = k === 'words';
        return (
          <button
            key={k}
            data-v={k}
            title={label}
            data-n={badge ? (n > 9 ? '9+' : n) : undefined}
            className={badge && n > 0 && !S.nb ? 'dot' : ''}
            aria-selected={selected === k}
            onClick={() => {
              tick();
              onGo(k);
            }}
          >
            <Icon name={k} />
            {label}
          </button>
        );
      })}
      <button id="sbt" aria-label="تصغير أو تكبير الشريط الجانبي" onClick={toggle}>
        <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg>
      </button>
      <div
        id="sbr"
        title="اسحب لتغيير عرض الشريط"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          document.body.classList.add('dg');
          dragging.current = true;
        }}
        onPointerMove={(e) => {
          if (dragging.current) sbSet(document.documentElement.clientWidth - e.clientX);
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={() => patch({ sbw: sbSet(sbCur() >= 150 ? 76 : Math.min(260, sbMax())) })}
      />
    </div>
  );
}
