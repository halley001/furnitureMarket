'use client';
import Link from 'next/link';
import {useParams} from 'next/navigation';

export function Gone({all}: {all: {lang: string; h: string; p: string; all: string}[]}) {
  const {lang} = useParams<{lang: string}>(), x = all.find(y => y.lang === lang) ?? all[0];
  return <div className="wrap empty"><h1 className="small">{x.h}</h1><p className="lead">{x.p}</p><p className="acts"><Link className="btn" href={`/${x.lang}/search`}>{x.all}</Link></p></div>;
}
