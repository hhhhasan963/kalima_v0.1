import Sheet from './Sheet.jsx';

// تأكيد ربط الجهاز بالطالب قبل عرض علاماته (يحمي من خطأ كتابة رقم طالب آخر)
export default function ClaimSheet({ open, student, limit, count, onConfirm, onCancel }) {
  return (
    <Sheet open={open} onClose={onCancel} title="تأكيد الطالب">
      {student && (
        <div className="claim-card">
          <b>{student.name}</b>
          <span>{student.faculty} · {student.department}</span>
          <span>الرقم الجامعي <bdi dir="ltr">{student.id}</bdi></span>
        </div>
      )}
      <p className="sheet-msg">
        سيُربط هذا الجهاز بهذا الطالب.{' '}
        {limit === 1 ? 'لن تستطيع عرض علامات طالب آخر على هذا الجهاز إلا بعد الاشتراك.' : 'يمكنك إضافة طلاب آخرين حتى حدّ اشتراكك.'}
      </p>
      <div className="sheet-actions">
        <button className="primary" onClick={onConfirm}>تأكيد وعرض العلامات</button>
        <button className="ghost" onClick={onCancel}>ليس هذا الطالب</button>
      </div>
    </Sheet>
  );
}
