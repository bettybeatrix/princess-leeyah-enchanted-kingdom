import {NextRequest,NextResponse} from "next/server";
export const dynamic="force-dynamic";
const base=()=>process.env.SUPABASE_URL?.replace(/\/$/,"");
const key=()=>process.env.SUPABASE_SERVICE_ROLE_KEY;
export async function POST(req:NextRequest){
 const url=base(),secret=key();if(!url||!secret)return NextResponse.json({error:"Database is not configured"},{status:503});
 const body=await req.json();const fullName=String(body.fullName||"").trim();const displayName=String(body.displayName||"").trim();const event=String(body.event||"");
 if(!fullName||!displayName||!["visit","invitation","rsvp"].includes(event))return NextResponse.json({error:"Invalid guest event"},{status:400});
 const normalized_name=fullName.toLowerCase();
 const existing=await fetch(url+"/rest/v1/guest_records?normalized_name=eq."+encodeURIComponent(normalized_name)+"&select=id",{headers:{apikey:secret,Authorization:"Bearer "+secret}});
 if(!existing.ok){const detail=await existing.json().catch(()=>({message:"Supabase returned a non-JSON error"}));return NextResponse.json({error:"Could not check guest record",detail:{code:detail.code||null,message:detail.message||detail.error||"Unknown Supabase error"},status:existing.status},{status:500});}
 const rows=await existing.json().catch(()=>[]);
 const previous=Array.isArray(rows)&&rows.length?rows[0]:null;
 const patch:any={full_name:fullName,display_name:displayName,role:body.role||null,last_seen_at:new Date().toISOString()};
 if(event==="visit")patch.visit_count=1;
 if(event==="invitation")patch.invitation_response=body.invitation;
 if(event==="rsvp")patch.attendance_response=body.attendance;
 if(previous){
  const oldRes=await fetch(url+"/rest/v1/guest_records?id=eq."+previous.id,{method:"PATCH",headers:{apikey:secret,Authorization:"Bearer "+secret,"Content-Type":"application/json","Prefer":"return=minimal"},body:JSON.stringify({...patch,...(event==="visit"?{visit_count:undefined}:{})})});
  if(!oldRes.ok)return NextResponse.json({error:"Could not update guest record"},{status:500});
  if(event==="visit")await fetch(url+"/rest/v1/guest_records?id=eq."+previous.id,{method:"PATCH",headers:{apikey:secret,Authorization:"Bearer "+secret,"Content-Type":"application/json","Prefer":"return=minimal"},body:JSON.stringify({visit_count:1})});
 }else{
  const payload={normalized_name,...patch,visit_count:1,first_seen_at:new Date().toISOString()};
  const saved=await fetch(url+"/rest/v1/guest_records",{method:"POST",headers:{apikey:secret,Authorization:"Bearer "+secret,"Content-Type":"application/json","Prefer":"return=minimal"},body:JSON.stringify(payload)});
  if(!saved.ok)return NextResponse.json({error:"Could not save guest record"},{status:500});
 }
 return NextResponse.json({ok:true});
}
export async function GET(req:NextRequest){
 const password=process.env.ADMIN_PASSWORD;const supplied=req.headers.get("x-admin-password");
 if(!password||!supplied||supplied!==password)return NextResponse.json({error:"Unauthorized"},{status:401});
 const url=base(),secret=key();if(!url||!secret)return NextResponse.json({error:"Database is not configured"},{status:503});
 const res=await fetch(url+"/rest/v1/guest_records?select=*&order=last_seen_at.desc",{headers:{apikey:secret,Authorization:"Bearer "+secret},cache:"no-store"});
 if(!res.ok){const detail=await res.json().catch(()=>({message:"Supabase returned a non-JSON error"}));return NextResponse.json({error:"Supabase query failed",detail:{code:detail.code||null,message:detail.message||detail.error||"Unknown Supabase error",hint:detail.hint||null,details:detail.details||null},status:res.status},{status:500});}
 return NextResponse.json(await res.json());
}
