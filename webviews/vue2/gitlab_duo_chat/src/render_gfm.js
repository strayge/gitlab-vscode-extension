import hljs from 'highlight.js';
import 'highlight.js/styles/atom-one-dark.css';

function syntaxHighlight(els) {
  if (!els || els.length === 0) return;

  els.forEach(el => {
    if (el.classList && el.classList.contains('js-syntax-highlight') && !el.dataset.highlighted) {
      // This is how the dom elements are designed to be manipulated
      // eslint-disable-next-line no-param-reassign
      el.dataset.highlighted = 'true';

      hljs.highlightElement(el);
    }
  });
}

// this is a partial implementation of `renderGFM` concerned only with syntax highlighting.
// for all possible renderers, check
// https://gitlab.com/gitlab-org/gitlab/-/blob/774ecc1f2b15a581e8eab6441de33585c9691c82/app/assets/javascripts/behaviors/markdown/render_gfm.js#L18-40

function renderGFM(element) {
  if (!element) {
    return;
  }
  const highlightEls = Array.from(element.querySelectorAll('.js-syntax-highlight'));
  syntaxHighlight(highlightEls);
}

export default renderGFM;
