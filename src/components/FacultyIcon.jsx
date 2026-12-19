// أيقونات الكليات (خطية، تأخذ لون النص)
const PATHS = {
  arts: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 5.5v16M9 8h7M9 12h5" /></>,
  electrical: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  civil: <><path d="M3 21h18M5 21V9l7-5 7 5v12M10 21v-6h4v6" /></>,
  science: <><path d="M9 3h6M10 3v6L4.6 18.5A2 2 0 0 0 6.3 21.5h11.4a2 2 0 0 0 1.7-3L14 9V3M7.5 15h9" /></>,
};

export default function FacultyIcon({ id, size = 26 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[id]}
    </svg>
  );
}
