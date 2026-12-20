// The public case study can be opened without overwriting an earlier demo.
// Only the two known spaces are supported. Session identifiers never enter URLs.
export const exampleSpace = () => new URLSearchParams(location.search).get('sample') === '1'
export const spaceKey = (name: string) => (exampleSpace() ? name + '.example' : name)
export const draftKey = (category: string, id = '') =>
  spaceKey('xz-template-1:' + category + ':' + (id || 'new'))

function query(example: boolean) {
  const params = new URLSearchParams()
  if (example) params.set('sample', '1')
  if (new URLSearchParams(location.search).get('mode') === 'local') params.set('mode', 'local')
  return params.size ? '?' + params.toString() : ''
}

export function spaceLink(hash: string, example = exampleSpace()) {
  if (location.protocol === 'file:') return hash
  return location.origin + location.pathname + query(example) + hash
}
