import { useState } from 'react';
import { isPass } from '../lib/grades.js';

export default function CourseCard({ course, pass }) {
  const [open, setOpen] = useState(false);
  const ok = isPass(course, pass);
  return (
    <button type="button" className={`course ${ok ? 't-vg' : 't-fail'}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
      <span className="c-head">
        <span className="c-name">{course.name}</span>
        <b className="c-total">{course.total}</b>
      </span>
      {open && (
        <span className="c-more">
          <span className="c-line">
            <small>{course.label}</small>
          </span>
          {course.practical && (
            <span className="c-parts">
              <span>
                <small>النظري</small>
                <b>{course.theory ?? '—'}</b>
              </span>
              <span>
                <small>العملي</small>
                <b>{course.practical}</b>
              </span>
            </span>
          )}
          {course.prev.length > 0 && (
            <span className="c-prev">
              <small>العلامات السابقة</small>
              {course.prev.map((p) => (
                <span key={p.order} className="c-prow">
                  <span>{p.label}</span>
                  <b className={isPass(p, pass) ? 'ok' : 'bad'}>{p.total}</b>
                </span>
              ))}
            </span>
          )}
        </span>
      )}
    </button>
  );
}
