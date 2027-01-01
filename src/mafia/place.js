// Where in the wiki the address points: #play=mafia[&role=…|&page=…]. An unknown role or page is the role list.
import { ROLE } from './roles.js';
import { GUIDES } from './guides.js';

const own = (o, k) => (k && Object.prototype.hasOwnProperty.call(o, k) ? k : '');

export function readPlace(hash = location.hash) {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const role = own(ROLE, p.get('role'));
  return { role, page: role ? '' : own(GUIDES, p.get('page')) };
}

export const hrefOf = ({ role, page } = {}) => '#play=mafia' + (role ? `&role=${role}` : page ? `&page=${page}` : '');
