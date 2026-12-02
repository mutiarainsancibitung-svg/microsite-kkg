export function parseGoogleDriveLink(input) {
  const value = String(input || '').trim();
  if (!value) return { id: '', resourceKey: '', originalUrl: '' };
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    const isDrive = /(^|\.)drive\.google\.com$/i.test(url.hostname) || /(^|\.)googleusercontent\.com$/i.test(url.hostname);
    if (!isDrive) {
      return { id: '', resourceKey: '', originalUrl: url.href };
    }
    const patterns = [
      /\/file\/d\/([^/?#]+)/i,
      /\/d\/([^/?#]+)/i,
      /\/thumbnail\/([^/?#]+)/i,
      /\/download\/([^/?#]+)/i
    ];
    let id = '';
    for (const pattern of patterns) {
      const match = url.pathname.match(pattern);
      if (match && match[1]) {
        id = match[1];
        break;
      }
    }
    if (!id) id = url.searchParams.get('id') || '';
    return {
      id: String(id || '').trim(),
      resourceKey: String(url.searchParams.get('resourcekey') || url.searchParams.get('resourceKey') || '').trim(),
      originalUrl: url.href
    };
  } catch (error) {
    return { id: '', resourceKey: '', originalUrl: value };
  }
}

export function googleDriveImageUrls(input, size = 'w1200') {
  const value = String(input || '').trim();
  if (!value) return [];
  const details = parseGoogleDriveLink(value);
  if (!details.id) return details.originalUrl ? [details.originalUrl] : [value];
  const id = encodeURIComponent(details.id);
  const resource = details.resourceKey ? `&resourcekey=${encodeURIComponent(details.resourceKey)}` : '';
  return [
    `https://drive.google.com/thumbnail?id=${id}&sz=${size}${resource}`,
    `https://lh3.googleusercontent.com/d/${id}=${size}`,
    `https://drive.google.com/uc?export=view&id=${id}${resource}`,
    `https://drive.usercontent.google.com/download?id=${id}&export=view&authuser=0${resource}`,
    details.originalUrl
  ].filter(Boolean);
}

export function getLogoCandidates(app, size = 'w1200') {
  const logo = app && app.logo ? app.logo : {};
  if (logo.source === 'upload') {
    if (logo.dataUrl) return [logo.dataUrl];
    if (logo.driveFileId) {
      return googleDriveImageUrls(`https://drive.google.com/file/d/${logo.driveFileId}/view`, size);
    }
    if (logo.url) return googleDriveImageUrls(logo.url, size);
  }
  if (logo.source === 'url' && logo.url) {
    return googleDriveImageUrls(logo.url, size);
  }
  return [];
}

export function getFaviconCandidates(app) {
  return getLogoCandidates(app, 'w256');
}
