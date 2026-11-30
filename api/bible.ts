export default async function handler(req: any, res: any) {
  const { action, bibleId, bookId, chapterId } = req.query || {};
  const isOpenBible = typeof bibleId === 'string' && bibleId.startsWith('ao:');
  const openId = isOpenBible ? bibleId.slice(3) : '';

  const jsonFetch = async (url: string) => {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Serviço bíblico indisponível.');
    return response.json();
  };

  try {
    // ABíbliaDigital: catálogo público com NVI, NVT e A Mensagem.
    // O texto é consultado sob demanda; não é copiado para o banco do Palavra Viva.
    if (action === 'bibles') {
      const externalPromise = jsonFetch('https://abibliadigital.api.br/api/versions')
        .then((body: any) => {
          const versions = Array.isArray(body) ? body : (body.versions || body.data || []);
          const labels: Record<string, string> = {
            nvi: 'Nova Versão Internacional',
            nvt: 'Nova Versão Transformadora',
            mens: 'A Mensagem'
          };
          return versions
            .map((v: any) => String(v.version || v.id || '').toLowerCase())
            .filter((id: string) => !!labels[id])
            .map((id: string) => ({
              id: 'ab:' + id,
              name: labels[id],
              nameLocal: labels[id],
              abbreviation: id.toUpperCase(),
              abbreviationLocal: id.toUpperCase(),
              language: { id: 'por', nameLocal: 'Português' },
              provider: 'ab',
              licenseNotice: 'Texto fornecido pela ABíbliaDigital. Consulte as informações de direitos da tradução.',
              licenseUrl: 'https://abibliadigital.api.br/'
            }));
        })
        .catch(() => []);

      // Free Use Bible API: only include Portuguese translations with clearly
    // detected permissions for redistribution/use, or explicit public-domain status.
      const freePromise = jsonFetch('https://bible.helloao.org/api/available_translations.json')
        .then((body: any) => (body.translations || [])
          .filter((t: any) => {
            if (t.language !== 'por') return false;
            const license = t.license || {};
            return t.publicDomain === true || license.publicDomain === true ||
              (license.commercialUse === 'allowed' && license.derivatives === 'allowed');
          })
          .map((t: any) => ({
            id: 'ao:' + t.id,
            name: t.name,
            nameLocal: t.name,
            abbreviation: t.shortName || t.id,
            abbreviationLocal: t.shortName || t.id,
            language: { id: 'por', nameLocal: 'Português' },
            provider: 'ao',
            licenseNotice: t.licenseNotice || '',
            licenseNotes: t.licenseNotes || '',
            licenseUrl: t.licenseUrl || t.website || '',
            publicDomain: t.publicDomain === true || t.license?.publicDomain === true
          })))
        .catch(() => []);

      let apiBibles: any[] = [];
      const key = process.env.BIBLE_API_KEY;
      if (key) {
        try {
          const response = await fetch('https://rest.api.bible/v1/bibles', {
            headers: { 'api-key': key, 'Content-Type': 'application/json' }
          });
          if (response.ok) {
            const body = await response.json();
            apiBibles = (body.data || [])
              .filter((b: any) => b.language?.id === 'por')
              .map((b: any) => ({ ...b, provider: 'api' }));
          }
        } catch { /* The open catalogue remains available if API.Bible is offline. */ }
      }
      const [freeBibles, externalBibles] = await Promise.all([freePromise, externalPromise]);
      const data = [...apiBibles, ...freeBibles, ...externalBibles].sort((a: any, b: any) => {
        const aa = (a.abbreviationLocal || a.abbreviation || '').toUpperCase() === 'ARA' ? 0 : 1;
        const bb = (b.abbreviationLocal || b.abbreviation || '').toUpperCase() === 'ARA' ? 0 : 1;
        return aa - bb || String(a.nameLocal || a.name).localeCompare(String(b.nameLocal || b.name), 'pt-BR');
      });
      res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
      return res.status(200).json({ data });
    }

    const isExternalBible = typeof bibleId === 'string' && bibleId.startsWith('ab:');
    const externalVersion = isExternalBible ? bibleId.slice(3) : '';

    if (isExternalBible && action === 'books') {
      const body = await jsonFetch('https://abibliadigital.api.br/api/books');
      const books = Array.isArray(body) ? body : (body.books || body.data || []);
      const data = books.map((b: any) => ({
        id: b.abbrev?.pt || b.abbrev || b.id,
        name: b.name,
        nameLong: b.name,
        abbreviation: b.abbrev?.pt || ''
      })).filter((b: any) => b.id && b.name);
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      return res.status(200).json({ data });
    }

    if (isExternalBible && action === 'chapters' && bookId) {
      const body = await jsonFetch('https://abibliadigital.api.br/api/books/' + encodeURIComponent(bookId));
      const count = Number(body.chapters || body.book?.chapters || 0);
      const data = Array.from({ length: count }, (_, index) => ({
        id: 'ab:' + bookId + ':' + (index + 1),
        number: String(index + 1)
      }));
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      return res.status(200).json({ data });
    }

    if (isExternalBible && action === 'verses' && typeof chapterId === 'string') {
      const match = chapterId.match(/^ab:([^:]+):(\d+)$/);
      if (!match) return res.status(400).json({ error: 'Capítulo inválido.' });
      const [, book, chapter] = match;
      const body = await jsonFetch('https://abibliadigital.api.br/api/verses/' +
        encodeURIComponent(externalVersion) + '/' + encodeURIComponent(book) + '/' + chapter);
      const mapped = (body.verses || []).map((v: any) => {
        const rawText = String(v.text || '');
        // A Mensagem pode agrupar vários versículos no mesmo bloco (ex.: 16-18).
        const range = rawText.match(/^\\s*(\\d+)(?:\\s*[-–]\\s*(\\d+))?\\s+/);
        const first = range ? Number(range[1]) : Number(v.number);
        const last = range?.[2] ? Number(range[2]) : first;
        const number = range ? (last > first ? first + '-' + last : String(first)) : String(v.number);
        return {
          id: book + '.' + chapter + '.' + number,
          reference: book + '.' + chapter + '.' + number,
          number,
          first,
          last,
          isRange: Boolean(range),
          text: range ? rawText.slice(range[0].length) : rawText
        };
      }).filter((v: any) => Number.isFinite(v.first) && v.first > 0);

      // Une blocos agrupados sobrepostos e remove registros individuais já cobertos.
      const ranges = mapped.filter((v: any) => v.isRange)
        .sort((a: any, b: any) => a.first - b.first || b.last - a.last);
      const grouped: any[] = [];
      for (const range of ranges) {
        const previous = grouped[grouped.length - 1];
        if (!previous || range.first > previous.last) {
          grouped.push({ ...range });
        } else if (range.last > previous.last) {
          previous.last = range.last;
          previous.text = previous.text.trimEnd() + ' ' + range.text.trimStart();
        }
      }
      const data = [
        ...grouped.map((v: any) => {
          const number = v.last > v.first ? v.first + '-' + v.last : String(v.first);
          return { id: book + '.' + chapter + '.' + number, reference: book + '.' + chapter + '.' + number, number, text: v.text };
        }),
        ...mapped.filter((v: any) => !v.isRange && !grouped.some((g: any) => v.first >= g.first && v.first <= g.last))
          .map(({ first, last, isRange, ...verse }: any) => verse)
      ].sort((a: any, b: any) => Number(String(a.number).split('-')[0]) - Number(String(b.number).split('-')[0]));
      res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
      return res.status(200).json({
        data,
        copyright: body.copyright || ('Tradução ' + externalVersion.toUpperCase() + ' — fornecida pela ABíbliaDigital'),
        licenseUrl: 'https://abibliadigital.api.br/'
      });
    }

    if (isOpenBible && action === 'books') {
      const body = await jsonFetch(`https://bible.helloao.org/api/${encodeURIComponent(openId)}/books.json`);
      const data = (body.books || []).map((b: any) => ({
        id: b.id, name: b.commonName || b.name, nameLong: b.title || b.name,
        abbreviation: b.shortName || ''
      }));
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      return res.status(200).json({ data });
    }

    if (isOpenBible && action === 'chapters' && bookId) {
      const body = await jsonFetch(`https://bible.helloao.org/api/${encodeURIComponent(openId)}/books.json`);
      const book = (body.books || []).find((b: any) => b.id === bookId);
      if (!book) return res.status(404).json({ error: 'Livro não encontrado nesta tradução.' });
      const data = Array.from({ length: Number(book.numberOfChapters) || 0 }, (_, index) => ({
        id: `ao:${openId}:${bookId}:${index + 1}`,
        number: String(index + 1)
      }));
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      return res.status(200).json({ data });
    }

    if (isOpenBible && action === 'verses' && typeof chapterId === 'string') {
      const match = chapterId.match(/^ao:([^:]+):([^:]+):(\d+)$/);
      if (!match || match[1] !== openId) return res.status(400).json({ error: 'Capítulo inválido.' });
      const [, translation, book, chapter] = match;
      const body = await jsonFetch(`https://bible.helloao.org/api/${encodeURIComponent(translation)}/${encodeURIComponent(book)}/${chapter}.simple.json`);
      const data = (body.chapter?.content || [])
        .filter((item: any) => item.type === 'verse')
        .map((item: any) => ({
          id: `${book}.${chapter}.${item.number}`,
          reference: `${book}.${chapter}.${item.number}`,
          number: String(item.number),
          text: item.text || ''
        }));
      const notice = body.translation?.licenseNotice || body.translation?.name || '';
      res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
      return res.status(200).json({ data, copyright: notice, licenseUrl: body.translation?.licenseUrl || '' });
    }

    // Existing API.Bible provider. Keep its behavior and response format intact.
    const key = process.env.BIBLE_API_KEY;
    if (!key) return res.status(503).json({ error: 'A Bíblia ainda não foi conectada. Configure a chave da API.Bible na Vercel.' });
    let path = '';
    if (action === 'books' && bibleId) path = `/bibles/${encodeURIComponent(bibleId)}/books`;
    else if (action === 'chapters' && bibleId && bookId) path = `/bibles/${encodeURIComponent(bibleId)}/books/${encodeURIComponent(bookId)}/chapters`;
    else if (action === 'verses' && bibleId && chapterId) path = `/bibles/${encodeURIComponent(bibleId)}/chapters/${encodeURIComponent(chapterId)}?content-type=json&include-verse-numbers=true&include-verse-spans=true`;
    else return res.status(400).json({ error: 'Consulta inválida.' });

    const response = await fetch(`https://rest.api.bible/v1${path}`, {
      headers: { 'api-key': key, 'Content-Type': 'application/json' }
    });
    const body = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: body?.message || body?.error || 'Não foi possível consultar a Bíblia.' });
    if (action === 'verses') {
      const chapterCopyright = body?.data?.copyright || '';
      const found = new Map<string, { id: string; reference: string; number: string; text: string }>();
      let currentNumber = '';
      const walk = (node: any): void => {
        if (Array.isArray(node)) { node.forEach(walk); return; }
        if (!node || typeof node !== 'object') return;
        if (node.name === 'verse' && node.attrs?.number) currentNumber = String(node.attrs.number);
        if (node.attrs?.verseId && typeof node.text === 'string') {
          const id = String(node.attrs.verseId);
          const item = found.get(id) || { id, reference: id, number: currentNumber || id.split('.').pop() || '', text: '' };
          item.text += node.text;
          found.set(id, item);
        }
        if (node.items) walk(node.items);
        if (node.content && typeof node.content === 'object') walk(node.content);
      };
      walk(body?.data?.content);
      body.data = Array.from(found.values());
      body.copyright = chapterCopyright;
    }
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json(body);
  } catch (error: any) {
    return res.status(502).json({ error: error?.message || 'Falha ao conectar com o serviço bíblico. Tente novamente.' });
  }
}
