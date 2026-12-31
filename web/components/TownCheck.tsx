import type {ReactNode} from 'react';

/** Asks for a town and shows the page again with the answer. Works without JavaScript. */
export function TownCheck({action, keep, town, label, hint, button, children}: {action: string; keep?: Record<string, string>; town: string; label: string; hint: string; button: string; children: ReactNode}) {
  return (
    <div className="reach" id="town">
      <form action={`${action}#town`}>
        {Object.entries(keep ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <label>{label}<input className="field" name="place" list="towns" autoComplete="address-level2" placeholder={hint} defaultValue={town} required /></label>
        <button className="btn quiet">{button}</button>
      </form>
      <p className="status" role="status">{children}</p>
    </div>
  );
}
