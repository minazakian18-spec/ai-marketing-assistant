import {authLimit} from '@/lib/server/auth-limit';
import {NextResponse} from 'next/server';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {authClient,appUrl} from '@/lib/server/supabase';
import {failure,HttpError,sameOrigin,identity,recentSignIn} from '@/lib/server/access';
import {assertNewPassword} from '@/lib/server/password-policy';
import {ipBucket} from '@/lib/server/client-ip';
import {sendTemplate} from '@/lib/server/email';
import {securityLog} from '@/lib/server/security-log';
const email=z.string().email().max(254);
export async function POST(request:Request,{params}:{params:Promise<{action:string}>}) {try {
 sameOrigin(request);const {action}=await params;if(!['login','register','forgot','reset','logout','google'].includes(action))throw new HttpError(404,'Niet gevonden.');const body=(await request.json().catch(()=>null)) as Record<string,unknown>|null;if(!body||typeof body!=='object')throw new HttpError(400,'Ongeldige aanvraag.');const db=await authClient();
 // Limits, narrowest first: per account (guessing one password), per address
 // (one visitor trying many accounts), then everybody together. Requests
 // without an e-mail address (Google, sign out) count per address only.
 const ip=ipBucket(request.headers);const account=typeof body.email==='string'&&body.email?createHash('sha256').update(body.email.trim().toLowerCase()).digest('hex'):'';
 const who={account:account.slice(0,16),address:ip.slice(0,16)};
 await authLimit('auth-ip:'+action+':'+ip,ip==='unknown'?120:30);
 if(account){await authLimit('auth:'+action+':'+account,5);await authLimit('auth-hour:'+action+':'+account,action==='login'?50:10,3600);}
 await authLimit('auth:global',600);
 if(action==='login'){const input=z.object({email,password:z.string().min(1).max(128)}).parse(body);const {data:signedIn,error}=await db.auth.signInWithPassword(input);if(error)securityLog('sign_in_failed',who);if(error)throw new HttpError(401,'E-mailadres of wachtwoord is onjuist.');securityLog('sign_in',{...who,user:signedIn?.user?.id});return NextResponse.json({redirect:'/dashboard'});}
 // Private beta: sign-up creates a "pending" workspace that a platform admin
 // approves. MAVIX_SIGNUP=closed disables new accounts entirely.
 if(action==='register'&&process.env.MAVIX_SIGNUP==='closed')throw new HttpError(403,'Mafix is in besloten beta. Nieuwe accounts zijn alleen op uitnodiging.');
 if(action==='register'){const input=z.object({email,password:z.string().min(12).max(128),name:z.string().trim().min(1).max(100),businessName:z.string().trim().min(1).max(160)}).parse(body);await assertNewPassword(input.password,[input.email,input.name,input.businessName]);const {error}=await db.auth.signUp({email:input.email,password:input.password,options:{data:{full_name:input.name,business_name:input.businessName},emailRedirectTo:appUrl()+'/auth/callback'}});if(error?.code==='over_email_send_rate_limit')throw new HttpError(429,'Er zijn tijdelijk te veel bevestigingsmails aangevraagd. Probeer het later opnieuw.');if(error)throw new HttpError(400,'Registratie niet gelukt. Controleer je gegevens of probeer in te loggen.');securityLog('sign_up',who);return NextResponse.json({message:'Controleer je e-mail om je account te bevestigen. Mafix is in besloten beta: na bevestiging beoordelen we je toegang.'});}
 if(action==='forgot'){const input=email.parse(body.email);const {error}=await db.auth.resetPasswordForEmail(input,{redirectTo:appUrl()+'/auth/callback?next=/reset-password'});if(error)throw new HttpError(503,'Aanvragen lukt momenteel niet. Probeer later opnieuw.');securityLog('password_reset_requested',who);return NextResponse.json({message:'Als dit adres bekend is, ontvang je een resetlink.'});}
 if(action==='reset'){const password=z.string().min(12).max(128).parse(body.password);const session=await identity().catch(e=>{throw e instanceof HttpError&&e.status===401?new HttpError(401,'Je resetlink is verlopen. Vraag een nieuwe aan.'):e;});const data={user:session.user};
 // An old open session alone may not change the password: the reset link (or a
 // fresh sign-in) was used in the last 15 minutes, plus the code for people with two-step verification.
 await recentSignIn(session);await assertNewPassword(password,[data.user.email,String(data.user.user_metadata?.full_name||''),String(data.user.user_metadata?.business_name||'')]);const {error}=await db.auth.updateUser({password});if(error)throw new HttpError(400,'Wachtwoord wijzigen is niet gelukt.');securityLog('password_changed',{user:data.user.id,address:who.address});await sendTemplate('security_alert',{email:data.user.email||'',name:String(data.user.user_metadata?.full_name||''),detail:'Het wachtwoord van je Mafix-account is zojuist gewijzigd. Je bent op alle apparaten uitgelogd.'},'password-changed-'+data.user.id+'-'+Date.now());const {error:logoutError}=await db.auth.signOut({scope:'global'});if(logoutError)throw new HttpError(503,'Uitloggen is niet gelukt. Probeer opnieuw.');return NextResponse.json({redirect:'/login'});}
 if(action==='logout'){const {error}=await db.auth.signOut({scope:'global'});if(error)throw new HttpError(503,'Uitloggen is niet gelukt. Probeer opnieuw.');securityLog('sign_out',{address:who.address});return NextResponse.json({redirect:'/login'});}
 if(action==='google'){const {data,error}=await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:appUrl()+'/auth/callback',scopes:'openid email profile',skipBrowserRedirect:true}});if(error||!data.url)throw new HttpError(503,'Google-login is niet beschikbaar.');return NextResponse.json({redirect:data.url});}
 throw new HttpError(404,'Niet gevonden.');
 }catch(e){if(e instanceof z.ZodError)return failure(new HttpError(400,'Controleer de invoer. Gebruik minimaal 12 tekens voor een nieuw wachtwoord.'));return failure(e);}}
