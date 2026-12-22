import {clubEnabled} from '../_middleware.js';
export const onRequestGet=({request,env})=>Response.json({enabled:clubEnabled(request,env)},{headers:{'Cache-Control':'no-store'}});
