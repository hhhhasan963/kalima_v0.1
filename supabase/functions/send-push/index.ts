// الإشعارات عبر Firebase (FCM HTTP v1). المعلمون فقط، عدا الاستدعاء المجدول (x-cron-secret).
// الأسرار: FCM_SERVICE_ACCOUNT (ملف حساب الخدمة JSON) و CRON_SECRET (للإشعارات المجدولة)
// الإجراءات (action): send (فوري) · schedule · cancel · dispatch (من pg_cron)
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret, x-app-version',
};
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));

async function accessToken(sa: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${enc({ alg: 'RS256', typ: 'JWT' })}.${enc({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`;
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned)));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${b64url(sig)}` }),
  });
  if (!res.ok) throw new Error('google auth failed');
  return (await res.json()).access_token as string;
}

type Db = ReturnType<typeof createClient>;
type Msg = { id: string; title: string; body: string; category: string; user_ids: string[] | null; teacher_id?: string | null };

// طلاب المعلم (غير المرتبطين بمعلم يتبعون الافتراضي)
async function studentsOf(db: Db, teacher: string): Promise<string[]> {
  const { data, error } = await db.rpc('students_of', { p_teacher: teacher });
  if (error) throw error;
  return (data as string[]) || [];
}
const CATS = ['announce', 'reminder', 'lessons', 'cheer', 'urgent'];

// يرسل إشعاراً إلى قائمة رموز (50 دفعة واحدة). channel = قناة أندرويد (تُنشأ في التطبيق؛ إن لم توجد يستعمل النظام القناة الافتراضية)
async function sendTokens(db: Db, tokens: string[], notification: { title: string; body: string }, data: Record<string, string>, channel: string) {
  const sa = JSON.parse(Deno.env.get('FCM_SERVICE_ACCOUNT')!);
  const bearer = await accessToken(sa);
  let sent = 0;
  for (let i = 0; i < tokens.length; i += 50) {
    await Promise.all(
      tokens.slice(i, i + 50).map(async (token) => {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: { token, notification, data, android: { priority: 'high', notification: { channel_id: channel } } } }),
        });
        if (res.ok) sent++;
        else if (res.status === 404) await db.from('push_tokens').delete().eq('token', token); // تطبيق محذوف
      })
    );
  }
  return sent;
}

// يرسل إلى أجهزة المستلمين ويُرجع {sent,total}. المستلمون يُحسبون لحظة الإرسال (لا لحظة الجدولة).
async function deliver(db: Db, m: Msg) {
  const { data: staff } = await db.from('teachers').select('user_id');
  const skip = new Set((staff || []).map((t: { user_id: string }) => t.user_id));
  let wanted = m.user_ids ? new Set(m.user_ids) : null;
  // إشعار معلم: لا يصل إلا إلى طلابه الحاليين. teacher_id الفارغ = إشعار من المدير
  if (m.teacher_id) {
    const mine = await studentsOf(db, m.teacher_id);
    wanted = new Set(wanted ? mine.filter((id) => wanted!.has(id)) : mine);
  }
  // من كتم هذا التصنيف لا يصله (العاجل لا يُكتم)
  const muted = new Set<string>();
  if (m.category !== 'urgent') {
    const { data: mu } = await db.from('push_prefs').select('user_id').contains('muted', [m.category]);
    (mu || []).forEach((r: { user_id: string }) => muted.add(r.user_id));
  }
  const tokens: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('push_tokens').select('token,user_id').order('token').range(from, from + 999);
    if (error) throw error;
    data.forEach((r: { token: string; user_id: string }) => {
      if (muted.has(r.user_id)) return;
      if (wanted ? wanted.has(r.user_id) : !skip.has(r.user_id)) tokens.push(r.token);
    });
    if (data.length < 1000) break;
  }
  if (!tokens.length) return { sent: 0, total: 0 };

  const sent = await sendTokens(db, tokens, { title: m.title, body: m.body }, { category: m.category, id: m.id }, 'kalima_' + m.category);
  return { sent, total: tokens.length };
}

// يسجّل النتيجة في السجل
async function run(db: Db, m: Msg) {
  try {
    const r = await deliver(db, m);
    await db.from('push_log').update({ status: 'sent', sent_at: new Date().toISOString(), ...r }).eq('id', m.id);
    return r;
  } catch (e) {
    console.error(e);
    await db.from('push_log').update({ status: 'failed', sent_at: new Date().toISOString() }).eq('id', m.id);
    throw e;
  }
}

// بلاغ جديد من طالب ← إشعار للمعلمين. يُسمح به لأي مستخدم مسجّل لكن لبلاغه هو، وحديثاً (10 دقائق)، ومرة واحدة،
// وبحد أقصى إشعار واحد كل 10 دقائق للمعلمين (البلاغات التالية تُحسب ولا تُنبَّه). لا يُسجَّل في push_log فلا يظهر في صناديق الطلاب.
async function reportAlert(db: Db, uid: string, id: unknown) {
  if (typeof id !== 'string') return { ok: false };
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const mine = new Date().toISOString();
  const { data: claimed } = await db
    .from('content_reports')
    .update({ notified_at: mine })
    .eq('id', id)
    .eq('user_id', uid)
    .is('notified_at', null)
    .gt('created_at', since)
    .select('id,teacher_id');
  if (!claimed || !claimed.length) return { ok: true, sent: 0 };
  // أسبق تنبيه ضمن النافذة يفوز (عند التساوي الأصغر معرّفاً) فلا نتجاهل الاثنين معاً
  const owner = (claimed[0] as { teacher_id: string | null }).teacher_id;
  if (!owner) return { ok: true, sent: 0 };
  const { count: earlier } = await db
    .from('content_reports')
    .select('id', { count: 'exact', head: true })
    .gt('notified_at', since)
    .eq('teacher_id', owner)
    .or(`notified_at.lt.${mine},and(notified_at.eq.${mine},id.lt.${id})`);
  if (earlier) return { ok: true, throttled: true };
  const { count: open } = await db.from('content_reports').select('id', { count: 'exact', head: true }).eq('status', 'open').eq('teacher_id', owner);
  // معلم الطالب والمديرون، دون تكرار
  const { data: admins } = await db.from('admins').select('user_id');
  const to = [...new Set([owner, ...(admins || []).map((t: { user_id: string }) => t.user_id)])];
  const { data: toks } = await db.from('push_tokens').select('token').in('user_id', to);
  const tokens = (toks || []).map((r: { token: string }) => r.token);
  if (!tokens.length) return { ok: true, sent: 0 };
  const body = open && open > 1 ? `لديك ${open} بلاغات مفتوحة. افتح «بلاغات المحتوى».` : 'أبلغ طالب عن خطأ. افتح «بلاغات المحتوى».';
  return { ok: true, sent: await sendTokens(db, tokens, { title: 'بلاغ جديد على المحتوى', body }, { target: 'reports' }, 'kalima_announce') };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const input = await req.json().catch(() => ({}));

    // استدعاء المجدول (كل دقيقة)
    const cron = Deno.env.get('CRON_SECRET');
    if (input.action === 'dispatch') {
      if (!cron || req.headers.get('x-cron-secret') !== cron) return reply({ error: 'forbidden' }, 403);
      const { data: due } = await db.rpc('claim_due_push');
      let done = 0;
      for (const m of due || []) {
        try {
          await run(db, m);
          done++;
        } catch { /* سُجّل كفاشل */ }
      }
      return reply({ dispatched: done });
    }

    const jwt = (req.headers.get('Authorization') || '').replace('Bearer ', '');
    const { data: auth } = await db.auth.getUser(jwt);
    if (!auth?.user) return reply({ error: 'unauthorized' }, 401);
    if (input.action === 'report_alert') return reply(await reportAlert(db, auth.user.id, input.id));

    const { data: teacher } = await db.from('teachers').select('user_id').eq('user_id', auth.user.id).maybeSingle();
    if (!teacher) return reply({ error: 'forbidden' }, 403);

    const uid = auth.user.id;
    const { data: adminRow } = await db.from('admins').select('user_id').eq('user_id', uid).maybeSingle();
    const isAdmin = !!adminRow;

    if (input.action === 'cancel') {
      let q = db.from('push_log').update({ status: 'cancelled' }).eq('id', input.id).eq('status', 'scheduled');
      if (!isAdmin) q = q.eq('teacher_id', uid);
      const { data } = await q.select('id');
      return reply({ cancelled: (data || []).length });
    }

    const { title, body, userIds, scheduledFor } = input;
    const category = input.category ?? 'announce';
    if (!CATS.includes(category)) return reply({ error: 'bad category' }, 400);
    if (typeof title !== 'string' || typeof body !== 'string' || !title || !body || title.length > 60 || body.length > 200)
      return reply({ error: 'bad request' }, 400);
    if (userIds !== null && !(Array.isArray(userIds) && userIds.length && userIds.length <= 5000)) return reply({ error: 'bad request' }, 400);

    if (userIds && !isAdmin) {
      const mine = new Set(await studentsOf(db, uid));
      if (!userIds.every((id: string) => mine.has(id))) return reply({ error: 'forbidden' }, 403);
    }
    // المدير يستطيع مخاطبة أي حساب بعينه. «الجميع» من داخل التطبيق = طلابه
    const teacherId = isAdmin && userIds ? null : uid;

    if (input.action === 'schedule') {
      const at = Date.parse(scheduledFor);
      const now = Date.now();
      if (!(at > now + 30_000) || at > now + 90 * 864e5) return reply({ error: 'bad time' }, 400);
      const { data, error } = await db
        .from('push_log')
        .insert({ title, body, category, user_ids: userIds, teacher_id: teacherId, status: 'scheduled', scheduled_for: new Date(at).toISOString(), created_by: auth.user.id })
        .select('id')
        .single();
      if (error) throw error;
      return reply({ scheduled: true, id: data.id });
    }

    // إرسال فوري
    const { data: row, error } = await db
      .from('push_log')
      .insert({ title, body, category, user_ids: userIds, teacher_id: teacherId, status: 'sending', created_by: auth.user.id })
      .select('id')
      .single();
    if (error) throw error;
    return reply(await run(db, { id: row.id, title, body, category, user_ids: userIds, teacher_id: teacherId }));
  } catch (e) {
    console.error(e);
    return reply({ error: 'server error' }, 500);
  }
});
