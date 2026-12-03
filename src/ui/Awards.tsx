import { useEffect, useState } from 'react';
import { onAward } from '../play';
import type { Achievement } from '../vendor/play';

let awardId = 0;

/** Announces achievements unlocked on prestidge.dev, under the HUD, or beside the end card so it stays readable. */
export function Awards({ aside = false }: { aside?: boolean }) {
  const [awards, setAwards] = useState<(Achievement & { id: number })[]>([]);
  useEffect(
    () =>
      onAward((a) => {
        const t = { ...a, id: awardId++ };
        setAwards((as) => [...as.slice(-2), t]);
        setTimeout(() => setAwards((as) => as.filter((x) => x.id !== t.id)), 5000);
      }),
    [],
  );
  if (!awards.length) return null;
  return (
    <div className={aside ? 'awards awards-aside' : 'awards'}>
      {awards.map((a) => (
        <div key={a.id} className="award">
          <div className="award-small">🏆 ACHIEVEMENT UNLOCKED</div>
          <div className="award-name">{a.title}</div>
          <div className="award-desc">{a.description}</div>
        </div>
      ))}
    </div>
  );
}
