// حفظ اختيارات الطالب على الجهاز (localStorage داخل التطبيق والمتصفح)
// ليفتح التطبيق مباشرة على صفحة العلامات في المرة القادمة.
import { FACULTIES } from '../data/faculties.js';

const KEY = 'alamati-lite.selection.v2';

export function saveSelection({ facultyId, departmentId, studentId }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ facultyId, departmentId, studentId }));
  } catch {}
}

export function clearSelection() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

// يرجع { faculty, department, studentId } أو null إذا لا يوجد محفوظ صالح
export function loadSelection() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const { facultyId, departmentId, studentId } = JSON.parse(raw);
    const faculty = FACULTIES.find((f) => f.id === facultyId);
    const department = faculty?.departments.find((d) => faculty.deptIds[d] === departmentId);
    if (!department || !/^\d+$/.test(String(studentId))) {
      clearSelection(); // بيانات قديمة أو تالفة
      return null;
    }
    return { faculty, department, studentId: String(studentId) };
  } catch {
    return null;
  }
}
