import { useState } from 'react';
import QuestionsInbox from '../../components/dash/QuestionsInbox.jsx';
import PageTransition from '../../components/PageTransition.jsx';
import { api } from '../../lib/api.js';
import { invalidate, useApi } from '../../lib/hooks.js';

export default function Questions() {
  const [status, setStatus] = useState('new'); const { data, error, reload } = useApi(`/owner/questions?status=${status}`);
  return <PageTransition><QuestionsInbox data={data} error={error} reload={async () => { invalidate('/owner/'); await reload(); }} status={status} setStatus={setStatus} save={(id, body) => api(`/owner/questions/${id}`, { method: 'PUT', body })} /></PageTransition>;
}
