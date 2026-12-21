import qrcode from 'qrcode-generator';

function escapeXml(text: string) {
  return text
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
// A standalone print asset. The four-module quiet zone stays white in dark mode.
export function menuSvg(url: string, name: string, lang: 'uk' | 'en') {
  const qr = qrcode(0, 'M');
  qr.addData(url, 'Byte');
  qr.make();
  const n = qr.getModuleCount(),
    size = n + 8;
  let path = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++)
      if (qr.isDark(y, x)) path += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z';
  }
  const title = lang === 'uk' ? 'Меню' : 'Menu';
  const venue = escapeXml(name);
  const labelEnd = url.indexOf('/places/') + '/places/'.length;
  const lines = [
    ...(url.slice(0, labelEnd).match(/.{1,44}/g) ?? []),
    url.slice(labelEnd),
  ];
  const sample = new URL(url).hostname.endsWith('.test')
    ? lang === 'uk'
      ? ' · Тест'
      : ' · Test'
    : '';
  const height = 620 + lines.length * 26;
  const label = Array.from(name);
  const short = escapeXml(
    label.length > 30 ? label.slice(0, 29).join('') + '…' : name,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 ${height}" width="600" height="${height}" role="img" lang="${lang}" aria-labelledby="title description">
 <title id="title">${title} · ${venue}</title>
 <desc id="description">${escapeXml(url)}</desc>
 <view id="code" viewBox="60 112 480 480"/>
 <rect width="600" height="${height}" fill="white"/>
 <g font-family="Arial,sans-serif" text-anchor="middle" fill="#0f192d">
 <text x="300" y="48" fill="#0a3cff" font-size="26" font-weight="700">Fynway · ${title}${sample}</text>
 <text x="300" y="96" font-size="26" font-weight="700">${short}</text>
 <svg x="60" y="112" width="480" height="480" viewBox="0 0 ${size} ${size}"><path shape-rendering="crispEdges" fill="black" d="${path}"/></svg>
 ${lines.map((part, i) => '<text x="300" y="' + (608 + i * 26) + '" font-family="monospace" font-size="19">' + escapeXml(part) + '</text>').join('')}
 </g></svg>`;
}
