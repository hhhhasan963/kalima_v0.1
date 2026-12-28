// CSV للتصدير إلى Excel: BOM ليقرأ العربية، وتهريب الفواصل وعلامات الاقتباس والأسطر الجديدة،
// وحماية من حقن الصيغ: خلية نصية تبدأ بـ = أو + أو - أو @ تُسبق بـ ' فلا تُنفَّذ في Excel (الأسماء والبريد يكتبها المستخدمون)
const cell = (v) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && isNaN(Number(s))) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

// columns = [{ title, get(row) }]
export function toCsv(columns, rows) {
  const head = columns.map((c) => cell(c.title)).join(',');
  const body = rows.map((r) => columns.map((c) => cell(c.get(r))).join(',')).join('\r\n');
  return '\uFEFF' + head + '\r\n' + (body ? body + '\r\n' : '');
}
