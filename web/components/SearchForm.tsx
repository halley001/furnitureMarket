'use client';
import {useRouter, useSearchParams} from 'next/navigation';
import {useEffect, useRef, type ReactNode, type SubmitEvent} from 'react';

/** Searches as soon as a filter changes. Without JavaScript it is an ordinary form with a Search button. */
export function SearchForm({action, children}: {action: string; children: ReactNode}) {
  const router = useRouter(), now = useSearchParams(), form = useRef<HTMLFormElement>(null), last = useRef<[string, string] | null>(null);
  const key = now.toString();

  // The fields are drawn again after each search, so put the cursor back where it was.
  useEffect(() => {
    if (!last.current) return;
    const [name, value] = last.current; last.current = null;
    const all = [...form.current!.querySelectorAll<HTMLInputElement>(`[name="${name}"]`)];
    (all.find(x => ['radio', 'checkbox'].includes(x.type) && x.value === value) ?? all[0])?.focus({preventScroll: true});
  }, [key]);

  function go(changed?: string) {
    const u = new URLSearchParams();
    for (const [k, v] of new FormData(form.current!)) if (typeof v === 'string' && v.trim()) u.append(k, v.trim());
    // New words start a new search. A new place keeps the filters.
    if ((u.get('q') ?? '') !== (now.get('q') ?? '')) for (const k of new Set(u.keys())) if (k !== 'q' && k !== 'place') u.delete(k);
    if (changed === 'type') u.delete('cat');
    const address = `${action}${u.size ? `?${u}` : ''}`;
    if (changed) router.replace(address, {scroll: false}); else router.push(address);
  }
  return (
    <form ref={form} action={action} role="search"
      onSubmit={(e: SubmitEvent<HTMLFormElement>) => { e.preventDefault(); go(); }}
      onChange={e => {
        const f = e.target as unknown as HTMLInputElement;
        if (f.type === 'radio' || f.type === 'checkbox' || f.tagName === 'SELECT') { last.current = [f.name, f.value]; go(f.name); }
      }}
      onBlur={e => {
        const f = e.target as unknown as HTMLInputElement;
        if (f.type === 'number' && f.value !== f.defaultValue) go(f.name);
      }}>
      <div key={key}>{children}</div>
    </form>
  );
}
