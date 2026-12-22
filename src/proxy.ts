import {DEMO_COOKIE, demoSession} from '@/lib/demo';
import {supabaseUrl,supabasePublicKey} from '@/lib/supabase-config';
import {bodyTooLarge,requiresAuthentication} from '@/lib/security';
import {sessionAssurance,verifiedFactors} from '@/lib/session-assurance';
import {cspHeaders,cspNonce} from '@/lib/csp';
import {siteUrl} from '@/lib/site';
import {cookieMoves} from '@/lib/legacy-names';
import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
// Public marketing pages need no session work: skipping the Supabase call
// keeps them fast (TTFB) and cacheable for visitors and search engines.
const isPublic=(p:string)=>p==='/'||p==='/pricing'||p==='/demo'||p==='/aanvragen'||p.startsWith('/aanvragen/')||p.startsWith('/legal/')||['/privacy','/voorwaarden','/cookies','/gegevens-verwijderen','/en/privacy','/en/terms','/verwerkersovereenkomst'].includes(p);
// Public endpoints that also work for visitors in test mode.
const publicApi=(p:string)=>p==='/api/applications';
// Redirect www and the previous production host to the configured canonical origin.
function canonicalRedirect(request:NextRequest){
 const host=(request.headers.get('host')||'').toLowerCase().split(':')[0];
 const canonical=new URL(siteUrl());
 const www=host==='www.'+canonical.hostname;
 const previous=canonical.hostname==='mafix.nl'&&host==='mavix.webbo-solutions.nl';
 if(!www&&!previous)return null;
 return NextResponse.redirect(new URL(request.nextUrl.pathname+request.nextUrl.search,canonical),308);
}
// Cookies saved under the old Mavix names move to the Mafix names: the request
// already carries the new name (so server code reads only new names) and the
// response stores it in the browser and clears the old one.
export async function proxy(request:NextRequest) {
 const path=request.nextUrl.pathname;
 if(path.startsWith('/api/')&&bodyTooLarge(path,request.headers.get('content-length')))return NextResponse.json({error:'Deze aanvraag is te groot.'},{status:413,headers:{'Cache-Control':'no-store'}});
 // Pages get a Content Security Policy with a fresh nonce (src/lib/csp.ts).
 // Next.js reads the nonce from the request header; never trust one sent by the browser.
 request.headers.delete('x-nonce');request.headers.delete('content-security-policy');request.headers.delete('content-security-policy-report-only');
 const page=!path.startsWith('/api/');const nonce=page?cspNonce():'';
 const csp:Record<string,string>=page?cspHeaders(nonce,{dev:process.env.NODE_ENV!=='production',supabaseUrl:supabaseUrl(),enforce:process.env.CSP_MODE==='enforce'}) as Record<string,string>:{};
 if(page){request.headers.set('x-nonce',nonce);request.headers.set('content-security-policy',Object.values(csp).at(-1)!);}
 const moves=cookieMoves(request.cookies.getAll().map(c=>c.name));
 for(const m of moves){request.cookies.set(m.to,request.cookies.get(m.from)!.value);request.cookies.delete(m.from);}
 const response=await route(request);
 for(const [name,value] of Object.entries(csp))response.headers.set(name,value);
 const secure=process.env.APP_URL?.startsWith('https:');
 for(const m of moves){response.cookies.set(m.to,request.cookies.get(m.to)!.value,{path:'/',sameSite:'lax',httpOnly:m.httpOnly,secure,...(m.maxAge?{maxAge:m.maxAge}:{})});response.cookies.set(m.from,'',{path:'/',maxAge:0});}
 return response;
}
async function route(request:NextRequest) {
 const www=canonicalRedirect(request);if(www)return www;
 let response=NextResponse.next({request});
 // The OAuth callback must exchange its one-time code before a session refresh
 // can rotate or clear the PKCE verifier cookie on the first sign-in.
 if(request.nextUrl.pathname==='/auth/callback')return response;
 if(isPublic(request.nextUrl.pathname)&&!demoSession(request.cookies.get(DEMO_COOKIE)?.value,process.env.NODE_ENV))return response;
 if(demoSession(request.cookies.get(DEMO_COOKIE)?.value,process.env.NODE_ENV)) {
  if(request.nextUrl.pathname.startsWith('/api/')&&!publicApi(request.nextUrl.pathname)) return NextResponse.json({error:'Deze functie vereist een echt account. In de testmodus worden alleen lokale voorbeeldgegevens gebruikt.'},{status:403});
  response.headers.set('Cache-Control','private, no-store');
  return response;
 }
 if(!supabaseUrl()||!supabasePublicKey()){if(requiresAuthentication(request.nextUrl.pathname))return NextResponse.redirect(new URL('/login?setup=required',request.url));return response;}
 const db=createServerClient(supabaseUrl(),supabasePublicKey(),{cookieOptions:{httpOnly:true,secure:process.env.APP_URL?.startsWith('https:'),sameSite:'lax',path:'/'},cookies:{getAll:()=>request.cookies.getAll(),setAll:values=>{for(const c of values)request.cookies.set(c.name,c.value);response=NextResponse.next({request});for(const c of values)response.cookies.set(c.name,c.value,c.options);}}});
 const {data}=await db.auth.getUser();
 if(!data.user&&requiresAuthentication(request.nextUrl.pathname)){const redirect=NextResponse.redirect(new URL('/login',request.url));for(const c of response.cookies.getAll())redirect.cookies.set(c);return redirect;}
 // Two-step verification: first the code, then the app. Every API route checks this itself (identity()).
 if(data.user&&requiresAuthentication(request.nextUrl.pathname)&&request.nextUrl.pathname!=='/mfa'&&verifiedFactors(data.user).length&&!(await sessionAssurance(db,data.user.id)).aal2){const redirect=NextResponse.redirect(new URL('/mfa?next='+encodeURIComponent(request.nextUrl.pathname+request.nextUrl.search),request.url));for(const c of response.cookies.getAll())redirect.cookies.set(c);return redirect;}
 if(data.user && ['/login','/register'].includes(request.nextUrl.pathname)){const redirect=NextResponse.redirect(new URL('/dashboard',request.url));for(const c of response.cookies.getAll())redirect.cookies.set(c);return redirect;}
 response.headers.set('Cache-Control','private, no-store');return response;
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|opengraph-image|.*\\.(?:svg|png|jpg|webp|ico)$).*)']};
