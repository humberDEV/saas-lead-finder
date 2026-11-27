// Runs the actual server helper and checkout handler with isolated provider mocks.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const env={NEXT_PUBLIC_MINILYTICS_ENABLED:'true',NEXT_PUBLIC_MINILYTICS_URL:'https://analytics.example.com',NEXT_PUBLIC_MINILYTICS_SITE_ID:'huntly_site',NEXT_PUBLIC_MINILYTICS_HOSTNAME:'tryhuntly.com',NEXT_PUBLIC_APP_URL:'https://tryhuntly.com'};
const values={huntly_analytics_consent:'granted',ml_vid:'visitor_12345678',ml_sid:'session_12345678',datafast_visitor_id:'df_visitor',datafast_session_id:'df_session'};
const jar={get:key=>values[key]?{value:values[key]}:undefined};
const incoming=new Headers({'referer':'https://tryhuntly.com/es/pricing?utm_campaign=launch&token=private','user-agent':'Mozilla/5.0 Chrome/148.0 Safari/537.36','x-vercel-ip-country':'ES'});
let requests=[],offline=false,checkout,userId='user_huntly';
const mocks={
 'server-only':{},
 'next/headers':{cookies:async()=>jar,headers:async()=>incoming},
 'next/server':{NextResponse:Response},
 '@clerk/nextjs/server':{auth:async()=>({userId}),currentUser:async()=>({emailAddresses:[{emailAddress:'qa@example.com'}]})},
 '@/lib/tokens':{getOrCreateUser:async()=>({id:'qa_user',stripeCustomerId:'cus_qa'})},
 '@/lib/db':{db:{user:{update:async()=>({})}}},
 '@/lib/events':{trackEvent:async()=>{}},
 '@/lib/stripe':{STRIPE_PLANS:{go:{priceId:'price_qa'}},stripe:{customers:{retrieve:async()=>({id:'cus_qa'})},checkout:{sessions:{create:async input=>{checkout=input;return{id:'cs_qa',url:'https://checkout.stripe.com/qa'};}}}}},
};
function load(file){
 const module={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,require:id=>{if(!(id in mocks))throw Error('Unexpected dependency: '+id);return mocks[id];},process:{env},URL,Headers,AbortSignal,console,
  fetch:async(url,opts)=>{if(offline)throw Error('offline');requests.push({url,opts});return new Response(null,{status:202});}}, {filename:file});
 return module.exports;
}
const helper=load('lib/minilytics.ts');mocks['@/lib/minilytics']=helper;
env.NEXT_PUBLIC_MINILYTICS_ENABLED='false';
assert.equal(Object.keys(helper.minilyticsMetadata(jar)).length,0);
await helper.trackMinilyticsGoal('user_signed_up');assert.equal(requests.length,0);
console.log('ok - disabled analytics adds no attribution and sends no events');
env.NEXT_PUBLIC_MINILYTICS_ENABLED='true';
assert.equal(helper.minilyticsMetadata(jar).ml_visitor_id,values.ml_vid);
assert.equal(helper.minilyticsMetadata(jar).ml_session_id,values.ml_sid);
values.ml_vid='<invalid>';assert.equal(helper.minilyticsMetadata(jar).ml_visitor_id,undefined);values.ml_vid='visitor_12345678';
console.log('ok - visitor and session IDs are validated');
await helper.trackMinilyticsGoal('user_signed_up',{planKey:'go',email:'private@example.com',stripeCustomerId:'cus_private'});
assert.equal(requests.length,2);
const first=JSON.parse(requests[0].opts.body),second=JSON.parse(requests[1].opts.body);
assert.equal(first.n,'user_signed_up');assert.equal(second.n,'signup_completed');assert.equal(first.vid,values.ml_vid);
assert.equal(first.u,'https://tryhuntly.com/es/pricing?utm_campaign=launch');
assert.equal(JSON.stringify(first.p),JSON.stringify({planKey:'go'}));
assert.equal(requests[0].opts.headers['x-vercel-ip-country'],'ES');
assert.equal(requests[0].url,'https://analytics.example.com/api/event');
console.log('ok - successful signup goals preserve attribution and strip sensitive fields');
values.huntly_analytics_consent='denied';await helper.trackMinilyticsGoal('checkout_started');
assert.equal(requests.length,2);assert.equal(helper.minilyticsMetadata(jar).ml_visitor_id,undefined);
values.huntly_analytics_consent='granted';incoming.set('referer','https://preview.example.com/');
await helper.trackMinilyticsGoal('checkout_started');assert.equal(requests.length,2);
incoming.set('referer','https://tryhuntly.com/es/pricing');
console.log('ok - denied consent and preview hosts cannot send goals');
offline=true;await helper.trackMinilyticsGoal('checkout_started');offline=false;
await helper.trackMinilyticsGoal('subscription_started');assert.equal(requests.length,2);
console.log('ok - network failures and excluded events do not break the product');
const route=load('app/api/stripe/checkout/route.ts');
const response=await route.POST(new Request('https://tryhuntly.com/api/stripe/checkout',{method:'POST',body:JSON.stringify({planKey:'go'})}));
assert.equal(response.status,200);
assert.equal(checkout.client_reference_id,'user_huntly');assert.equal(checkout.metadata.clerkId,'user_huntly');
assert.equal(checkout.metadata.planKey,'go');assert.equal(checkout.metadata.datafast_visitor_id,'df_visitor');
assert.equal(checkout.metadata.datafast_session_id,'df_session');assert.equal(checkout.metadata.ml_visitor_id,values.ml_vid);
assert.equal(checkout.metadata.ml_session_id,values.ml_sid);assert.equal(checkout.metadata.ml_site_id,'huntly_site');
assert.equal(checkout.subscription_data.metadata.ml_visitor_id,values.ml_vid);
assert.equal(checkout.subscription_data.metadata.ml_site_id,'huntly_site');assert.equal(checkout.line_items[0].price,'price_qa');
assert.equal(checkout.success_url,'https://tryhuntly.com/dashboard?upgraded=1&session_id={CHECKOUT_SESSION_ID}');
console.log('ok - real checkout handler preserves Clerk, DataFast, plan price and subscription metadata');
userId=null;
assert.equal((await route.POST(new Request('https://tryhuntly.com/api/stripe/checkout',{method:'POST',body:'{}'}))).status,401);
console.log('ok - checkout still requires authentication');
console.log('All 7 Minilytics integration checks passed. No provider APIs or real databases were called.');
