import {originAllowed} from '@/lib/origin';
import 'server-only';
import {cookies} from 'next/headers';
import {NextResponse} from 'next/server';
import {authClient,adminClient,appUrl} from './supabase';
import {hasRole,type Role} from '../security';
import {freeTrialExpired} from '../billing-state';
import {sessionAssurance,verifiedFactors} from '../session-assurance';
import {securityLog} from './security-log';
export class HttpError extends Error {constructor(public status:number, message:string){super(message);}}
// Two-step verification and reauthentication. `access` tells the browser which screen to show; the server decides.
export class MfaRequiredError extends HttpError {constructor(public access:'mfa_required'|'mfa_setup_required'){super(403,access==='mfa_required'?'Vul de code uit je authenticator-app in om verder te gaan.':'Zet eerst tweestapsverificatie aan bij Account > Beveiliging en privacy.');}}
export class ReauthRequiredError extends HttpError {access='reauth_required' as const;constructor(){super(403,'Bevestig dat jij het bent: log opnieuw in en probeer het daarna nog eens.');}}
export async function identity(options:{allowMissingMfa?:boolean}={}){const db=await authClient();const {data,error}=await db.auth.getUser();if(error||!data.user)throw new HttpError(401,'Log opnieuw in.');
 // Whoever switched on two-step verification must have used it in this session, on every route.
 if(!options.allowMissingMfa&&verifiedFactors(data.user).length&&!(await sessionAssurance(db,data.user.id)).aal2)throw new MfaRequiredError('mfa_required');
 return {db,user:data.user};}
/** Sensitive actions: the person really signed in (or entered a code) recently, not just an old open session. */
export const REAUTH_MS=15*60_000;
type Db=Awaited<ReturnType<typeof authClient>>;
export async function recentSignIn(session:{db:Db;user:{id:string}},maxAge=REAUTH_MS){const {signedInAt}=await sessionAssurance(session.db,session.user.id);if(!signedInAt||Date.now()-signedInAt>maxAge)throw new ReauthRequiredError();}
// Private beta: a signed-in account alone grants nothing. The workspace must be
// approved by a platform administrator (workspaces.access_status). Fails closed
// when the access columns are missing (migration 202610120001 not applied).
export class AccessPendingError extends HttpError {constructor(public access:'pending'|'suspended'){super(403,access==='suspended'?'De toegang van deze werkruimte is gepauzeerd. Neem contact op met Mafix.':'Je account wacht op goedkeuring voor de besloten beta.');}}
export class TrialExpiredError extends HttpError {constructor(){super(403,'Je gratis proefmaand is afgelopen. Kies een abonnement onder Account > Facturatie.');}}
export class TrialPendingError extends HttpError {constructor(){super(403,'Start je gratis proefmaand onder Account > Facturatie. De 30 dagen beginnen pas wanneer je op Start klikt.');}}
export async function workspace(roles:Role[]=['OWNER','ADMIN','MEMBER'], options:{allowExpiredTrial?:boolean}={}) {
 const {db,user}=await identity();
 const selected=(await cookies()).get('mafix-workspace')?.value;
 const {data:memberships,error}=await db.from('workspace_members').select('workspace_id,role').eq('user_id',user.id).order('created_at');
 if(error||!memberships?.length)throw new HttpError(403,'Geen toegang tot deze werkruimte.');
 const ids=memberships.map(m=>m.workspace_id as string);
 const {data:spaces,error:workspaceError}=await db.from('workspaces').select('id,access_status').in('id',ids).is('deleted_at',null);
 if(workspaceError){if(workspaceError.code==='42703'){console.error(JSON.stringify({event:'beta_access_not_provisioned'}));throw new HttpError(503,'Mafix wordt bijgewerkt. Probeer het over enkele minuten opnieuw.');}throw new HttpError(403,'Geen toegang tot deze werkruimte.');}
 const status=new Map((spaces||[]).map(s=>[s.id as string,s.access_status as string]));
 const active=memberships.filter(m=>status.has(m.workspace_id));
 // A selected workspace (switcher cookie) must be one of the caller's own;
 // without a selection the first approved workspace is used.
 const pool=selected?active.filter(m=>m.workspace_id===selected):active;
 if(!pool.length){securityLog('access_denied',{user:user.id,reason:'workspace'});throw new HttpError(403,'Geen toegang tot deze werkruimte.');}
 const chosen=pool.find(m=>status.get(m.workspace_id)==='approved');
 if(!chosen)throw new AccessPendingError(pool.some(m=>status.get(m.workspace_id)==='suspended')?'suspended':'pending');
 if(!hasRole(chosen.role as Role,roles)){securityLog('access_denied',{user:user.id,workspace:chosen.workspace_id as string,reason:'role'});throw new HttpError(403,'Je hebt geen toestemming voor deze actie.');}
 if(!options.allowExpiredTrial){
  const {data:subscription,error:subscriptionError}=await adminClient().from('subscriptions').select('status,provider_subscription_id,current_period_end').eq('workspace_id',chosen.workspace_id).maybeSingle();
  if(subscriptionError)throw new HttpError(503,'Mafix kan je proefperiode tijdelijk niet controleren.');
  if(freeTrialExpired(subscription))throw new TrialExpiredError();
  if(!subscription&&user.email){
   const {data:applications}=await adminClient().from('account_applications').select('message').eq('email',user.email.toLowerCase()).order('created_at',{ascending:false}).limit(1);
   if(applications?.[0]?.message?.startsWith('[Aanvraag gratis proefmaand (30 dagen)]'))throw new TrialPendingError();
  }
 }
 return {db,user,workspaceId:chosen.workspace_id as string,role:chosen.role as Role};
}
// Mafix staff (public.platform_admins), checked with the service role. Never
// derived from an e-mail address or a client-supplied flag.
// Two-step verification is mandatory for staff, on every admin route; `sensitive`
// also asks for a recent sign-in or code.
export async function platformAdmin(options:{sensitive?:boolean}={}){const {db,user}=await identity({allowMissingMfa:true});const {data,error}=await adminClient().from('platform_admins').select('user_id').eq('user_id',user.id).maybeSingle();if(error||!data){securityLog('access_denied',{user:user.id,reason:'staff'});throw new HttpError(403,'Geen toegang.');}
 if(!verifiedFactors(user).length)throw new MfaRequiredError('mfa_setup_required');
 if(!(await sessionAssurance(db,user.id)).aal2)throw new MfaRequiredError('mfa_required');
 if(options.sensitive)await recentSignIn({db,user},60*60_000);
 return {user};}
// CSRF check (see src/lib/origin.ts): only pages of this site may post.
export function sameOrigin(request:Request){if(!originAllowed(request.headers.get('origin'),{appUrl:appUrl(),host:request.headers.get('x-forwarded-host')||request.headers.get('host'),extra:process.env.ALLOWED_ORIGINS,production:process.env.NODE_ENV==='production'}))throw new HttpError(403,'Ongeldige aanvraag.');}
/** Shared limiter in the database (all processes): at most `limit` calls per `window` seconds. Fails closed. */
export class RateLimitError extends HttpError {constructor(public retryAfter:number){super(429,'Te veel aanvragen. Probeer het later opnieuw.');}}
export async function limited(key:string,limit=20,window=60){const {data,error}=await adminClient().rpc('consume_rate_limit',{p_key:key,p_limit:limit,p_window:window});if(error)throw new HttpError(503,'Probeer het later opnieuw.');if(!data){securityLog('rate_limited',{reason:key.split(':')[0]});throw new RateLimitError(window);}}
export async function audit(workspaceId:string,userId:string,event:string){const {error}=await adminClient().from('audit_logs').insert({workspace_id:workspaceId,actor_id:userId,event});if(error)throw new HttpError(503,'Actie kon niet worden geregistreerd.');}
export function failure(error:unknown){const known=error instanceof HttpError;console.error(JSON.stringify({event:'request_failed',code:known?error.status:503}));return NextResponse.json({error:known?error.message:'Deze functie is nog niet beschikbaar. Probeer het later opnieuw.',...(error instanceof AccessPendingError||error instanceof MfaRequiredError||error instanceof ReauthRequiredError?{access:error.access}:error instanceof TrialExpiredError?{access:'trial_expired'}:error instanceof TrialPendingError?{access:'trial_pending'}:{}),...(known&&error.status===402?{plan_limit:true,upgrade:(error as {upgrade?:string|null}).upgrade??null}:{})},{status:known?error.status:503,headers:{'Cache-Control':'no-store',...(error instanceof RateLimitError?{'Retry-After':String(error.retryAfter)}:{})}});}
