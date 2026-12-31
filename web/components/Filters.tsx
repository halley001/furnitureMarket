'use client';
import {useState, type ReactNode} from 'react';

/** On a phone the filters open under a button. The choice survives a new search, because this part is not drawn again. */
let open = false;
export function Filters({button, tools, chips, filters, hits, label}: {button: string; tools: ReactNode; chips: ReactNode; filters: ReactNode; hits: ReactNode; label: string}) {
  const [shown, setShown] = useState(open);
  return (
    <>
      <div className="tools">{tools}<button className="btn quiet open" type="button" aria-expanded={shown} aria-controls="filters" onClick={() => { open = !shown; setShown(open); }}>{button}</button></div>
      {chips}
      <div className="cols"><aside className={shown ? 'side shown' : 'side'} id="filters" aria-label={label}>{filters}</aside><div>{hits}</div></div>
    </>
  );
}
