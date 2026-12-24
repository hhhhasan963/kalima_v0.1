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
type Msg = { id: string; title: string; body: string; category: string; user_ids: string[] | null };
const CATS = ['announce', 'reminder', 'lessons', 'cheer', 'urgent'];

// يرسل إلى أجهزة المستلمين ويُرجع {sent,total}. المستلمون يُحسبون لحظة الإرسال (لا لحظة الجدولة).
async function deliver(db: Db, m: Msg) {
  const { data: staff } = await db.from('teachers').select('user_id');
  const skip = new Set((staff || []).map((t: { user_id: string }) => t.user_id));
  const wanted = m.user_ids ? new Set(m.user_ids) : null;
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

  const sa = JSON.parse(Deno.env.get('FCM_SERVICE_ACCOUNT')!);
  const bearer = await accessToken(sa);
  let sent = 0;
  for (let i = 0; i < tokens.length; i += 50) {
    await Promise.all(
      tokens.slice(i, i + 50).map(async (token) => {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: {
              token,
              notification: { title: m.title, body: m.body },
              data: { category: m.category, id: m.id },
              // قناة أندرويد لكل تصنيف (تُنشأ في التطبيق؛ إن لم توجد يستعمل النظام القناة الافتراضية)
              android: { priority: 'high', notification: { channel_id: 'kalima_' + m.category } },
            },
          }),
        });
        if (res.ok) sent++;
        else if (res.status === 404) await db.from('push_tokens').delete().eq('token', token); // تطبيق محذوف
      })
    );
  }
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
    const { data: teacher } = await db.from('teachers').select('user_id').eq('user_id', auth.user.id).maybeSingle();
    if (!teacher) return reply({ error: 'forbidden' }, 403);

    if (input.action === 'cancel') {
      const { data } = await db.from('push_log').update({ status: 'cancelled' }).eq('id', input.id).eq('status', 'scheduled').select('id');
      return reply({ cancelled: (data || []).length });
    }

    const { title, body, userIds, scheduledFor } = input;
    const category = input.category ?? 'announce';
    if (!CATS.includes(category)) return reply({ error: 'bad category' }, 400);
    if (typeof title !== 'string' || typeof body !== 'string' || !title || !body || title.length > 60 || body.length > 200)
      return reply({ error: 'bad request' }, 400);
    if (userIds !== null && !(Array.isArray(userIds) && userIds.length && userIds.length <= 5000)) return reply({ error: 'bad request' }, 400);

    if (input.action === 'schedule') {
      const at = Date.parse(scheduledFor);
      const now = Date.now();
      if (!(at > now + 30_000) || at > now + 90 * 864e5) return reply({ error: 'bad time' }, 400);
      const { data, error } = await db
        .from('push_log')
        .insert({ title, body, category, user_ids: userIds, status: 'scheduled', scheduled_for: new Date(at).toISOString(), created_by: auth.user.id })
        .select('id')
        .single();
      if (error) throw error;
      return reply({ scheduled: true, id: data.id });
    }

    // إرسال فوري
    const { data: row, error } = await db
      .from('push_log')
      .insert({ title, body, category, user_ids: userIds, status: 'sending', created_by: auth.user.id })
      .select('id')
      .single();
    if (error) throw error;
    return reply(await run(db, { id: row.id, title, body, category, user_ids: userIds }));
  } catch (e) {
    console.error(e);
    return reply({ error: 'server error' }, 500);
  }
});
