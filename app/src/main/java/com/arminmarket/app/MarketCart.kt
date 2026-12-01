package com.arminmarket.app

import java.math.BigInteger

/** Shared persistence/domain limit; keep cart operations and snapshots consistent. */
internal object MarketCartLimits {
    const val MAX_LINES = 500
}

/** Local cart rules for the current demo catalog. No order or payment is submitted. */
data class MarketCartItem(
    val sku: String,
    val unitPriceToman: Long
)

data class MarketCartLine(
    val sku: String,
    val unitPriceToman: Long,
    val quantity: Int
)

object MarketCart {
    fun add(lines: List<MarketCartLine>, item: MarketCartItem): List<MarketCartLine> {
        require(item.sku.matches(Regex("[A-Z0-9][A-Z0-9._-]{1,39}"))) { "INVALID_SKU" }
        require(item.unitPriceToman >= 0) { "INVALID_PRICE" }

        val existing = lines.firstOrNull { it.sku == item.sku }
        if (existing == null) {
            require(lines.size < MarketCartLimits.MAX_LINES) { "CART_LINE_LIMIT" }
            return lines + MarketCartLine(item.sku, item.unitPriceToman, 1)
        }
        require(existing.unitPriceToman == item.unitPriceToman) { "CART_PRICE_CHANGED" }
        require(existing.quantity < Int.MAX_VALUE) { "CART_QUANTITY_LIMIT" }
        return lines.map {
            if (it.sku == item.sku) it.copy(quantity = it.quantity + 1) else it
        }
    }

    fun remove(lines: List<MarketCartLine>, sku: String): List<MarketCartLine> =
        lines.filterNot { it.sku == sku }

    fun setQuantity(lines: List<MarketCartLine>, sku: String, quantity: Int): List<MarketCartLine> {
        require(quantity >= 0) { "INVALID_QUANTITY" }
        if (quantity == 0) return remove(lines, sku)
        require(lines.any { it.sku == sku }) { "CART_ITEM_NOT_FOUND" }
        return lines.map { if (it.sku == sku) it.copy(quantity = quantity) else it }
    }

    fun clear(): List<MarketCartLine> = emptyList()

    fun itemCount(lines: List<MarketCartLine>): Long =
        lines.fold(0L) { total, line ->
            require(line.quantity > 0) { "INVALID_QUANTITY" }
            Math.addExact(total, line.quantity.toLong())
        }

    fun totalToman(lines: List<MarketCartLine>): BigInteger =
        lines.fold(BigInteger.ZERO) { total, line ->
            require(line.quantity > 0) { "INVALID_QUANTITY" }
            require(line.unitPriceToman >= 0) { "INVALID_PRICE" }
            total.add(
                BigInteger.valueOf(line.unitPriceToman)
                    .multiply(BigInteger.valueOf(line.quantity.toLong()))
            )
        }
}
