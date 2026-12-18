/** Hash router: "#/case/CG-10500?tab=x" → { name: 'case', param: 'CG-10500', params: URLSearchParams } */
export function parseRoute(hash = location.hash) {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const [name = 'dashboard', param = null] = path.split('/').filter(Boolean);
  return { name, param: param ? decodeURIComponent(param) : null, params: new URLSearchParams(query) };
}

export function navigate(hash) {
  if (location.hash === hash) window.dispatchEvent(new Event('caseguard:render'));
  else location.hash = hash;
}
