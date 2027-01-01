import { useState } from 'react';
import QuestionsInbox from '../../components/dash/QuestionsInbox.jsx';
import { adminApi, useAdminApi } from './adminApi.js';

export default function AdminQuestions() {
  const [status, setStatus] = useState('new'); const { data, error, reload } = useAdminApi(`/questions?status=${status}`, { every: 60000 });
  return <QuestionsInbox team data={data} error={error} reload={reload} status={status} setStatus={setStatus} save={(id, body) => adminApi(`/questions/${id}`, { method: 'PUT', body })} />;
}
