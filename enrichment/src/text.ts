/** HTML/XML → texte brut en conservant les sauts de ligne utiles aux titres et aux puces. */
const ENT: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', ugrave: 'ù', ucirc: 'û', ocirc: 'ô', icirc: 'î', iuml: 'ï', euml: 'ë', rsquo: '’', lsquo: '‘', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…', deg: '°', micro: 'µ', oelig: 'œ', Eacute: 'É', Egrave: 'È' };
export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-zA-Z]+);/g, (m, n) => ENT[n] ?? m);
}
export function htmlToText(html: string): string {
  const t = html
    .replace(/<(script|style|head)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/(p|div|h[1-6]|tr|ul|ol|table|section|title|caption|paragraph|text)>/gi, '\n')
    .replace(/<(br|hr)\s*\/?>/gi, '\n')
    .replace(/<\/(td|th)>/gi, ' ')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(t)
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
/** Phrases d'un texte (coupe sur ". " en évitant les décimaux et abréviations courantes). */
export function sentences(text: string): string[] {
  return text
    .replace(/\n+/g, '\n')
    .split(/(?<=[.!?;])\s+(?=[A-ZÀ-ÖØ-Þ(«"])|\n(?=[-•*]\s|[A-ZÀ-Ö])/)
    .map((s) => s.replace(/^[-•*]\s*/, '').trim())
    .filter((s) => s.length > 2);
}
/** Condense un texte long en au plus `max` caractères, en coupant aux fins de phrases (extrait fidèle, jamais réécrit). */
export function condense(text: string, max = 900): string[] {
  const out: string[] = [];
  let n = 0;
  for (const s of sentences(text)) {
    if (n + s.length > max && out.length) break;
    out.push(s.length > max ? s.slice(0, max).replace(/\s+\S*$/, '') + '…' : s);
    n += s.length;
  }
  return out;
}

const BULLET = /^[\s·•\-–*▪◦]+/;
/**
 * Mise en forme fidèle d'un extrait en puces : retire puces et titres (« Population pédiatrique », « Précautions d'emploi », phrases d'introduction
 * se terminant par « : »), rattache les titres d'appareil (effets indésirables) à leur ligne, coupe aux fins de lignes dans un budget de caractères
 * et SIGNALE toute coupure (`truncated`) : rien n'est abrégé en silence.
 */
export function condenseLines(text: string, max: number, opts: { prefixHeadings?: boolean } = {}): { items: string[]; truncated: boolean } {
  const raw = text.split('\n').map((l) => l.replace(BULLET, '').trim()).filter(Boolean);
  const items: string[] = [];
  let heading = '';
  for (let i = 0; i < raw.length; i++) {
    const l = raw[i];
    const hasNext = i + 1 < raw.length;
    const words = l.split(/\s+/).length;
    const isHeading = hasNext && (/:$/.test(l) || (words <= 9 && !/[.;!?:]$/.test(l) && !/\d/.test(l)));
    if (isHeading) {
      heading = opts.prefixHeadings && !/:$/.test(l) ? l : '';
      continue;
    }
    for (const part of l.length > 380 ? sentences(l) : [l]) items.push(heading ? `${heading} — ${part}` : part);
  }
  const out: string[] = [];
  let n = 0;
  let truncated = false;
  for (const it of items) {
    if (n + it.length > max && out.length) {
      truncated = true;
      break;
    }
    out.push(it.length > max ? it.slice(0, max).replace(/\s+\S*$/, '') + '…' : it);
    n += it.length;
  }
  return { items: out, truncated };
}
