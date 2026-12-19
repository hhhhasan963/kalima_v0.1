import { useCallback, useEffect, useRef } from 'react';
import Icon from './Icon.jsx';
import { useSettings } from '../lib/SettingsContext.jsx';
import { resolveTheme } from '../lib/settings.js';
import logo from '../assets/logo.png';

// ===== هيدر «هيرو» عائم (منقول من تطبيق كلمة) =====
// بطاقة علوية عائمة (هامش 12px وزوايا مدوّرة) تتحوّل مع التمرير إلى شريط بعرض الصفحة وارتفاع 52px مثبّت في الأعلى،
// ثم تعود للكبر عند الرجوع للأعلى. العنوان نفسه ينتقل من مكانه الكبير إلى منتصف الشريط ويصغر خطه،
// والشعار (إن وُجد) ينتقل إلى خانته في الشريط. الباقي (الشارة والنص الفرعي والمعلومات) يتلاشى.

export function HeroText({ badge, title, sub, meta }) {
  return (
    <>
      {badge && <span className="badge">{badge}</span>}
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
      {meta && <div className="meta">{meta}</div>}
    </>
  );
}

// زر دائري داخل الشريط (رجوع، تحديث، مشاركة ...)
export function HeroChip({ icon, label, onClick, disabled, spin }) {
  return (
    <button className={'hchip' + (spin ? ' spin' : '')} aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      <Icon name={icon} size={19} stroke={2.4} />
    </button>
  );
}

const BAR = 52; // ارتفاع الشريط المصغّر
const BAR_LOGO = 34; // حجم الشعار في الشريط

// موضع عنصر داخل البطاقة (نسبةً لها) بسلسلة offsetParent
const rel = (el, top) => {
  let x = 0;
  let y = 0;
  while (el && el !== top) {
    x += el.offsetLeft;
    y += el.offsetTop;
    el = el.offsetParent;
  }
  return { x, y };
};

// props: onBack (يُظهر زر الرجوع) · actions (أزرار الشريط، وإلا زر السمة) · showLogo (الشعار يتحرّك إلى الشريط)
//        sig (يتغيّر عند تغيّر المحتوى فيُعاد القياس) · active (false إذا كانت الصفحة مخفية في تبويب)
export default function Hero({ title, onBack, actions, showLogo = false, sig = '', active = true, bar, children }) {
  const { settings, update } = useSettings();
  const dark = resolveTheme(settings.theme) === 'dark';

  const ref = useRef(null);
  const lines = !!bar;
  const tall = bar > 1;
  const MV = useRef([]);
  const BH = useRef(BAR);
  const htText = useRef(null);
  const HH = useRef(0); // الارتفاع الكامل
  const HM = useRef({ t: 0, l: 0, r: 0 }); // هوامش البطاقة الأصلية من CSS
  const HS = useRef(null); // موضع العنوان الكبير
  const FT = useRef(0);
  const HL = useRef(null); // هندسة الشعار
  const RES = useRef(56); // عرض المحجوز على كل جانب من الشريط (أزرار)
  const KF = useRef(1); // معامل حجم الخط (الإعدادات)

  // q = مقدار «الطفو»: 12px عند الأعلى ثم 0 عند التصاقها بالحافة. top يضيف شريط الحالة (--sat)
  const geo = (h, p) => {
    const q = 12 * (1 - p);
    h.style.top = `calc(var(--sat, 0px) + ${q}px)`;
    h.style.marginTop = HM.current.t + q + 'px';
    h.style.marginLeft = HM.current.l + q + 'px';
    h.style.marginRight = HM.current.r + q + 'px';
    return HM.current.t + q;
  };

  const upd = useCallback(() => {
    const h = ref.current;
    if (!h || HH.current < 80 || !h.offsetParent) return;
    const y = Math.max(0, window.scrollY);
    const cur = Math.max(BH.current, HH.current - y);
    const p = Math.min(1, y / (HH.current - BH.current));
    const mt = geo(h, p);
    const W = h.clientWidth;
    h.style.height = cur + 'px';
    h.style.marginBottom = FT.current - mt - cur + 'px'; // يبقى تخطيط ما تحتها ثابتاً أثناء التصغير
    const tr = 24 * (1 - p);
    const br = 24 - 6 * p;
    h.style.borderRadius = `${tr}px ${tr}px ${br}px ${br}px`;
    h.style.boxShadow = p > 0.02 ? `0 8px 18px -10px rgba(0,0,0,${0.55 * p})` : 'none';
    h.style.setProperty('--ln', 1 - p);
    const f = Math.max(0, 1 - p * (lines ? 6 : 2.2));
    h.querySelectorAll('.hbody .badge,.hbody p,.hbody .meta,.hbody .logo,.hbody .lead').forEach((x) => {
      x.style.opacity = f;
      x.style.pointerEvents = f < 0.3 ? 'none' : '';
    });
    MV.current.forEach((m) => {
      m.el.style.transform = `translateY(${m.dy * p}px) scale(${1 + (m.s - 1) * p})`;
      m.el.style.setProperty('--chip', 1 - p);
    });
    const [first, second] = tall ? h.querySelector('.hx')?.children || [] : [];
    if (first && second) {
      const down = Math.min(1, p * 2);
      const across = Math.max(0, p * 2 - 1);
      const gap = first.offsetLeft - second.offsetLeft;
      first.style.transform = `translate(${-gap * across}px, ${-22 * down}px)`;
      second.style.transform = `translateY(${22 * down}px)`;
    }
    // الشعار يتحرّك ويصغر من مكانه الكبير إلى خانته في الشريط
    const hl = h.querySelector('.hl');
    const L0 = HL.current;
    if (hl && L0) {
      const k = 1 - (1 - p) ** 3;
      const s = L0.s + (BAR_LOGO - L0.s) * k;
      hl.style.width = hl.style.height = s + 'px';
      hl.style.left = L0.x + (W - BAR_LOGO - 6 - L0.x) * k + 'px';
      hl.style.top = L0.y + (L0.ty - L0.y) * k + 'px';
      hl.style.opacity = 1;
    }
    const ht = h.querySelector('.ht');
    const S0 = HS.current;
    if (ht && S0) {
      // العنوان ينزلق من مكانه إلى منتصف الشريط ويصغر خطه إلى 17px
      const w = S0.w + 8 + (W - 2 * RES.current - S0.w - 8) * p; // 8px سماح كي لا يلتف السطر بفرق كسور البكسل
      const hh = S0.h + (BH.current - S0.h) * p;
      const cx = W / 2 + S0.cx * (1 - p);
      const tp = S0.t * (1 - p);
      ht.style.opacity = 1;
      ht.style.left = cx - w / 2 + 'px';
      ht.style.top = tp + 'px';
      ht.style.width = w + 'px';
      ht.style.height = hh + 'px';
      ht.style.fontSize = S0.fs + (17 * KF.current - S0.fs) * p + 'px'; // 17px عند الحجم العادي، ويتبع إعداد حجم الخط
      const sp = ht.firstChild;
      if (sp && sp.style) sp.style.webkitLineClamp = p > 0.6 ? 2 : 8;
    }
  }, []); // eslint-disable-line

  const measure = useCallback(() => {
    const h = ref.current;
    if (!h || !h.offsetParent) return;
    h.style.cssText = '';
    KF.current = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
    const cs = getComputedStyle(h);
    BH.current = tall ? Math.round(40 + 52 * KF.current) : BAR;
    h.style.setProperty('--barh', BH.current + 'px');
    h.parentElement?.style.setProperty('--barh', BH.current + 'px');
    HM.current = { t: parseFloat(cs.marginTop) || 0, l: parseFloat(cs.marginLeft) || 0, r: parseFloat(cs.marginRight) || 0 };
    MV.current = [...h.querySelectorAll('[data-bar]')].map((el) => {
      el.style.transform = '';
      const o = rel(el, h);
      const k = BH.current / (tall ? 92 : BAR);
      const n = Number(el.dataset.bar);
      const center = tall ? [21, 47, 72][n - 1] * k : BH.current / 2;
      const size = (tall ? [15, 16, 12][n - 1] : 18) * KF.current;
      const avail = h.clientWidth + 2 * (12) - 112;
      const s = Math.min(size / parseFloat(getComputedStyle(el).fontSize), avail / el.offsetWidth);
      return { el, s, dy: center - (o.y + el.offsetHeight / 2) };
    });
    const t = h.querySelector('.hbody h1');
    if (t) t.style.visibility = 'visible';
    geo(h, 0);
    h.style.height = 'auto';
    h.style.marginBottom = '0px';
    HH.current = h.offsetHeight;
    FT.current = HM.current.t + 12 + HH.current + 16;
    // مسافة التصغير (الارتفاع الكامل - الشريط): نضمن أن الصفحة تتمرّر بهذا القدر على الأقل ليصغّر الهيدر حتى في الصفحات القصيرة
    h.parentElement?.style.setProperty('--hc', Math.max(0, HH.current - BH.current) + 'px');
    const hs = h.querySelector('.hs');
    const hx = h.querySelector('.hx');
    RES.current = Math.max(hs ? hs.offsetWidth : 0, hx ? hx.offsetWidth : 0, 36) + 20;
    const ht = h.querySelector('.ht');
    if (t && ht && htText.current) {
      const c = getComputedStyle(t);
      const o = rel(t, h);
      const W0 = h.clientWidth;
      const fs = parseFloat(c.fontSize);
      const lh = parseFloat(c.lineHeight);
      HS.current = { cx: o.x + t.offsetWidth / 2 - W0 / 2, t: o.y, w: t.offsetWidth, h: t.offsetHeight, fs };
      htText.current.textContent = t.textContent;
      ht.style.direction = c.direction;
      ht.style.fontFamily = c.fontFamily;
      ht.style.fontWeight = c.fontWeight;
      ht.style.color = c.color;
      ht.style.textShadow = c.textShadow;
      ht.style.lineHeight = isNaN(lh) ? '1.3' : (lh / fs).toFixed(3);
      t.style.visibility = 'hidden'; // العنوان الكبير يحلّ محله .ht المتحرّك
    }
    const lgEl = h.querySelector('.hbody .logo');
    const hl = h.querySelector('.hl');
    if (hl && lgEl && lgEl.offsetWidth > 8) {
      const o = rel(lgEl, h);
      HL.current = { x: o.x, y: o.y, s: lgEl.offsetWidth, ty: (BH.current - BAR_LOGO) / 2 };
      lgEl.style.visibility = 'hidden'; // الشعار الكبير يحلّ محلّه .hl المتحرّك
      hl.style.display = 'block';
    } else if (hl) {
      HL.current = null;
      hl.style.display = 'none';
      if (lgEl) lgEl.style.visibility = '';
    }
    upd();
  }, [upd]); // eslint-disable-line

  // إعادة القياس عند تغيّر المحتوى أو إظهار الصفحة أو حجم الخط، وبعد تحميل الخط
  useEffect(() => {
    if (!active) return undefined;
    const t1 = setTimeout(measure, 0);
    const t2 = setTimeout(measure, 350);
    document.fonts?.ready.then(measure);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [active, sig, settings.fontScale, measure]);

  // عند إزالة الهيدر نفكّ أثره على الصفحة
  useEffect(() => {
    const host = ref.current?.parentElement;
    return () => host?.style.removeProperty('--hc');
  }, []);

  useEffect(() => {
    upd();
  });

  useEffect(() => {
    window.addEventListener('scroll', upd, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', upd);
      window.removeEventListener('resize', measure);
    };
  }, [upd, measure]);

  return (
    <header ref={ref} className={'hero2' + (tall ? ' tall' : '')}>
      <div className="hbar">
        <span className="hs">
          {onBack && (
            <button className="hchip" aria-label="رجوع" onClick={onBack}>
              <Icon name="back" size={19} stroke={2.4} />
            </button>
          )}
        </span>
        {!lines && (
          <span className="ht" role="heading" aria-level="1">
            <span ref={htText} />
          </span>
        )}
        <span className="hx">
          {actions || (
            <HeroChip icon={dark ? 'sun' : 'moon'} label={dark ? 'الوضع الفاتح' : 'الوضع الداكن'} onClick={() => update({ theme: dark ? 'light' : 'dark' })} />
          )}
        </span>
      </div>
      <div className="hbody">{children}</div>
      {showLogo && (
        <span className="hl" aria-hidden="true">
          <img src={logo} alt="" />
        </span>
      )}
    </header>
  );
}
