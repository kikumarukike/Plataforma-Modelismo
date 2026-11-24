import { useEffect, useState } from 'react';
import { subscribePending } from '../api.js';

// Barra indeterminada en el borde superior — visible mientras haya requests en vuelo.
export function PendingBar() {
  const [pending, setPending] = useState(0);

  useEffect(() => subscribePending(setPending), []);

  if (pending === 0) return null;
  return <div className="pending-bar" aria-hidden="true"><div className="pending-bar-fill" /></div>;
}
