
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.db.models.functions import Coalesce

from .models import (
    Product,
    Purchase,
    PurchaseItem,
    Sale,
    SaleItem,
    StockMovement,
)


def get_stock_balance(product):
    """
    Returns the current stock of a product
    in its base unit.
    """

    movements = StockMovement.objects.filter(
        product=product
    )

    incoming = movements.filter(
        movement_type__in=["opening", "purchase", "adjustment_in"]
    ).aggregate(
        total=Coalesce(Sum("quantity"), Decimal("0"))
    )["total"]

    outgoing = movements.filter(
        movement_type__in=["sale", "adjustment_out"]
    ).aggregate(
        total=Coalesce(Sum("quantity"), Decimal("0"))
    )["total"]

    return incoming - outgoing


@transaction.atomic
def complete_purchase(purchase_id):
    """
    Completes a draft purchase and adds its
    quantities to inventory.
    """

    purchase = Purchase.objects.select_for_update().get(
        id=purchase_id
    )

    if purchase.status != "draft":
        raise ValueError(
            "Only draft purchases can be completed."
        )

    items = list(
        PurchaseItem.objects.select_related("product").filter(
            purchase=purchase
        )
    )

    if not items:
        raise ValueError(
            "Cannot complete a purchase without items."
        )

    movements = []

    for item in items:
        product = item.product

        if item.quantity <= 0:
            raise ValueError(
                f"Quantity must be greater than zero for {product.name}."
            )

        if item.unit_price < 0:
            raise ValueError(
                f"Unit price cannot be negative for {product.name}."
            )

        if item.purchase_unit == "carton":
            if product.units_per_carton <= 0:
                raise ValueError(
                    f"Invalid carton conversion for {product.name}."
                )

            conversion_factor = Decimal(
                product.units_per_carton
            )

        elif item.purchase_unit == product.base_unit:
            conversion_factor = Decimal("1")

        else:
            raise ValueError(
                f"Unsupported purchase unit for {product.name}. "
                f"Use cartons or {product.base_unit}."
            )

        base_quantity = item.quantity * conversion_factor
        total_price = item.quantity * item.unit_price

        item.conversion_factor = conversion_factor
        item.base_quantity = base_quantity
        item.total_price = total_price

        item.save(
            update_fields=[
                "conversion_factor",
                "base_quantity",
                "total_price",
            ]
        )

        movements.append(
            StockMovement(
                product=product,
                movement_type="purchase",
                quantity=base_quantity,
                reference=purchase.invoice_number,
                notes=f"Purchase invoice {purchase.invoice_number}",
            )
        )

    StockMovement.objects.bulk_create(movements)

    purchase.status = "completed"
    purchase.save(update_fields=["status"])

    return purchase


@transaction.atomic
def complete_sale(sale_id):
    """
    Completes a draft sale after checking stock
    and deducts the sold quantities from inventory.
    """

    sale = Sale.objects.select_for_update().get(
        id=sale_id
    )

    if sale.status != "draft":
        raise ValueError(
            "Only draft sales can be completed."
        )

    items = list(
        SaleItem.objects.select_related("product").filter(
            sale=sale
        )
    )

    if not items:
        raise ValueError(
            "Cannot complete a sale without items."
        )

    # Lock all involved products in a consistent order.
    product_ids = sorted({
        item.product_id for item in items
    })

    locked_products = {
        product.id: product
        for product in Product.objects.select_for_update()
        .filter(id__in=product_ids)
        .order_by("id")
    }

    movements = []
    required_stock = {}
    calculated_items = {}

    # Validate every item and calculate required stock.
    for item in items:
        product = locked_products.get(item.product_id)

        if product is None:
            raise ValueError(
                "A product in this sale could not be found."
            )

        if item.quantity <= 0:
            raise ValueError(
                f"Quantity must be greater than zero for {product.name}."
            )

        if item.unit_price < 0:
            raise ValueError(
                f"Unit price cannot be negative for {product.name}."
            )

        if item.sale_unit == "carton":
            if product.base_unit != "bottle":
                raise ValueError(
                    f"Cartons can only be used for products "
                    f"measured in bottles. Product: {product.name}."
                )

            if product.units_per_carton <= 0:
                raise ValueError(
                    f"Invalid carton conversion for {product.name}."
                )

            conversion_factor = Decimal(
                product.units_per_carton
            )

        elif item.sale_unit == product.base_unit:
            conversion_factor = Decimal("1")

        else:
            raise ValueError(
                f"Unsupported sale unit for {product.name}. "
                f"Use cartons or {product.base_unit}."
            )

        base_quantity = item.quantity * conversion_factor
        total_price = item.quantity * item.unit_price

        required_stock[product.id] = (
            required_stock.get(product.id, Decimal("0"))
            + base_quantity
        )

        calculated_items[item.id] = {
            "conversion_factor": conversion_factor,
            "base_quantity": base_quantity,
            "total_price": total_price,
        }

    # Check combined quantities against available stock.
    for product_id, required_quantity in required_stock.items():
        product = locked_products[product_id]
        available_stock = get_stock_balance(product)

        if required_quantity > available_stock:
            raise ValueError(
                f"Insufficient stock for {product.name}. "
                f"Available: {available_stock} {product.base_unit}. "
                f"Required: {required_quantity} {product.base_unit}."
            )

    # Save calculated item values and prepare stock movements.
    for item in items:
        product = locked_products[item.product_id]
        calculations = calculated_items[item.id]

        item.conversion_factor = calculations["conversion_factor"]
        item.base_quantity = calculations["base_quantity"]
        item.total_price = calculations["total_price"]

        item.save(
            update_fields=[
                "conversion_factor",
                "base_quantity",
                "total_price",
            ]
        )

        movements.append(
            StockMovement(
                product=product,
                movement_type="sale",
                quantity=item.base_quantity,
                reference=sale.invoice_number,
                notes=f"Sale invoice {sale.invoice_number}",
            )
        )

    # Deduct stock only after all validation succeeds.
    StockMovement.objects.bulk_create(movements)

    sale.status = "completed"
    sale.save(update_fields=["status"])

    return sale


@transaction.atomic
def adjust_stock(product_id, movement_type, quantity, reference="", notes=""):
    """
    Records a manual stock adjustment and updates the
    calculated stock balance through StockMovement.
    """

    product = Product.objects.select_for_update().get(
        id=product_id
    )

    if movement_type not in ["adjustment_in", "adjustment_out"]:
        raise ValueError("Invalid stock adjustment type.")

    quantity = Decimal(str(quantity))

    if quantity <= 0:
        raise ValueError("Adjustment quantity must be greater than zero.")

    current_stock = get_stock_balance(product)

    if movement_type == "adjustment_out" and quantity > current_stock:
        raise ValueError(
            f"Insufficient stock for {product.name}. "
            f"Available stock: {current_stock}."
        )

    movement = StockMovement.objects.create(
        product=product,
        movement_type=movement_type,
        quantity=quantity,
        reference=reference,
        notes=notes,
    )

    return movement
