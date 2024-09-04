import { escapeHtml } from './escape_html';
import html from './templates/webview.template.html';

export const getWebviewContent = (url: URL, title: string) => {
  const safeTitle = escapeHtml(title);
  const safeOrigin = escapeHtml(url.origin);
  const safeUrl = encodeURI(url.toString());

  return html
    .replace(/{{origin}}/g, safeOrigin)
    .replace(/{{title}}/g, safeTitle)
    .replace(/{{url}}/g, safeUrl);
};
