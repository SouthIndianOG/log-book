import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY')!
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')!
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)

// Triggered daily at 5pm IST by a Supabase Cron Job (see
// supabase/migrations/0003_evening_nudge_cron.sql). Uses the service role
// key to read across all users' active cases — this function is not
// reachable with the anon key, only via the cron job's own service-role
// auth header.
Deno.serve(async () => {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
  // The cron fires at 17:00 IST, but Deno runs in UTC. Use the IST calendar
  // date to match the entry_date the phone stamps.
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10)

  const { data: cases, error: casesError } = await supabase
    .from('cases')
    .select('id, user_id')
    .eq('status', 'active')
  if (casesError) throw casesError

  const { data: todaysEntries, error: entriesError } = await supabase
    .from('case_entries')
    .select('case_id')
    .eq('entry_date', today)
  if (entriesError) throw entriesError

  const loggedCaseIds = new Set((todaysEntries ?? []).map((e) => e.case_id))
  const unloggedByUser = new Map<string, number>()
  for (const c of cases ?? []) {
    if (!loggedCaseIds.has(c.id)) {
      unloggedByUser.set(c.user_id, (unloggedByUser.get(c.user_id) ?? 0) + 1)
    }
  }

  // Follow-up calls due for patients still waiting for / booked for surgery
  const { data: dueCalls, error: callsError } = await supabase
    .from('planned_surgeries')
    .select('user_id')
    .in('status', ['waiting', 'booked'])
    .lte('next_call_date', today)
  if (callsError) throw callsError

  const callsByUser = new Map<string, number>()
  for (const p of dueCalls ?? []) {
    callsByUser.set(p.user_id, (callsByUser.get(p.user_id) ?? 0) + 1)
  }
  if (unloggedByUser.size === 0 && callsByUser.size === 0) return new Response('nothing to nudge', { status: 200 })

  const { data: subs, error: subsError } = await supabase
    .from('push_subscriptions')
    .select('user_id, endpoint, p256dh, auth_key')
  if (subsError) throw subsError

  let sent = 0
  for (const sub of subs ?? []) {
    const unlogged = unloggedByUser.get(sub.user_id) ?? 0
    const calls = callsByUser.get(sub.user_id) ?? 0
    if (!unlogged && !calls) continue
    // Counts only: no patient names or numbers go into the push message
    const parts = [
      unlogged ? `${unlogged} active case${unlogged === 1 ? '' : 's'} not logged today` : null,
      calls ? `${calls} follow-up call${calls === 1 ? '' : 's'} due` : null,
    ].filter(Boolean)
    const payload = JSON.stringify({
      title: unlogged ? 'Unlogged cases' : 'Follow-up calls due',
      body: parts.join(' · '),
      url: '/',
    })
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } },
        payload,
      )
      sent++
    } catch (err) {
      const statusCode = (err as { statusCode?: number } | null)?.statusCode
      if (statusCode === 404 || statusCode === 410) {
        // subscription expired/revoked — drop it so future runs stop retrying
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
      }
    }
  }

  return new Response(`sent ${sent}`, { status: 200 })
})
