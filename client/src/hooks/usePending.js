import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';

// Requests that are still waiting for the owner. Employees get their own; the owner gets everyone's.
export default function usePending(entity) {
  const [list, setList] = useState([]);
  const reload = useCallback(() => api.get(`/requests?status=pending&entity=${entity}`).then(setList).catch(() => {}), [entity]);
  useEffect(() => { reload(); }, [reload]);
  return useMemo(() => ({
    list, reload,
    byId: new Map(list.filter((r) => r.action !== 'create').map((r) => [r.entityId, r])), // existing record -> its waiting change
    creates: list.filter((r) => r.action === 'create'), // new records that do not exist yet
  }), [list, reload]);
}
