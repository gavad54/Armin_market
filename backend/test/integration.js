"use strict";
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const jwt = require("jsonwebtoken");
const secret = "integration-only-secret-not-for-production";
const sellerSecret = "integration-only-seller-secret-not-for-production";
const sellerId = "integration-seller-1";
const buyerSecret = "integration-only-buyer-secret-not-for-production";
const buyerId = "integration-buyer-1";
const buyerToken = jwt.sign({sub:buyerId,role:"buyer"},buyerSecret,{issuer:"armin_market-buyer-auth",audience:"armin_market-buyer-api",expiresIn:"5m"});
const sellerToken = jwt.sign({sub:sellerId,role:"seller"}, sellerSecret, {issuer:"armin_market-seller-auth", audience:"armin_market-seller-api", expiresIn:"5m"});
const ownerId = "integration-owner-1";
const token = jwt.sign({sub: ownerId}, secret, {issuer: process.env.TEST_ISSUER, audience: process.env.TEST_AUDIENCE, expiresIn: "5m"});
const port = Number(process.env.TEST_PORT || 3317);
const base = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ["server.js"], {cwd: __dirname + "/..", env: {...process.env, PORT: String(port), OWNER_JWT_SECRET: secret, OWNER_USER_IDS: ownerId, SELLER_JWT_SECRET: sellerSecret, BUYER_JWT_SECRET: buyerSecret}, stdio: ["ignore","pipe","pipe"]});
let logs = "";
child.stdout.on("data", x => logs += x);
child.stderr.on("data", x => logs += x);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function request(path, method="GET", body, bearer=true, authToken=token) {
 const response=await fetch(base+path,{method,headers:{...(body?{"content-type":"application/json"}:{}),...(bearer?{authorization:"Bearer "+authToken}:{})},body:body?JSON.stringify(body):undefined});
 return {status:response.status,body:await response.json()};
}
(async()=>{
 try {
  let healthy=false;
  for(let i=0;i<40;i++){if(child.exitCode!==null)throw new Error("server exited: "+logs);try{const r=await fetch(base+"/health");if(r.ok){const health=await r.json();if(health.databaseConfigured&&health.databaseReady){healthy=true;break;}}}catch{}await sleep(500);}
  assert.equal(healthy,true,"server must start and connect to ephemeral PostgreSQL");
  assert.equal((await request("/api/owner/profile","GET",undefined,false)).status,403);
  const created=await request("/api/owner/modules","POST",{module_key:"integration-module",name:"Integration module",dependencies:["missing-dependency"]});
  assert.equal(created.status,201);assert.equal(created.body.module.status,"draft");
  const listed=await request("/api/owner/modules");assert.equal(listed.status,200);assert.ok(listed.body.modules.some(x=>x.module_key==="integration-module"));
  assert.equal((await request("/api/owner/modules","POST",{module_key:"integration-module",name:"Duplicate"})).status,409);
  const engine=await request("/api/owner/revenue-engines","POST",{engine_key:"integration-engine",name:"Integration subscription",revenue_model:"subscription",pricing_unit:"month",linked_module_keys:["integration-module"]});
  assert.equal(engine.status,201);assert.equal(engine.body.revenueEngine.status,"draft");
  assert.equal((await request("/api/owner/revenue-engines/integration-engine","PATCH",{status:"enabled"})).status,409);
  const activated=await request("/api/owner/revenue-engines/integration-engine","PATCH",{status:"enabled",owner_approved:true});
  assert.equal(activated.status,200);assert.equal(activated.body.revenueEngine.status,"enabled");
  const analysis=await request("/api/ai-command/analyze","POST",{});assert.equal(analysis.status,200);assert.ok(analysis.body.findingsCreated>=1);assert.equal(analysis.body.productionChanges,false);
  const findings=await request("/api/ai-command/findings");assert.ok(findings.body.findings.some(x=>x.target_key==="integration-module"));
  const audit=await request("/api/owner/audit");assert.ok(audit.body.events.some(x=>x.action==="module.created"));assert.ok(audit.body.events.some(x=>x.action==="revenue.enabled"));
  assert.equal((await request("/api/ai-command/overview")).status,200);
  const publicListings=await request("/api/marketplace/listings","GET",undefined,false);
  assert.equal(publicListings.status,200);assert.deepEqual(publicListings.body.listings,[]);
  assert.equal((await request("/api/seller/listings","POST",{title:"Test listing",priceMinor:12500,stock:4,currency:"IRR"},false)).status,403);
  const sellerCreated=await request("/api/seller/listings","POST",{title:"Test listing",description:"Integration listing",priceMinor:12500,stock:4,currency:"IRR"},true,sellerToken);
  assert.equal(sellerCreated.status,201);assert.equal(sellerCreated.body.listing.seller_id,sellerId);assert.equal(sellerCreated.body.listing.status,"pending_review");
  const publicAfterCreate=await request("/api/marketplace/listings","GET",undefined,false);
  assert.equal(publicAfterCreate.status,200);assert.equal(publicAfterCreate.body.listings.length,0);
  const ownerApproval=await request("/api/owner/listings/"+sellerCreated.body.listing.id+"/status","PATCH",{status:"published",owner_approved:true});
  assert.equal(ownerApproval.status,200);assert.equal(ownerApproval.body.listing.status,"published");
  const publicAfterApproval=await request("/api/marketplace/listings","GET",undefined,false);
  assert.equal(publicAfterApproval.status,200);assert.equal(publicAfterApproval.body.listings.length,1);
  const sellerOwn=await request("/api/seller/listings","GET",undefined,true,sellerToken);
  assert.equal(sellerOwn.status,200);assert.equal(sellerOwn.body.listings.length,1);
  const otherSellerToken=jwt.sign({sub:"other-seller",role:"seller"},sellerSecret,{issuer:"armin_market-seller-auth",audience:"armin_market-seller-api",expiresIn:"5m"});
  const otherSeller=await request("/api/seller/listings","GET",undefined,true,otherSellerToken);
  assert.equal(otherSeller.status,200);assert.equal(otherSeller.body.listings.length,0);
  assert.equal((await request("/api/buyer/orders","POST",{lines:[{listingId:sellerCreated.body.listing.id,quantity:2}],shippingMinor:0},false)).status,403);
  const buyerOrder=await request("/api/buyer/orders","POST",{lines:[{listingId:sellerCreated.body.listing.id,quantity:2}],shippingMinor:0},true,buyerToken);
  assert.equal(buyerOrder.status,201);assert.equal(buyerOrder.body.order.buyer_id,buyerId);assert.equal(buyerOrder.body.order.status,"pending");assert.equal(buyerOrder.body.order.payment_status,"unpaid");assert.equal(Number(buyerOrder.body.order.total_minor),25000);
  const oversell=await request("/api/buyer/orders","POST",{lines:[{listingId:sellerCreated.body.listing.id,quantity:3}]},true,buyerToken);
  assert.equal(oversell.status,409);
  const buyerOrders=await request("/api/buyer/orders","GET",undefined,true,buyerToken);
  assert.equal(buyerOrders.status,200);assert.equal(buyerOrders.body.orders.length,1);
  const ownerConfirm=await request("/api/owner/orders/"+buyerOrder.body.order.id+"/status","PATCH",{status:"confirmed"});
  assert.equal(ownerConfirm.status,200);assert.equal(ownerConfirm.body.order.status,"confirmed");
  const ownerFulfill=await request("/api/owner/orders/"+buyerOrder.body.order.id+"/status","PATCH",{status:"fulfilled"});
  assert.equal(ownerFulfill.status,409);
  const buyerOtherToken=jwt.sign({sub:"other-buyer",role:"buyer"},buyerSecret,{issuer:"armin_market-buyer-auth",audience:"armin_market-buyer-api",expiresIn:"5m"});
  const otherBuyerOrders=await request("/api/buyer/orders","GET",undefined,true,buyerOtherToken);
  assert.equal(otherBuyerOrders.status,200);assert.equal(otherBuyerOrders.body.orders.length,0);
  const secondOrder=await request("/api/buyer/orders","POST",{lines:[{listingId:sellerCreated.body.listing.id,quantity:1}]},true,buyerToken);
  assert.equal(secondOrder.status,201);
  const cancelSecond=await request("/api/owner/orders/"+secondOrder.body.order.id+"/status","PATCH",{status:"cancelled"});
  assert.equal(cancelSecond.status,200);assert.equal(cancelSecond.body.order.status,"cancelled");
  const stockAfterCancel=await request("/api/seller/listings","GET",undefined,true,sellerToken);
  assert.equal(stockAfterCancel.body.listings[0].stock,2);
  assert.equal((await request("/api/owner/orders/"+secondOrder.body.order.id+"/status","PATCH",{status:"confirmed"})).status,409);
  assert.equal((await request("/api/buyer/cart/items","POST",{listingId:sellerCreated.body.listing.id,quantity:1},false)).status,403);
  const cartAdded=await request("/api/buyer/cart/items","POST",{listingId:sellerCreated.body.listing.id,quantity:1},true,buyerToken);
  assert.equal(cartAdded.status,201);
  const buyerCart=await request("/api/buyer/cart","GET",undefined,true,buyerToken);
  assert.equal(buyerCart.status,200);assert.equal(buyerCart.body.items.length,1);assert.equal(buyerCart.body.items[0].quantity,1);
  const isolatedCart=await request("/api/buyer/cart","GET",undefined,true,buyerOtherToken);
  assert.equal(isolatedCart.status,200);assert.equal(isolatedCart.body.items.length,0);
  const checkout=await request("/api/buyer/orders","POST",{fromCart:true},true,buyerToken);
  assert.equal(checkout.status,201);assert.equal(checkout.body.order.payment_status,"unpaid");assert.equal(Number(checkout.body.order.total_minor),12500);
  const emptyCart=await request("/api/buyer/cart","GET",undefined,true,buyerToken);
  assert.equal(emptyCart.body.items.length,0);
  const cancelCheckout=await request("/api/owner/orders/"+checkout.body.order.id+"/status","PATCH",{status:"cancelled"});
  assert.equal(cancelCheckout.status,200);
  const stockAfterCheckoutCancel=await request("/api/seller/listings","GET",undefined,true,sellerToken);
  assert.equal(stockAfterCheckoutCancel.body.listings[0].stock,2);
  const scarceListing=await request("/api/seller/listings","POST",{title:"Scarce concurrent item",description:"One unit only",priceMinor:3000,stock:1,currency:"IRR"},true,sellerToken);
  assert.equal(scarceListing.status,201);
  const scarceApproval=await request("/api/owner/listings/"+scarceListing.body.listing.id+"/status","PATCH",{status:"published",owner_approved:true});
  assert.equal(scarceApproval.status,200);
  const simultaneous=await Promise.all([
    request("/api/buyer/orders","POST",{lines:[{listingId:scarceListing.body.listing.id,quantity:1}]},true,buyerToken),
    request("/api/buyer/orders","POST",{lines:[{listingId:scarceListing.body.listing.id,quantity:1}]},true,buyerOtherToken)
  ]);
  assert.deepEqual(simultaneous.map(x=>x.status).sort(),[201,409]);
  const scarceStock=await request("/api/seller/listings","GET",undefined,true,sellerToken);
  assert.equal(scarceStock.body.listings.find(x=>String(x.id)===String(scarceListing.body.listing.id)).stock,0);
  const marketplaceAudit=await request("/api/owner/audit");
  assert.ok(marketplaceAudit.body.events.some(x=>x.action==="listing.created"));
  assert.ok(marketplaceAudit.body.events.some(x=>x.action==="order.created"));






  console.log("PASS: PostgreSQL-backed owner and marketplace integration (owner auth, seller and buyer isolation, public catalog, listing moderation, transactional order creation, stock protection, cart isolation, cart checkout, concurrent stock reservation, order lifecycle, stock restoration, audit, AI analysis)");
 }catch(error){console.error(error.stack||error);console.error(logs);process.exitCode=1;}finally{child.kill("SIGTERM");}
})();
