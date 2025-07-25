import * as vscode from 'vscode';
import { IS_OSX } from '../constants';
import { escapeHtml } from './escape_html';
import html from './templates/webview.template.html';
import osxKeyboardEventScript from './templates/osx_keyboard_event_fix.template.html';

export const getWebviewContent = async (url: URL, title: string) => {
  const externalUri = await vscode.env.asExternalUri(vscode.Uri.parse(url.toString()));
  const externalUrl = new URL(externalUri.toString());

  const safeTitle = escapeHtml(title);
  const safeOrigin = escapeHtml(externalUrl.origin);
  const safeUrl = encodeURI(externalUrl.toString());

  let webviewHtml = html
    .replace(/{{origin}}/g, safeOrigin)
    .replace(/{{title}}/g, safeTitle)
    .replace(/{{url}}/g, safeUrl);

  if (IS_OSX) {
    webviewHtml = webviewHtml.replace('</head>', `${osxKeyboardEventScript}</head>`);
  }

  return webviewHtml;
};
