import MarkdownIt from './markdown-it-15.0.3.mjs';

const markdown = new MarkdownIt({ html: false, breaks: true, linkify: false });

markdown.validateLink = value => {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
};

markdown.renderer.rules.link_open = (tokens, index, options, _env, renderer) => {
  tokens[index].attrSet('target', '_blank');
  tokens[index].attrSet('rel', 'noopener noreferrer');
  return renderer.renderToken(tokens, index, options);
};

markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const label = renderer.renderInlineAsText(tokens[index].children, options, env);
  return markdown.utils.escapeHtml(label);
};

export function renderMessageMarkdown(text) {
  return markdown.render(text);
}
