import Sheet from './Sheet.jsx';

// رسالة قصيرة بزر واحد
export default function NoticeSheet({ open, title, message, onClose }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="sheet-msg">{message}</p>
      <div className="sheet-actions">
        <button className="primary" onClick={onClose}>حسناً</button>
      </div>
    </Sheet>
  );
}
