"use strict";
const {randomUUID}=require("node:crypto");
const {Pool}=require("pg");
const {createQueue,createWorker} = require("./queue-worker.cjs");
async function main(){
 if(process.env.ARMIN_MARKET_WORKER_ENABLED!=="true") throw new Error("ARMIN_MARKET_WORKER_DISABLED");
 if(!process.env.WORKER_DATABASE_URL) throw new Error("ARMIN_MARKET_WORKER_DATABASE_URL_REQUIRED");
 const pool=new Pool({connectionString:process.env.WORKER_DATABASE_URL,max:3,connectionTimeoutMillis:5000,application_name:"armin_market-independent-worker"});
 const allowedJobTypes=["diagnostic.ping","marketplace.catalog.integrity_check","marketplace.order.queue_health"];
 const queue=createQueue(pool,{allowedJobTypes});
 const worker=createWorker({
  queue,workerId:process.env.WORKER_ID||"armin_market-worker-"+randomUUID(),
  handlers:require("./worker-handlers.cjs").createHandlers(pool),
  logger:{
   info:(event,fields)=>process.stdout.write(JSON.stringify({level:"info",product:"ARMIN_MARKET",event,...fields})+"\n"),
   error:(event,fields)=>process.stderr.write(JSON.stringify({level:"error",product:"ARMIN_MARKET",event,...fields})+"\n")
  }
 });
 const controller=new AbortController();
 const stop=()=>controller.abort();
 process.once("SIGTERM",stop);process.once("SIGINT",stop);
 try{await worker.run({signal:controller.signal});}finally{await pool.end();}
}
if(require.main===module) main().catch(error=>{process.stderr.write(JSON.stringify({level:"fatal",product:"ARMIN_MARKET",error:error.message})+"\n");process.exitCode=1;});
module.exports={main};
