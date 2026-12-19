import Sheet from './Sheet.jsx';

// الجهاز مرتبط برقم جامعي: خيار الانتقال إليه عند فتح التطبيق
export function SwitchPrompt({ open, binding, onSwitch, onClose }) {
  return (
    <Sheet open={open} onClose={onClose} title="هذا الجهاز مرتبط برقم جامعي">
      {binding && (
        <div className="claim-card">
          {binding.name && <b>{binding.name}</b>}
          <span>الرقم الجامعي <bdi dir="ltr">{binding.universityId}</bdi></span>
        </div>
      )}
      <p className="sheet-msg">هل تريد الانتقال إلى علامات هذا الطالب؟</p>
      <div className="sheet-actions">
        <button className="primary" onClick={onSwitch}>نعم، انتقل</button>
        <button className="ghost" onClick={onClose}>لا</button>
      </div>
    </Sheet>
  );
}

// بحث عن رقم آخر: يُعاد المستخدم إلى الرقم المرتبط (الإغلاق = متابعة)
export function BoundNotice({ open, binding, onContinue }) {
  return (
    <Sheet open={open} onClose={onContinue} title="هذا الجهاز مرتبط برقم جامعي آخر">
      {binding && (
        <div className="claim-card">
          {binding.name && <b>{binding.name}</b>}
          <span>الرقم الجامعي <bdi dir="ltr">{binding.universityId}</bdi></span>
        </div>
      )}
      <p className="sheet-msg">سيتم الرجوع إلى الرقم السابق وعرض علاماته.</p>
      <div className="sheet-actions">
        <button className="primary" onClick={onContinue}>متابعة</button>
      </div>
    </Sheet>
  );
}
