import { useState } from 'react';
import { Panel } from '../../components/dash/Kit.jsx';
import Button from '../../components/ui/Button.jsx';
import { Field, Input } from '../../components/ui/Field.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { adminApi, useAdminApi } from './adminApi.js';

function Form({ value }) {
  const toast = useToast(); const [f, setF] = useState(value); const [busy, setBusy] = useState(false);
  const save = async (e) => { e.preventDefault(); setBusy(true); try { setF(await adminApi('/status/app-release', { method: 'PUT', body: f })); toast({ title: 'اتحفظ' }); } catch (x) { toast({ tone: 'error', title: x.message }); } setBusy(false); };
  return (
    <form onSubmit={save} className="space-y-3">
      <Field label="رقم آخر نسخة على المتجر" hint="الرقم اللي بعد علامة + في سطر version. سيبه 0 لحد ما الأبلكيشن ينزل."><Input inputMode="numeric" value={f.latest} onChange={(e) => setF({ ...f, latest: e.target.value })} /></Field>
      <Field label="أقل نسخة لسه شغالة" hint="اللي أقدم منها لازم يحدّث عشان يكمّل."><Input inputMode="numeric" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} /></Field>
      <Field label="رابط الأبلكيشن"><Input dir="ltr" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></Field>
      <Button type="submit" size="sm" loading={busy}>احفظ</Button>
    </form>
  );
}

/** After an update is live on Google Play: write its number here and the app tells the shoppers who still have the old one. */
export default function AppReleasePanel() {
  const { data } = useAdminApi('/status/app-release');
  return <Panel title="تحديث أبلكيشن العملاء">{data && <Form value={data} />}</Panel>;
}
