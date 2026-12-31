'use client';
import {useRouter, useSearchParams} from 'next/navigation';
import {useEffect, useRef, type ReactNode, type SubmitEvent} from 'react';

/** Searches as soon as a filter changes. Without JavaScript it is an ordinary form with a Search button. `search` is the search these children show. */
export function SearchForm({action, search, children}: {action: string; search: string; children: ReactNode}) {
  const router = useRouter(), now = useSearchParams(), form = useRef<HTMLFormElement>(null), last = useRef(''), sent = useRef<Record<string, string>>({});
  const shown = useRef(search);

  // The address changes a moment before the children do, so this waits for the children.
  // After each search, show what was really searched for, but leave alone what the buyer has typed since.
  useEffect(() => {
    const inputs = form.current!.querySelectorAll('input');
    if (shown.current === search) { for (const f of inputs) sent.current[f.name] ??= f.defaultValue; return; }
    shown.current = search;
    for (const f of inputs) {
      if (f.type === 'radio' || f.type === 'checkbox') f.checked = f.defaultChecked;
      else if (f.value === (sent.current[f.name] ?? '')) sent.current[f.name] = f.value = f.defaultValue;
    }
    // A list is drawn again when its value changes, so put the cursor back.
    if (last.current && !form.current!.contains(document.activeElement)) form.current!.querySelector<HTMLSelectElement>(`select[name="${last.current}"]`)?.focus({preventScroll: true});
    last.current = '';
  }, [search]);

  function go(changed?: string) {
    const u = new URLSearchParams();
    sent.current = {};
    for (const f of form.current!.querySelectorAll('input')) sent.current[f.name] = f.value;
    for (const [k, v] of new FormData(form.current!)) if (typeof v === 'string' && v.trim()) u.append(k, v.trim());
    // Searching for new words starts again without filters. A new place keeps them.
    if (!changed && (u.get('q') ?? '') !== (now.get('q') ?? '')) for (const k of new Set(u.keys())) if (k !== 'q' && k !== 'place') u.delete(k);
    if (changed === 'type') u.delete('cat');
    const address = `${action}${u.size ? `?${u}` : ''}`;
    if (changed) router.replace(address, {scroll: false}); else router.push(address);
  }
  return (
    <form ref={form} action={action} role="search"
      onSubmit={(e: SubmitEvent<HTMLFormElement>) => { e.preventDefault(); go(); }}
      onChange={e => {
        const f = e.target as unknown as HTMLInputElement;
        if (f.type === 'radio' || f.type === 'checkbox' || f.tagName === 'SELECT') { last.current = f.name; go(f.name); }
      }}
      onBlur={e => {
        const f = e.target as unknown as HTMLInputElement;
        if (f.type === 'number' && f.value !== f.defaultValue) go(f.name);
      }}>
      {children}
    </form>
  );
}
