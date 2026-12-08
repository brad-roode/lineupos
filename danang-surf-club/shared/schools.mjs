// Every school on this site. Add a school: create shared/schools/<id>.mjs and
// list it here. The id becomes its web address: /<id>, /<id>/owner.
import { SCHOOL as danangSurfClub } from "./school.mjs";
import { SCHOOL as faffLords } from "./schools/faff-lords.mjs";

export const SCHOOLS = { [danangSurfClub.id]: danangSurfClub, [faffLords.id]: faffLords };
export const getSchool = (id) => (id && Object.prototype.hasOwnProperty.call(SCHOOLS, id) ? SCHOOLS[id] : null);
