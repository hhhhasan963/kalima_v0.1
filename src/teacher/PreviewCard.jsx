import { useMode } from '../hooks/useMode.jsx';
import { Ico } from '../components/Icons.jsx';

// معاينة تطبيق الطالب من لوحة المعلم: زائر، أو طالب مسجّل، أو طالب يرى كل الدروس. العودة من «حسابي» داخل المعاينة.
export default function PreviewCard() {
  const { startPreview } = useMode();
  return (
    <section className="card tpv" aria-label="معاينة كطالب">
      <div className="tpv-h">
        <Ico n="eye" />
        <b>معاينة كطالب</b>
      </div>
      <p>شاهد التطبيق كما يراه طلابك.</p>
      <ul>
        <li><b>زائر بدون تسجيل:</b> الدرس الأول من كل كتاب مفتوح، والباقي مقفل.</li>
        <li><b>طالب مسجّل:</b> ما يراه طلابك، مع نسخك وما أخفيته أو قفلته.</li>
        <li><b>كل الدروس:</b> كل الدروس المنشورة مفتوحة، حتى ما أخفيته أو قفلته.</li>
      </ul>
      <div className="tpv-b">
        <button type="button" className="btn" id="pv-guest" onClick={() => startPreview('guest')}>زائر بدون تسجيل</button>
        <button type="button" className="btn p" id="pv-student" onClick={() => startPreview('student')}>طالب مسجّل</button>
        <button type="button" className="btn" id="pv-all" onClick={() => startPreview('all')}>كل الدروس</button>
      </div>
      <small>لا يُحتسب شيء من نشاطك في إحصاءات الطلاب، ولا يتغيّر أي تقدّم محفوظ.</small>
    </section>
  );
}
