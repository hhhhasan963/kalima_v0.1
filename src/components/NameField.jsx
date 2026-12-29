import { useState } from 'react';
import { useStore } from '../hooks/useStore.jsx';

// الاسم يُعرض نصاً، ولا يتغيّر إلا بعد «تعديل» ثم «حفظ»
export default function NameField() {
  const { S, patch } = useStore();
  const [draft, setDraft] = useState(null); // null = وضع العرض

  if (draft === null)
    return (
      <div className="nm-row">
        <b dir="auto">{S.name || 'بلا اسم'}</b>
        <button type="button" className="nm-edit" aria-label="تعديل الاسم" title="تعديل الاسم" onClick={() => setDraft(S.name || '')}>
          ✏️
        </button>
      </div>
    );

  const save = () => {
    patch({ name: draft.trim() });
    setDraft(null);
  };
  return (
    <div className="nm-row">
      <input autoFocus maxLength={20} placeholder="اكتب اسمك" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
      <button type="button" className="btn p" onClick={save}>حفظ</button>
      <button type="button" className="btn" onClick={() => setDraft(null)}>إلغاء</button>
    </div>
  );
}
