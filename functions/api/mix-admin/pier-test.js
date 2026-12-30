// Owner-only: runs the real member handler, as if member playback were on, for this request alone.
import {authorized} from '../../_shared/admin-auth.js';
import {json} from '../../_shared/pier-cds.js';
import {onRequest as member} from '../members/pier-cds.js';
export async function onRequest({request,env}){
 if(!await authorized(request,env))return json({error:'Administrator authentication required'},403);
 return member({request,env:{CLUB_DB:env.CLUB_DB,PIER_CD_AUDIO:env.PIER_CD_AUDIO,BRYSI_PIER_STREAMING_ENABLED:'1'},data:{clubEmail:'owner-test'}});
}
