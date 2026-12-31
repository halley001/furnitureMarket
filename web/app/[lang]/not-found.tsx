import {Gone} from '../../components/Gone.tsx';
import {texts} from '../../lib/text.ts';
import {LANGS} from '../../lib/types.ts';

export default function NotFound() {
  // Next.js does not tell this page the language, so it hands over the few texts in all three.
  return <Gone all={LANGS.map(lang => { const {t} = texts(lang); return {lang, h: t('gone.h'), p: t('gone.p'), all: t('find.see')}; })} />;
}
