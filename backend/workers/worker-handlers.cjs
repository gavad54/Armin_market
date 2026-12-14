"use strict";
function createHandlers(pool){
 return {

  "diagnostic.ping": async payload => ({ok:true,product:"ARMIN_MARKET",message:typeof payload.message==="string"?payload.message.slice(0,160):null,checkedAt:new Date().toISOString()}),
  "marketplace.catalog.integrity_check": async () => {
    const r=await pool.query("SELECT status,COUNT(*)::int AS count FROM armin_market_listings GROUP BY status ORDER BY status");
    return {product:"ARMIN_MARKET",check:"catalog_integrity",listingCounts:r.rows,checkedAt:new Date().toISOString()};
  },
  "marketplace.order.queue_health": async () => {
    const r=await pool.query("SELECT status,COUNT(*)::int AS count FROM armin_market_orders GROUP BY status ORDER BY status");
    return {product:"ARMIN_MARKET",check:"order_queue_health",orderCounts:r.rows,checkedAt:new Date().toISOString()};
  }
 };
}
module.exports={createHandlers};
