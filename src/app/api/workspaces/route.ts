import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {z} from 'zod';
import {identity,memberships,sameOrigin,failure,HttpError} from '@/lib/server/access';
import {appUrl} from '@/lib/server/supabase';
export async function GET(){try{const {user}=await identity();const open=(await memberships(user.id)).filter(m=>m.open);return NextResponse.json({workspaces:open.map(m=>({workspace_id:m.workspaceId,role:m.role,workspaces:{name:m.name}}))},{headers:{'Cache-Control':'no-store'}});}catch(e){return failure(e);}}
export async function POST(request:Request){try{sameOrigin(request);const {user}=await identity();const {workspaceId}=z.object({workspaceId:z.string().uuid()}).parse(await request.json());if(!(await memberships(user.id)).some(m=>m.open&&m.workspaceId===workspaceId))throw new HttpError(403,'Geen toegang tot deze werkruimte.');(await cookies()).set('mafix-workspace',workspaceId,{httpOnly:true,secure:appUrl().startsWith('https:'),sameSite:'lax',path:'/',maxAge:86400*30});return NextResponse.json({ok:true});}catch(e){if(e instanceof z.ZodError)return failure(new HttpError(400,'Ongeldige werkruimte.'));return failure(e);}}
