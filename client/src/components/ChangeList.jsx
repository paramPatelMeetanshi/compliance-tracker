import { ArrowRight } from 'lucide-react';
import { useApp } from '../ctx.js';
import { describeValue, fieldLabel } from '../fieldmeta.js';

// Shows "what will change" as Field | Before -> After.
export default function ChangeList({ entity, changes, entityLabel, created }) {
  const app = useApp();
  const rows = (changes || []).filter((c) => !(entity === 'register' && c.field === 'updateCompany' && !c.to));
  if (!rows.length) return null;
  return (
    <table className="t changes">
      <thead><tr><th>{entityLabel || 'Field'}</th>{created ? null : <><th>Before</th><th /></>}<th>{created ? 'Value' : 'After'}</th></tr></thead>
      <tbody>{rows.map((c) => (
        <tr key={c.field}><td className="muted">{fieldLabel(app, entity, c.field)}</td>
          {created ? null : <><td>{describeValue(app, entity, c.field, c.from)}</td><td className="arrow"><ArrowRight size={14} /></td></>}
          <td><b>{describeValue(app, entity, c.field, c.to)}</b></td></tr>))}</tbody>
    </table>
  );
}
